import { app } from 'electron';
import { registerAllIpcHandlers } from './ipc';
// import { initAutoUpdater } from './updater';
import { createMainWindow } from './window';

// Only one instance of the app should run at a time.
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} 

app.whenReady().then(() => {
  registerAllIpcHandlers();
  // buildAppMenu();

  createMainWindow();
  // const mainWindow = createMainWindow();
  // initAutoUpdater(mainWindow);

});

