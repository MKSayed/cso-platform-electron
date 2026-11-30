import { ipcMain } from "electron";
import { config } from "dotenv";
import { IpcChannels } from "../../shared/ipc-channels";

export const settings: PersistentSettings =
  config({ path: ".settings", quiet: true }).parsed ?? {};

export function registerConfigHandler(): void {
  ipcMain.handle(IpcChannels.SETTINGS_GET, (): PersistentSettings => ({ ...settings }));
}
