import { startEditor } from "./editor/startEditor.ts";
import { startHome } from "./home/home.ts";
import { initTheme } from "./lib/theme.ts";

/* Inside the desktop app, see styles/desktopApp.css. */
const isDesktopApp = navigator.userAgent.includes("CutroomApp");
document.documentElement.classList.toggle("desktop-app", isDesktopApp);

initTheme();

const slug = location.pathname.match(/^\/p\/([\w-]+)/)?.[1];
if (slug) startEditor(slug);
else startHome();
