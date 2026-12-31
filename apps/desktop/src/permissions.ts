import { session } from "electron";

/** For the buttons that copy a command. */
const ALLOWED = new Set(["clipboard-sanitized-write"]);

/** Electron grants whatever a page asks for, such as the camera. Scenes are pages too. */
export function limitPermissions(partition?: string): void {
  const target = partition ? session.fromPartition(partition) : session.defaultSession;
  target.setPermissionRequestHandler((_page, permission, answer) =>
    answer(ALLOWED.has(permission)),
  );
  target.setPermissionCheckHandler((_page, permission) => ALLOWED.has(permission));
}
