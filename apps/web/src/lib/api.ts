import type {
  ConnectAnswer,
  CreateProjectBody,
  ExportBody,
  ImportAnswer,
  OperationsAnswer,
  OperationsBody,
  SceneSourceAnswer,
  UiStateBody,
} from "@cutroom/contracts/api";
import type { ExportJob } from "@cutroom/contracts/events";
import type { Asset, ProjectSummary, ProjectView } from "@cutroom/contracts/project";

async function request<Answer>(path: string, init?: RequestInit): Promise<Answer> {
  const response = await fetch(path, init);
  const answer = await response
    .json()
    .catch(() => ({ error: "The server gave no answer." }) as unknown);
  if (!response.ok) {
    throw new Error((answer as { error?: string }).error || response.statusText);
  }
  return answer as Answer;
}

const get = <Answer>(path: string): Promise<Answer> => request(path);

const post = <Answer = unknown>(path: string, body: unknown = {}): Promise<Answer> =>
  request(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

export const api = {
  connect: () => get<ConnectAnswer>("/api/connect"),
  listProjects: () => get<ProjectSummary[]>("/api/projects"),
  createProject: (body: CreateProjectBody) => post<ProjectView>("/api/projects", body),
};

export type ProjectApi = ReturnType<typeof createProjectApi>;

/** The calls for one project. */
export function createProjectApi(slug: string) {
  const base = `/api/p/${slug}`;
  return {
    eventsUrl: `${base}/events`,
    project: () => get<ProjectView>(base),
    duplicate: () => post<ProjectView>(`${base}/duplicate`),
    moveToTrash: () => post(`${base}/trash`),
    showInFinder: () => post(`${base}/reveal`),
    apply: (body: OperationsBody) => post<OperationsAnswer>(`${base}/ops`, body),
    travel: (direction: "undo" | "redo") => post(`${base}/${direction}`),
    reportUiState: (body: UiStateBody) => post(`${base}/ui`, body),
    scene: (name: string) =>
      get<SceneSourceAnswer>(`${base}/scene?name=${encodeURIComponent(name)}`),
    importPath: (path: string) => post<ImportAnswer>(`${base}/import`, { path }),
    upload: (file: File) =>
      request<Asset>(`${base}/upload?name=${encodeURIComponent(file.name)}`, {
        method: "POST",
        body: file,
      }),
    exports: () => get<ExportJob[]>(`${base}/renders`),
    startExport: (body: ExportBody) => post<ExportJob>(`${base}/render`, body),
    cancelExport: (id: string) => post(`${base}/cancel`, { id }),
    revealExport: (name: string) => post(`${base}/reveal`, { name }),
  };
}
