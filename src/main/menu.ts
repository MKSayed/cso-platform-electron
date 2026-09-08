import { Menu, shell } from 'electron';

export function buildAppMenu(): void {
  const template: Electron.MenuItemConstructorOptions[] = [
    ...[],
    {
      label: 'View',
      submenu: [
        { role: 'reload' as const },
        { role: 'toggleDevTools' as const },
        { type: 'separator' as const },
        { role: 'togglefullscreen' as const },
      ],
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'Learn more',
          click: () => shell.openExternal('https://example.com/help'),
        },
      ],
    },
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}
