import { Backend, BoardEvents, ApiError } from "../../application/backend";
import {
  Board,
  Project,
  Snapshot,
  emptySnapshot,
  validateSnapshot,
} from "../../domain/board";
import {
  DEMO_USER,
  LOCAL_DATA_LIMIT,
  LOCAL_STORAGE_KEY,
  LocalAsset,
  LocalState,
} from "./local-state";

export interface LocalBackendOptions {
  storage: Pick<Storage, "getItem" | "setItem">;
  sessionId: string;
  seed: () => Promise<LocalState>;
  exclusive: <T>(action: () => T | Promise<T>) => Promise<T>;
  image: (file: File) => Promise<Omit<LocalAsset, "id" | "projectId">>;
  now?: () => number;
  dataLimit?: number;
  onStorage?: (listener: () => void) => () => void;
}

/** Adaptateur autonome : mêmes contrats de cas d'usage, données propres à cette origine. */
export class LocalBackend implements Backend {
  readonly kind = "local";
  private initialized?: Promise<void>;
  private listeners = new Set<() => void>();
  private publicAccess = new Map<string, { boardId: string; hash: string }>();
  constructor(private options: LocalBackendOptions) {}
  private now() {
    return (this.options.now ?? Date.now)();
  }
  private fail(status: number, code: string, message: string): never {
    throw new ApiError(status, code, message);
  }
  private read(): LocalState {
    let raw: string | null;
    try {
      raw = this.options.storage.getItem(LOCAL_STORAGE_KEY);
    } catch {
      return this.fail(
        503,
        "LOCAL_STORAGE_UNAVAILABLE",
        "Le stockage du navigateur est inaccessible. Autorisez-le pour utiliser la démo.",
      );
    }
    try {
      const state: LocalState = JSON.parse(raw ?? "null");
      if (
        !state ||
        state.schemaVersion !== 1 ||
        !Array.isArray(state.projects) ||
        !Array.isArray(state.boards) ||
        !Array.isArray(state.assets) ||
        !state.leases ||
        !state.shares
      )
        throw new Error();
      state.boards.forEach((b) => validateSnapshot(b.snapshot));
      return state;
    } catch {
      return this.fail(
        422,
        "LOCAL_DATA_INVALID",
        "Les données locales sont invalides ou proviennent d’une autre version. Réinitialisez la démo dans les paramètres pour repartir.",
      );
    }
  }
  private write(state: LocalState) {
    const json = JSON.stringify(state);
    if (json.length * 2 > (this.options.dataLimit ?? LOCAL_DATA_LIMIT))
      this.fail(
        507,
        "LOCAL_STORAGE_FULL",
        "Le stockage de la démo est plein. Supprimez des images inutilisées ou un projet avant de réessayer.",
      );
    try {
      this.options.storage.setItem(LOCAL_STORAGE_KEY, json);
    } catch {
      this.fail(
        507,
        "LOCAL_STORAGE_FULL",
        "Le navigateur refuse la sauvegarde locale. Libérez de l’espace ou autorisez le stockage ; vos dernières modifications restent dans l’onglet.",
      );
    }
  }
  private initialize() {
    return (this.initialized ??= this.options.exclusive(async () => {
      let exists: string | null;
      try {
        exists = this.options.storage.getItem(LOCAL_STORAGE_KEY);
      } catch {
        this.fail(
          503,
          "LOCAL_STORAGE_UNAVAILABLE",
          "Le stockage du navigateur est inaccessible.",
        );
      }
      if (exists === null) this.write(await this.options.seed());
      else this.read();
    }));
  }
  private async hash(token: string) {
    const bytes = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(token),
    );
    return Array.from(new Uint8Array(bytes), (v) =>
      v.toString(16).padStart(2, "0"),
    ).join("");
  }
  async request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
    if (path === "/demo/reset" && method === "POST") {
      await this.options.exclusive(async () =>
        this.write(await this.options.seed()),
      );
      this.initialized = Promise.resolve();
      this.publicAccess.clear();
      this.notify();
      return undefined as T;
    }
    await this.initialize();
    const url = new URL(path, "https://local.invalid");
    const parts = url.pathname.split("/").filter(Boolean);
    const params = (body && !(body instanceof FormData) ? body : {}) as Record<
      string,
      unknown
    >;
    let image: Omit<LocalAsset, "id" | "projectId"> | undefined;
    if (parts[0] === "projects" && parts[2] === "assets" && method === "POST") {
      const file = body instanceof FormData ? body.get("file") : undefined;
      if (!(file instanceof File))
        this.fail(422, "INVALID_IMAGE", "Choisissez une image.");
      image = await this.options.image(file);
    }
    const token =
      parts[0] === "public" ? decodeURIComponent(parts[2] ?? "") : undefined;
    const tokenHash = token ? await this.hash(token) : undefined;
    const newToken =
      parts[0] === "boards" && parts[2] === "share" && method === "POST"
        ? btoa(
            String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))),
          )
            .replaceAll("+", "-")
            .replaceAll("/", "_")
            .replaceAll("=", "")
        : undefined;
    const newHash = newToken ? await this.hash(newToken) : undefined;
    const value = await this.options.exclusive(() => {
      const state = this.read();
      const value = this.dispatch(
        state,
        parts,
        url.searchParams,
        method,
        params,
        body,
        image,
        tokenHash,
        newToken,
        newHash,
      );
      if (method !== "GET") this.write(state);
      if (
        token &&
        tokenHash &&
        value &&
        typeof value === "object" &&
        "id" in value
      )
        this.publicAccess.set(token, {
          boardId: String(value.id),
          hash: tokenHash,
        });
      return structuredClone(value) as T;
    });
    if (method !== "GET") this.notify();
    return value;
  }
  private name(value: unknown, max = 80) {
    if (
      typeof value !== "string" ||
      value.trim().length < 2 ||
      value.trim().length > max
    )
      this.fail(
        422,
        "INVALID_NAME",
        `Utilisez un nom de 2 à ${max} caractères.`,
      );
    return value.trim();
  }
  private project(state: LocalState, id: string) {
    return (
      state.projects.find((p) => p.id === id) ??
      this.fail(404, "NOT_FOUND", "Projet introuvable.")
    );
  }
  private board(state: LocalState, id: string) {
    return (
      state.boards.find((b) => b.id === id) ??
      this.fail(404, "NOT_FOUND", "Board introuvable.")
    );
  }
  private present(state: LocalState, board: Board): Board {
    return {
      ...board,
      projectName: this.project(state, board.projectId).name,
      shareEnabled: !!state.shares[board.id],
    };
  }
  private validLease(state: LocalState, id: string, leaseId: unknown) {
    const lease = state.leases[id];
    if (
      !lease ||
      lease.holder !== this.options.sessionId ||
      lease.leaseId !== leaseId ||
      lease.expiresAt <= this.now()
    )
      this.fail(
        423,
        "LEASE_EXPIRED",
        "Reprenez l’édition : le bail local a expiré.",
      );
    return lease;
  }
  private removeBoard(state: LocalState, id: string) {
    state.boards = state.boards.filter((b) => b.id !== id);
    delete state.leases[id];
    delete state.shares[id];
  }
  private dispatch(
    state: LocalState,
    p: string[],
    query: URLSearchParams,
    method: string,
    data: Record<string, unknown>,
    body?: unknown,
    image?: Omit<LocalAsset, "id" | "projectId">,
    tokenHash?: string,
    newToken?: string,
    newHash?: string,
  ): unknown {
    const timestamp = new Date(this.now()).toISOString();
    if (p[0] === "auth") {
      if (method === "GET" && p[1] === "me") return DEMO_USER;
      if (method === "GET" && p[1] === "csrf") return { ok: true };
      this.fail(
        403,
        "LOCAL_ONLY",
        "Cette démonstration s’ouvre sans compte. Les comptes et invitations sont disponibles dans la version serveur.",
      );
    }
    if (p[0] === "demo" && p[1] === "stats")
      return {
        projects: state.projects.length,
        boards: state.boards.length,
        assets: state.assets.length,
        bytes: JSON.stringify(state).length * 2,
        limit: this.options.dataLimit ?? LOCAL_DATA_LIMIT,
      };
    if (p[0] === "projects" && p.length === 1) {
      if (method === "GET")
        return state.projects.map((project) => ({
          ...project,
          boardCount: state.boards.filter((b) => b.projectId === project.id)
            .length,
        }));
      if (method === "POST") {
        if (state.projects.length >= 20)
          this.fail(422, "QUOTA", "20 projets maximum.");
        const project: Project = {
          id: crypto.randomUUID(),
          name: this.name(data["name"]),
          boardCount: 0,
          updatedAt: timestamp,
        };
        state.projects.unshift(project);
        return project;
      }
    }
    if (p[0] === "projects" && p.length >= 2) {
      const project = this.project(state, p[1]);
      if (p.length === 2 && method === "PATCH") {
        project.name = this.name(data["name"]);
        project.updatedAt = timestamp;
        return project;
      }
      if (p.length === 2 && method === "DELETE") {
        state.boards
          .filter((b) => b.projectId === project.id)
          .forEach((b) => this.removeBoard(state, b.id));
        state.assets = state.assets.filter((a) => a.projectId !== project.id);
        state.projects = state.projects.filter((a) => a.id !== project.id);
        return;
      }
      if (p[2] === "boards") {
        const boards = state.boards.filter((b) => b.projectId === project.id);
        if (method === "GET") return boards.map((b) => this.present(state, b));
        if (method === "POST") {
          if (boards.length >= 30)
            this.fail(422, "QUOTA", "30 boards maximum.");
          const board: Board = {
            id: crypto.randomUUID(),
            projectId: project.id,
            projectName: project.name,
            title: this.name(data["title"], 100),
            snapshot: emptySnapshot(),
            revision: 1,
            role: "owner",
            canExport: true,
            updatedAt: timestamp,
          };
          state.boards.unshift(board);
          project.updatedAt = timestamp;
          return board;
        }
      }
      if (p[2] === "assets") {
        const boardId =
          body instanceof FormData
            ? String(body.get("boardId") ?? "")
            : (query.get("boardId") ?? "");
        if (this.board(state, boardId).projectId !== project.id)
          this.fail(404, "NOT_FOUND", "Projet introuvable.");
        if (method === "GET")
          return state.assets.filter((a) => a.projectId === project.id);
        if (method === "POST" && image) {
          const asset: LocalAsset = {
            ...image,
            id: crypto.randomUUID(),
            projectId: project.id,
          };
          state.assets.unshift(asset);
          return asset;
        }
      }
    }
    if (p[0] === "boards" && p[1] === "shared-with-me") return [];
    if (p[0] === "boards") {
      const board = this.board(state, p[1]);
      if (p.length === 2 && method === "GET") return this.present(state, board);
      if (p.length === 2 && method === "PATCH") {
        board.title = this.name(data["title"], 100);
        board.updatedAt = timestamp;
        return this.present(state, board);
      }
      if (p.length === 2 && method === "DELETE") {
        this.removeBoard(state, board.id);
        return;
      }
      if (p[2] === "duplicate" && method === "POST") {
        if (
          state.boards.filter((b) => b.projectId === board.projectId).length >=
          30
        )
          this.fail(422, "QUOTA", "30 boards maximum.");
        const copy = {
          ...structuredClone(board),
          id: crypto.randomUUID(),
          title: board.title.slice(0, 92) + " (copie)",
          revision: 1,
          updatedAt: timestamp,
          shareEnabled: false,
        };
        state.boards.unshift(copy);
        return copy;
      }
      if (p[2] === "snapshot" && method === "PUT") {
        if (data["expectedRevision"] !== board.revision)
          this.fail(
            409,
            "REVISION_CONFLICT",
            "La composition a changé dans un autre onglet. Rechargez la version locale enregistrée.",
          );
        this.validLease(state, board.id, data["leaseId"]);
        const snapshot = data["snapshot"] as Snapshot;
        try {
          validateSnapshot(snapshot);
        } catch {
          this.fail(422, "INVALID_SNAPSHOT", "Composition invalide.");
        }
        if (
          snapshot.objects.some(
            (o) =>
              o.type === "image" &&
              !state.assets.some(
                (a) => a.id === o.assetId && a.projectId === board.projectId,
              ),
          )
        )
          this.fail(
            422,
            "INVALID_ASSET",
            "Une image n’appartient pas à ce projet.",
          );
        board.snapshot = structuredClone(snapshot);
        board.revision++;
        board.updatedAt = timestamp;
        return {
          revision: board.revision,
          boardId: board.id,
          savedAt: timestamp,
        };
      }
      if (p[2] === "lease") {
        if (method === "DELETE") {
          this.validLease(state, board.id, data["leaseId"]);
          delete state.leases[board.id];
          return;
        }
        if (method === "POST") {
          let lease = state.leases[board.id];
          if (p[3] === "renew")
            lease = this.validLease(state, board.id, data["leaseId"]);
          else if (
            lease &&
            lease.expiresAt > this.now() &&
            lease.holder !== this.options.sessionId
          )
            this.fail(
              423,
              "BOARD_LOCKED",
              "Ce board est ouvert en édition dans un autre onglet.",
            );
          if (!lease || lease.expiresAt <= this.now())
            lease = {
              leaseId: crypto.randomUUID(),
              holder: this.options.sessionId,
              expiresAt: 0,
            };
          lease.expiresAt = this.now() + 45000;
          state.leases[board.id] = lease;
          return {
            leaseId: lease.leaseId,
            expiresAt: new Date(lease.expiresAt).toISOString(),
          };
        }
      }
      if (p[2] === "share") {
        if (method === "POST" && newToken && newHash) {
          state.shares[board.id] = newHash;
          return { token: newToken, url: "/s/" + newToken };
        }
        if (method === "DELETE") {
          delete state.shares[board.id];
          return;
        }
      }
      if (p[2] === "members")
        this.fail(
          403,
          "LOCAL_ONLY",
          "Les invitations nécessitent la version serveur.",
        );
    }
    if (p[0] === "assets" && method === "DELETE") {
      const asset = state.assets.find((a) => a.id === p[1]);
      if (!asset) this.fail(404, "NOT_FOUND", "Image introuvable.");
      if (
        state.boards.some((b) =>
          b.snapshot.objects.some((o) => o.assetId === asset.id),
        )
      )
        this.fail(
          409,
          "ASSET_IN_USE",
          "Cette image est encore utilisée dans un board.",
        );
      state.assets = state.assets.filter((a) => a.id !== asset.id);
      return;
    }
    if (p[0] === "public" && p[1] === "boards" && method === "GET") {
      const id = Object.keys(state.shares).find(
        (id) => state.shares[id] === tokenHash,
      );
      if (!id)
        this.fail(
          404,
          "NOT_FOUND",
          "Ce board n’est plus disponible dans ce navigateur.",
        );
      const board = this.board(state, id);
      return {
        id: board.id,
        title: board.title,
        snapshot: board.snapshot,
        revision: board.revision,
        updatedAt: board.updatedAt,
      };
    }
    return this.fail(
      404,
      "NOT_FOUND",
      "Fonction indisponible dans cette version.",
    );
  }
  assetUrl(id: string, token?: string) {
    const state = this.read();
    const asset = state.assets.find((a) => a.id === id);
    if (!asset) return this.fail(404, "NOT_FOUND", "Image locale introuvable.");
    if (token) {
      const access = this.publicAccess.get(token);
      if (
        !access ||
        state.shares[access.boardId] !== access.hash ||
        !this.board(state, access.boardId).snapshot.objects.some(
          (o) => o.type === "image" && o.assetId === id,
        )
      )
        return this.fail(
          404,
          "NOT_FOUND",
          "Image locale indisponible pour cette présentation.",
        );
    }
    return asset.contentUrl;
  }
  watchBoard(id: string, callbacks: BoardEvents, token?: string) {
    let revision = this.board(this.read(), id).revision;
    let stopped = false;
    const update = () => {
      if (stopped) return;
      try {
        const state = this.read();
        const board = this.board(state, id);
        if (token) {
          const access = this.publicAccess.get(token);
          if (!access || state.shares[id] !== access.hash) {
            callbacks.revoked();
            return;
          }
        }
        if (board.revision !== revision) {
          revision = board.revision;
          callbacks.saved(revision);
        }
        callbacks.changed();
      } catch {
        callbacks.revoked();
      }
    };
    this.listeners.add(update);
    const off = this.options.onStorage?.(update);
    queueMicrotask(() => {
      if (!stopped) {
        callbacks.status(true);
        callbacks.presence(1);
        callbacks.publicCount(0);
      }
    });
    return () => {
      stopped = true;
      this.listeners.delete(update);
      off?.();
    };
  }
  private notify() {
    for (const listener of this.listeners) queueMicrotask(listener);
  }
}
