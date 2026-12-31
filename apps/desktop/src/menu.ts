import { app, dialog, Menu, shell, type MenuItemConstructorOptions } from "electron";
import { writeSettings } from "./settings.ts";

interface MenuOptions {
  projectsDir: string;
  /** Opens the window when it was closed. */
  showWindow(): void;
}

export function installMenu({ projectsDir, showWindow }: MenuOptions): void {
  const file: MenuItemConstructorOptions[] = [
    { label: "Open Cutroom Window", accelerator: "CmdOrCtrl+Shift+N", click: showWindow },
    { type: "separator" },
    { label: "Show Projects in Finder", click: () => void shell.openPath(projectsDir) },
    /* From the repo, the projects are always the repo's. */
    {
      label: "Choose Projects Folder…",
      enabled: app.isPackaged,
      click: () => void chooseProjectsFolder(projectsDir),
    },
    { type: "separator" },
    { role: "close" },
  ];
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      { role: "appMenu" },
      { label: "File", submenu: file },
      { role: "editMenu" },
      { role: "viewMenu" },
      { role: "windowMenu" },
    ]),
  );
}

/** Nothing is moved: the app starts again and shows the projects in the other folder. */
async function chooseProjectsFolder(defaultPath: string): Promise<void> {
  const { canceled, filePaths } = await dialog.showOpenDialog({
    defaultPath,
    message: "Cutroom shows the projects in this folder, and saves new ones there.",
    buttonLabel: "Use This Folder",
    properties: ["openDirectory", "createDirectory"],
  });
  const [projectsDir] = filePaths;
  if (canceled || !projectsDir) return;
  writeSettings({ projectsDir });
  app.relaunch();
  app.quit();
}
