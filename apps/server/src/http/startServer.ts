import http from "node:http";
import type { AddressInfo } from "node:net";
import type { LaunchBrowser } from "../browser/browser.ts";
import type { ServerConfig } from "../config.ts";
import { createCutroom, type Cutroom } from "../cutroom.ts";
import { sendJson } from "./exchange.ts";
import { HttpError } from "./httpError.ts";
import { guardRequest } from "./requestGuard.ts";
import { handleRequest } from "./routes.ts";

export interface RunningServer {
  cutroom: Cutroom;
  url: string;
  close(): void;
}

/** Starts Cutroom. It listens on this computer only. */
export async function startServer(
  config: ServerConfig,
  launchBrowser: LaunchBrowser,
): Promise<RunningServer> {
  const cutroom = createCutroom(config, launchBrowser);
  let port = config.port;

  const answer = async (request: http.IncomingMessage, response: http.ServerResponse) => {
    try {
      guardRequest(request.headers, port);
      const { pathname, searchParams: query } = new URL(request.url ?? "/", "http://localhost");
      const segments = pathname.split("/").slice(1).map(decodeURIComponent);
      await handleRequest({ cutroom, request, response, segments, query });
    } catch (error) {
      if (response.headersSent) response.destroy();
      else {
        const status = error instanceof HttpError ? error.status : 400;
        sendJson(response, { error: (error as Error).message }, status);
      }
    }
  };
  const server = http.createServer((request, response) => void answer(request, response));
  /* Uploads of long videos may take a while. */
  server.requestTimeout = 0;

  await new Promise<void>((resolve, reject) => {
    server.once("error", reject);
    server.listen(config.port, "127.0.0.1", resolve);
  });
  port = (server.address() as AddressInfo).port;
  cutroom.baseUrl = `http://127.0.0.1:${port}`;
  return {
    cutroom,
    url: cutroom.baseUrl,
    close() {
      server.close();
      server.closeAllConnections();
      cutroom.preview.close();
      cutroom.store.close();
    },
  };
}
