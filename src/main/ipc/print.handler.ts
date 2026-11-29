import { BrowserWindow, ipcMain } from "electron";
import type { EventEmitter } from "node:events";
import { mkdtemp, rmdir, unlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { IpcChannels } from "../../shared/ipc-channels";

const PDF_READY_TIMEOUT_MS = 30_000;

function decodePdf(base64PDFDocument: string): Buffer {
  const pdf = Buffer.from(base64PDFDocument, "base64");
  if (pdf.length === 0 || !pdf.subarray(0, 1024).includes("%PDF-")) {
    throw new Error("The decoded document is not a PDF file");
  }

  return pdf;
}

function printWindowContents(
    win: BrowserWindow,
    options: ElectronPrintOptions,
): Promise<PrintResult> {
  const printOptions: Electron.WebContentsPrintOptions = {
    silent: options.silent ?? true,
    copies: options.copies ?? 1,
    landscape: options.landscape ?? false,
    pageSize: options.pageSize,
    margins: options.margins,
    scaleFactor: options.scaleFactor,
  };

  const printerName = options.printerName?.trim();
  if (printerName) {
    printOptions.deviceName = printerName;
  }

  return new Promise((resolve) => {
    win.webContents.print(printOptions, (success, failureReason) => {
      resolve(
          success
              ? { success: true }
              : { success: false, error: failureReason },
      );
    });
  });
}

async function printHiddenContents(
  load: (win: BrowserWindow) => Promise<unknown>,
  options: ElectronPrintOptions = {},
  plugins = false,
): Promise<PrintResult> {
  const win = new BrowserWindow({
    show: false,
    webPreferences: { plugins, backgroundThrottling: false },
  });

  try {
    await load(win);
    return await printWindowContents(win, options);
  } finally {
    if (!win.isDestroyed()) win.destroy();
  }
}

function printFailure(error: unknown): PrintResult {
  return {
    success: false,
    error: error instanceof Error ? error.message : String(error),
  };
}

function waitForPdfReady(win: BrowserWindow): Promise<void> {
  const { webContents } = win;
  const pdfEvents = webContents as EventEmitter;

  return new Promise((resolve, reject) => {
    const cleanup = (): void => {
      clearTimeout(timeout);
      pdfEvents.removeListener("-pdf-ready-to-print", onReady);
      webContents.removeListener("destroyed", onDestroyed);
    };

    const onReady = (): void => {
      cleanup();
      resolve();
    };

    const onDestroyed = (): void => {
      cleanup();
      reject(new Error("The PDF print window was closed before it was ready"));
    };

    const timeout = setTimeout(() => {
      cleanup();
      reject(new Error("Timed out waiting for the PDF document to load"));
    }, PDF_READY_TIMEOUT_MS);

    // Electron emits this internal event when PDFium has finished loading the
    // document and the PDF plugin is ready to service a print request.
    pdfEvents.once("-pdf-ready-to-print", onReady);
    webContents.once("destroyed", onDestroyed);
  });
}

/**
 * Owns current-window printing, base64 PDF printing, and printer discovery.
 */
export function registerPrintHandler(): void {
  ipcMain.handle(
      IpcChannels.PRINT_CURRENT_WINDOW,
      async (event, options: ElectronPrintOptions = {}): Promise<PrintResult> => {
        const win = BrowserWindow.fromWebContents(event.sender);
        if (!win) return { success: false, error: "No window for this request" };

        return new Promise((resolve) => {
          win.webContents.print(
              {
                silent: options.silent ?? false,
                deviceName: options.printerName,
                copies: options.copies ?? 1,
                landscape: options.landscape ?? false,
                pageSize: options.pageSize,
                margins: options.margins,
                scaleFactor: options.scaleFactor,
              },
              (success, failureReason) => {
                resolve(
                    success
                        ? { success: true }
                        : { success: false, error: failureReason },
                );
              },
          );
        });
      },
  );

  ipcMain.handle(
    IpcChannels.PRINT_B64_PDF,
    async (
      _event,
      request: PrintPdfRequest,
    ): Promise<PrintResult> => {
      let temporaryDirectory: string | undefined;
      let pdfPath: string | undefined;

      try {
        if (!request || typeof request !== "object") {
          throw new Error("A PDF print request is required");
        }

        const { base64PDFDocument, options = {} } = request;
        const pdf = decodePdf(base64PDFDocument);

        temporaryDirectory = await mkdtemp(join(tmpdir(), "electron-pdf-print-"));
        pdfPath = join(temporaryDirectory, "document.pdf");
        await writeFile(pdfPath, pdf);

        return await printHiddenContents(async (win) => {
          // Register before navigation: the readiness event can fire quickly.
          const pdfReady = waitForPdfReady(win);
          await Promise.all([win.loadFile(pdfPath!), pdfReady]);
        }, options, true);
      } catch (error) {
        return printFailure(error);
      } finally {
        if (pdfPath) {
          await unlink(pdfPath).catch(() => undefined);
        }
        if (temporaryDirectory) {
          await rmdir(temporaryDirectory).catch(() => undefined);
        }
      }
    },
  );

  ipcMain.handle(
    IpcChannels.PRINT_GET_PRINTERS,
    async (event): Promise<PrinterInfo[]> => {
      const win = BrowserWindow.fromWebContents(event.sender);
      if (!win) return [];

      // Note: Electron's PrinterInfo has no cross-platform isDefault flag —
      // leave deviceName unset in print() to use the OS default printer,
      // rather than trying to guess which entry here is the default.
      const printers = await win.webContents.getPrintersAsync();
      return printers.map((printer) => ({
        name: printer.name,
        displayName: printer.displayName,
      }));
    },
  );
}
