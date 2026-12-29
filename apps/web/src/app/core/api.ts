import { Injectable, signal, inject } from "@angular/core";
import { BACKEND } from "./backend-provider";
export { ApiError } from "../application/backend";
import { Asset, Board, Project, Snapshot, User } from "../domain/board";
@Injectable({ providedIn: "root" })
export class Api {
  readonly backend = inject(BACKEND);
  readonly isLocal = this.backend.kind === "local";
  readonly user = signal<User | null>(null);
  async request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
    return this.backend.request<T>(path, method, body);
  }
  assetUrl(id: string, publicToken?: string) {
    return this.backend.assetUrl(id, publicToken);
  }
  async session() {
    try {
      const user = await this.request<User>("/auth/me");
      this.user.set(user);
      return user;
    } catch {
      this.user.set(null);
      return null;
    }
  }
  async auth(mode: "login" | "register", email: string, password: string) {
    await this.request("/auth/csrf");
    const user = await this.request<User>("/auth/" + mode, "POST", {
      email,
      password,
    });
    this.user.set(user);
    return user;
  }
  async logout() {
    await this.request("/auth/logout", "POST");
    this.user.set(null);
  }
  projects() {
    return this.request<Project[]>("/projects");
  }
  boards(id: string) {
    return this.request<Board[]>(`/projects/${id}/boards`);
  }
  board(id: string) {
    return this.request<Board>(`/boards/${id}`);
  }
  save(
    id: string,
    snapshot: Snapshot,
    expectedRevision: number,
    leaseId: string,
  ) {
    return this.request<{ revision: number }>(`/boards/${id}/snapshot`, "PUT", {
      snapshot,
      expectedRevision,
      leaseId,
    });
  }
  async upload(projectId: string, boardId: string, file: File) {
    const body = new FormData();
    body.append("file", file);
    body.append("boardId", boardId);
    return this.request<Asset>(`/projects/${projectId}/assets`, "POST", body);
  }
}
