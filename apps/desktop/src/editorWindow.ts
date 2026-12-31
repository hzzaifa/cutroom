import { BrowserWindow, nativeTheme, shell } from "electron";

let editorWindow: BrowserWindow | null = null;

/** Opens the editor, or brings its window to the front. */
export function showEditorWindow(url: string): void {
  if (editorWindow) {
    if (editorWindow.isMinimized()) editorWindow.restore();
    editorWindow.focus();
    return;
  }
  const window = new BrowserWindow({
    width: 1500,
    height: 950,
    minWidth: 620,
    minHeight: 500,
    title: "Cutroom",
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#222222" : "#fcfdfe",
    titleBarStyle: "hiddenInset",
    trafficLightPosition: { x: 16, y: 17 },
    webPreferences: { autoplayPolicy: "no-user-gesture-required" },
  });
  editorWindow = window;
  window.once("closed", () => {
    editorWindow = null;
  });

  const isOurs = (target: string) => new URL(target).origin === new URL(url).origin;
  window.webContents.on("will-navigate", (event) => {
    if (!isOurs(event.url)) event.preventDefault();
  });
  /* Finished videos open in the browser, which can play them. */
  window.webContents.setWindowOpenHandler(({ url: target }) => {
    if (isOurs(target)) void shell.openExternal(target);
    return { action: "deny" };
  });
  /* The page leaves room for the buttons of the window when it sees this. */
  window.webContents.setUserAgent(`${window.webContents.getUserAgent()} CutroomApp`);
  followFullScreen(window);
  void window.loadURL(url);
}

/** Tells the page when the window has no buttons to leave room for. */
function followFullScreen(window: BrowserWindow): void {
  const tell = (isFullScreen: boolean) =>
    void window.webContents.executeJavaScript(
      `document.documentElement.classList.toggle("full-screen", ${isFullScreen})`,
    );
  window.on("enter-full-screen", () => tell(true));
  window.on("leave-full-screen", () => tell(false));
  window.webContents.on("dom-ready", () => tell(window.isFullScreen()));
}
