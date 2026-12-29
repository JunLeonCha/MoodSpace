import { describe, it, expect, vi } from "vitest";
import { LocalBackend, LocalBackendOptions } from "./local-backend";
import { LOCAL_STORAGE_KEY, emptyLocalState } from "./local-state";
import {
  Board,
  Project,
  Snapshot,
  createObject,
  emptySnapshot,
} from "../../domain/board";
import { ApiError } from "../../application/backend";

class MemoryStorage {
  values = new Map<string, string>();
  fail = false;
  getItem(key: string) {
    return this.values.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    if (this.fail) throw new Error("quota");
    this.values.set(key, value);
  }
}
function lock() {
  let tail = Promise.resolve();
  return <T>(action: () => T | Promise<T>): Promise<T> => {
    const result = tail.then(action);
    tail = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  };
}
function fixture(
  storage = new MemoryStorage(),
  exclusive = lock(),
  overrides: Partial<LocalBackendOptions> = {},
) {
  const seed = vi.fn(async () => emptyLocalState());
  let now = 100000;
  const options: LocalBackendOptions = {
    storage,
    sessionId: "tab-a",
    seed,
    exclusive,
    now: () => now,
    image: async () => ({
      width: 20,
      height: 20,
      sizeBytes: 50,
      contentUrl: "data:image/png;base64,AAAA",
    }),
    ...overrides,
  };
  return {
    backend: new LocalBackend(options),
    storage,
    seed,
    options,
    advance: (ms: number) => (now += ms),
  };
}
async function workspace(backend: LocalBackend) {
  const project = await backend.request<Project>("/projects", "POST", {
    name: "Mon studio",
  });
  const board = await backend.request<Board>(
    `/projects/${project.id}/boards`,
    "POST",
    { title: "Direction naturelle" },
  );
  return { project, board };
}
async function lease(backend: LocalBackend, id: string) {
  return backend.request<{ leaseId: string }>(`/boards/${id}/lease`, "POST");
}
describe("LocalBackend autonome", () => {
  it("ouvre un studio sans compte et initialise une seule fois", async () => {
    const f = fixture();
    expect(await f.backend.request("/auth/me")).toMatchObject({
      email: "studio@demo.local",
    });
    await f.backend.request("/projects");
    expect(f.seed).toHaveBeenCalledTimes(1);
    expect(f.storage.getItem(LOCAL_STORAGE_KEY)).not.toBeNull();
  });
  it("retrouve projets et boards dans une nouvelle instance", async () => {
    const f = fixture();
    const w = await workspace(f.backend);
    const reload = new LocalBackend(f.options);
    expect(await reload.request("/projects")).toMatchObject([
      { name: "Mon studio", boardCount: 1 },
    ]);
    expect((await reload.request<Board>("/boards/" + w.board.id)).title).toBe(
      "Direction naturelle",
    );
    expect(f.seed).toHaveBeenCalledTimes(1);
  });
  it("renomme et supprime un projet avec ses boards", async () => {
    const { backend } = fixture();
    const w = await workspace(backend);
    await backend.request("/projects/" + w.project.id, "PATCH", {
      name: "Nouveau studio",
    });
    expect(
      (await backend.request<Board>("/boards/" + w.board.id)).projectName,
    ).toBe("Nouveau studio");
    await backend.request("/projects/" + w.project.id, "DELETE");
    await expect(
      backend.request("/boards/" + w.board.id),
    ).rejects.toMatchObject({ status: 404 });
  });
  it("refuse les noms et les quotas hors limites", async () => {
    const { backend } = fixture();
    await expect(
      backend.request("/projects", "POST", { name: "x" }),
    ).rejects.toMatchObject({ status: 422 });
    for (let i = 0; i < 20; i++)
      await backend.request("/projects", "POST", { name: "Projet " + i });
    await expect(
      backend.request("/projects", "POST", { name: "Un de trop" }),
    ).rejects.toMatchObject({ code: "QUOTA" });
  });
  it("sauvegarde les objets avec révision monotone et sans mutation extérieure", async () => {
    const { backend } = fixture();
    const { board } = await workspace(backend);
    const l = await lease(backend, board.id);
    const s = { ...emptySnapshot(), objects: [createObject("rect")] };
    const result = await backend.request<{ revision: number }>(
      "/boards/" + board.id + "/snapshot",
      "PUT",
      { snapshot: s, expectedRevision: 1, leaseId: l.leaseId },
    );
    expect(result.revision).toBe(2);
    s.objects[0].x = 999;
    expect(
      (await backend.request<Board>("/boards/" + board.id)).snapshot.objects[0]
        .x,
    ).toBe(140);
  });
  it("deux sauvegardes simultanées ne peuvent pas écraser la même révision", async () => {
    const { backend } = fixture();
    const { board } = await workspace(backend);
    const l = await lease(backend, board.id);
    const params = {
      snapshot: emptySnapshot(),
      expectedRevision: 1,
      leaseId: l.leaseId,
    };
    const results = await Promise.allSettled([
      backend.request("/boards/" + board.id + "/snapshot", "PUT", params),
      backend.request("/boards/" + board.id + "/snapshot", "PUT", params),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(results.find((r) => r.status === "rejected")).toMatchObject({
      reason: { status: 409 },
    });
  });
  it("coordonne l’exclusivité entre deux onglets, puis permet une reprise", async () => {
    const storage = new MemoryStorage(),
      exclusive = lock(),
      f = fixture(storage, exclusive);
    const second = new LocalBackend({ ...f.options, sessionId: "tab-b" });
    const { board } = await workspace(f.backend);
    const l = await lease(f.backend, board.id);
    await expect(lease(second, board.id)).rejects.toMatchObject({
      status: 423,
    });
    await f.backend.request("/boards/" + board.id + "/lease", "DELETE", {
      leaseId: l.leaseId,
    });
    expect(await lease(second, board.id)).toHaveProperty("leaseId");
  });
  it("refuse les baux expirés et les snapshots malformés", async () => {
    const f = fixture();
    const { board } = await workspace(f.backend);
    const l = await lease(f.backend, board.id);
    f.advance(45001);
    await expect(
      f.backend.request("/boards/" + board.id + "/snapshot", "PUT", {
        snapshot: emptySnapshot(),
        expectedRevision: 1,
        leaseId: l.leaseId,
      }),
    ).rejects.toMatchObject({ status: 423 });
    const next = await lease(f.backend, board.id);
    await expect(
      f.backend.request("/boards/" + board.id + "/snapshot", "PUT", {
        snapshot: null,
        expectedRevision: 1,
        leaseId: next.leaseId,
      }),
    ).rejects.toMatchObject({ status: 422 });
  });
  it("persiste les médias et interdit les références à un autre projet", async () => {
    const { backend } = fixture();
    const a = await workspace(backend),
      b = await workspace(backend);
    const form = new FormData();
    form.set("boardId", a.board.id);
    form.set("file", new File(["png"], "photo.png"));
    const asset = await backend.request<{ id: string }>(
      `/projects/${a.project.id}/assets`,
      "POST",
      form,
    );
    expect(backend.assetUrl(asset.id)).toBe("data:image/png;base64,AAAA");
    const l = await lease(backend, b.board.id);
    const image = createObject("image");
    delete image.color;
    image.assetId = asset.id;
    await expect(
      backend.request("/boards/" + b.board.id + "/snapshot", "PUT", {
        snapshot: { ...emptySnapshot(), objects: [image] },
        expectedRevision: 1,
        leaseId: l.leaseId,
      }),
    ).rejects.toMatchObject({ code: "INVALID_ASSET" });
  });
  it("un partage local est hashé et révoquable, sa duplication reste privée", async () => {
    const f = fixture();
    const { board } = await workspace(f.backend);
    const share = await f.backend.request<{ token: string }>(
      "/boards/" + board.id + "/share",
      "POST",
    );
    expect(f.storage.getItem(LOCAL_STORAGE_KEY)).not.toContain(share.token);
    expect(
      await f.backend.request("/public/boards/" + share.token),
    ).toMatchObject({ id: board.id });
    const copy = await f.backend.request<Board>(
      "/boards/" + board.id + "/duplicate",
      "POST",
    );
    expect(copy.shareEnabled).toBe(false);
    await f.backend.request("/boards/" + board.id + "/share", "DELETE");
    await expect(
      f.backend.request("/public/boards/" + share.token),
    ).rejects.toMatchObject({ status: 404 });
  });
  it("une seconde création de lien invalide la première", async () => {
    const { backend } = fixture();
    const { board } = await workspace(backend);
    const first = await backend.request<{ token: string }>(
      "/boards/" + board.id + "/share",
      "POST",
    );
    await backend.request("/boards/" + board.id + "/share", "POST");
    await expect(
      backend.request("/public/boards/" + first.token),
    ).rejects.toMatchObject({ status: 404 });
  });
  it("signale une erreur de quota sans détruire la sauvegarde précédente", async () => {
    const f = fixture();
    const { board } = await workspace(f.backend);
    const l = await lease(f.backend, board.id);
    const before = f.storage.getItem(LOCAL_STORAGE_KEY);
    f.storage.fail = true;
    await expect(
      f.backend.request("/boards/" + board.id + "/snapshot", "PUT", {
        snapshot: { ...emptySnapshot(), objects: [createObject("rect")] },
        expectedRevision: 1,
        leaseId: l.leaseId,
      }),
    ).rejects.toMatchObject({ code: "LOCAL_STORAGE_FULL" });
    expect(f.storage.getItem(LOCAL_STORAGE_KEY)).toBe(before);
  });
  it("applique un budget local avant de valider une écriture", async () => {
    const { backend } = fixture(undefined, undefined, { dataLimit: 1500 });
    await expect(
      backend.request("/projects", "POST", { name: "Un projet" }),
    ).resolves.toBeDefined();
    const requests = Array.from({ length: 15 }, (_, i) =>
      backend.request("/projects", "POST", { name: "Projet " + i }),
    );
    const results = await Promise.allSettled(requests);
    expect(
      results.some(
        (r) =>
          r.status === "rejected" && r.reason.code === "LOCAL_STORAGE_FULL",
      ),
    ).toBe(true);
  });
  it("conserve les données corrompues jusqu’à une réinitialisation explicite", async () => {
    const f = fixture();
    f.storage.setItem(LOCAL_STORAGE_KEY, "{corrompu");
    f.storage.setItem("autre-application", "à conserver");
    await expect(f.backend.request("/projects")).rejects.toMatchObject({
      code: "LOCAL_DATA_INVALID",
    });
    expect(f.storage.getItem(LOCAL_STORAGE_KEY)).toBe("{corrompu");
    await f.backend.request("/demo/reset", "POST");
    expect(await f.backend.request("/projects")).toEqual([]);
    expect(f.storage.getItem("autre-application")).toBe("à conserver");
  });
  it("ne propose ni fausse connexion ni invitation distante", async () => {
    const { backend } = fixture();
    const { board } = await workspace(backend);
    await expect(
      backend.request("/auth/login", "POST", {}),
    ).rejects.toBeInstanceOf(ApiError);
    await expect(
      backend.request("/boards/" + board.id + "/members", "POST", {}),
    ).rejects.toMatchObject({ code: "LOCAL_ONLY" });
  });
  it("notifie les révisions locales et nettoie les abonnements", async () => {
    const { backend } = fixture();
    const { board } = await workspace(backend);
    const saved = vi.fn(),
      events = {
        saved,
        presence: vi.fn(),
        publicCount: vi.fn(),
        status: vi.fn(),
        revoked: vi.fn(),
        changed: vi.fn(),
      };
    const stop = backend.watchBoard(board.id, events);
    const l = await lease(backend, board.id);
    await backend.request("/boards/" + board.id + "/snapshot", "PUT", {
      snapshot: emptySnapshot(),
      expectedRevision: 1,
      leaseId: l.leaseId,
    });
    await Promise.resolve();
    expect(saved).toHaveBeenCalledWith(2);
    stop();
    await backend.request("/boards/" + board.id + "/snapshot", "PUT", {
      snapshot: emptySnapshot(),
      expectedRevision: 2,
      leaseId: l.leaseId,
    });
    await Promise.resolve();
    expect(saved).toHaveBeenCalledTimes(1);
  });
});
