/** Cutroom as one app: the window, the server that agents connect to, and the exports. */
import path from "node:path";
import { app, dialog } from "electron";
import { startServer, type RunningServer } from "@cutroom/server/http/startServer";
import { isRunning } from "@cutroom/server/isRunning";
import { readAppConfig, useBundledTools } from "./appConfig.ts";
import { showEditorWindow } from "./editorWindow.ts";
import { closeDrawingProcess, launchDrawingBrowser } from "./drawing/drawingBrowser.ts";
import { runDrawingProcess } from "./drawing/drawingProcess.ts";
import { DRAWING_FLAG } from "./drawing/messages.ts";
import { limitPermissions } from "./permissions.ts";
import { installMenu } from "./menu.ts";

async function start(): Promise<void> {
  useBundledTools();
  const config = readAppConfig();
  let url = `http://127.0.0.1:${config.port}`;
  let server: RunningServer | null = null;
  /* When Cutroom already runs from a terminal, this is a window onto it. */
  if (!(await isRunning(url))) {
    server = await startServer(config, launchDrawingBrowser);
    ({ url } = server);
  }

  const showWindow = () => showEditorWindow(url);
  installMenu({ projectsDir: config.projectsDir, showWindow });
  app.on("activate", showWindow);
  app.on("second-instance", showWindow);
  app.on("before-quit", (event) => {
    if (server?.cutroom.exporter.isBusy && !confirmQuit()) event.preventDefault();
  });
  app.on("will-quit", () => {
    server?.close();
    closeDrawingProcess();
  });
  showWindow();
}

function confirmQuit(): boolean {
  const choice = dialog.showMessageBoxSync({
    type: "question",
    message: "An export is still running.",
    detail: "It stops when you quit, and has to start again next time.",
    buttons: ["Keep Exporting", "Quit"],
    defaultId: 0,
    cancelId: 0,
  });
  return choice === 1;
}

async function main(): Promise<void> {
  app.setName("Cutroom");
  if (!app.requestSingleInstanceLock()) {
    app.quit();
    return;
  }
  /* Agents keep working when the window is closed, as in other Mac apps. */
  app.on("window-all-closed", () => {});
  try {
    await app.whenReady();
    limitPermissions();
    /* The packaged app has its icon already. Without this, Electron's would show here. */
    if (!app.isPackaged) app.dock?.setIcon(path.join(import.meta.dirname, "../resources/icon.png"));
    await start();
  } catch (error) {
    dialog.showErrorBox("Cutroom could not start", (error as Error).message);
    app.exit(1);
  }
}

void (process.argv.includes(DRAWING_FLAG) ? runDrawingProcess() : main());
