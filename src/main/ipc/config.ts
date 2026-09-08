import { ipcMain } from "electron";
import { config } from "dotenv";
import { IpcChannels } from "../../shared/ipc-channels";

export const settings: ElectronSettings =
  config({ path: ".config", quiet: true }).parsed ?? {};

export function registerConfigHandler(): void {
  ipcMain.handle(IpcChannels.CONFIG_GET_SETTINGS, (): ElectronSettings => ({ ...settings }));
}
