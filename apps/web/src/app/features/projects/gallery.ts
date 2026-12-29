import { Component, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { Api } from "../../core/api";
import { Board, Project } from "../../domain/board";
import { Icon } from "../../shared/icon";
import { DialogFocus } from "../../shared/dialog-focus";
@Component({
  standalone: true,
  imports: [FormsModule, RouterLink, Icon, DialogFocus],
  templateUrl: "./gallery.html",
  styleUrl: "./gallery.css",
})
export class Gallery {
  api = inject(Api);
  route = inject(ActivatedRoute);
  router = inject(Router);
  projectId = this.route.snapshot.paramMap.get("projectId");
  shared = this.router.url.includes("/shared");
  projectName = signal("");
  items = signal<
    (Partial<Board> & Partial<Project> & { id: string; updatedAt: string })[]
  >([]);
  loading = signal(true);
  error = signal("");
  menu = signal("");
  dialog = signal<{ rename?: string } | null>(null);
  dialogError = signal("");
  busy = signal(false);
  name = "";
  search = "";
  sort = "recent";
  constructor() {
    void this.load();
  }
  async load() {
    try {
      if (this.projectId) {
        const boards = await this.api.boards(this.projectId);
        this.items.set(boards);
        const projects = await this.api.projects();
        this.projectName.set(
          projects.find((p) => p.id === this.projectId)?.name ?? "Mon projet",
        );
      } else if (this.shared) {
        this.items.set(
          await this.api.request<Board[]>("/boards/shared-with-me"),
        );
      } else {
        this.items.set(await this.api.projects());
      }
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.loading.set(false);
    }
  }
  filtered() {
    return this.items()
      .filter((i) =>
        (i.name || i.title || "")
          .toLowerCase()
          .includes(this.search.toLowerCase()),
      )
      .sort((a, b) =>
        this.sort === "name"
          ? (a.name || a.title || "").localeCompare(b.name || b.title || "")
          : b.updatedAt.localeCompare(a.updatedAt),
      );
  }
  asBoard(item: Partial<Board>) {
    return item.snapshot ? (item as Board) : null;
  }
  initials(name = "") {
    return name
      .split(" ")
      .slice(0, 2)
      .map((w) => w[0])
      .join("");
  }
  date(value: string) {
    return new Intl.DateTimeFormat("fr", {
      day: "numeric",
      month: "short",
    }).format(new Date(value));
  }
  openCreate() {
    this.name = "";
    this.dialogError.set("");
    this.dialog.set({});
  }
  openRename(item: { id: string; name?: string; title?: string }) {
    this.name = item.name || item.title || "";
    this.dialogError.set("");
    this.dialog.set({ rename: item.id });
    this.menu.set("");
  }
  async saveDialog() {
    this.busy.set(true);
    try {
      const id = this.dialog()?.rename;
      const path = this.projectId
        ? id
          ? "/boards/" + id
          : `/projects/${this.projectId}/boards`
        : id
          ? "/projects/" + id
          : "/projects";
      const result = await this.api.request<{ id: string }>(
        path,
        id ? "PATCH" : "POST",
        this.projectId ? { title: this.name } : { name: this.name },
      );
      this.dialog.set(null);
      if (this.projectId && !id)
        await this.router.navigate(["/app/boards", result.id]);
      else await this.load();
    } catch (e) {
      this.dialogError.set((e as Error).message);
    } finally {
      this.busy.set(false);
    }
  }
  async duplicate(item: { id: string }) {
    try {
      await this.api.request(`/boards/${item.id}/duplicate`, "POST");
      this.menu.set("");
      await this.load();
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }
  async remove(item: { id: string; name?: string; title?: string }) {
    if (
      !confirm(
        `Supprimer « ${item.name || item.title} » et son contenu ? Cette action est définitive.`,
      )
    )
      return;
    try {
      await this.api.request(
        (this.projectId ? "/boards/" : "/projects/") + item.id,
        "DELETE",
      );
      await this.load();
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }
}
