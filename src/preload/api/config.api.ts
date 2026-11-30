import { ipcRenderer } from 'electron';
import { IpcChannels } from '../../shared/ipc-channels';

export const resolveSettings = (): Promise<PersistentSettings> =>
  ipcRenderer.invoke(IpcChannels.SETTINGS_GET);
