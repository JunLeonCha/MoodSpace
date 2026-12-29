import { Component, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { ActivatedRoute, RouterLink } from "@angular/router";
import { Api } from "../../core/api";
import { Icon } from "../../shared/icon";
interface Member {
  userId: string;
  email: string;
  role: "editor" | "viewer";
  canExport: boolean;
}
@Component({
  standalone: true,
  imports: [FormsModule, RouterLink, Icon],
  templateUrl: "./members.page.html",
  styleUrl: "./members.page.css",
})
export class MembersPage {
  api = inject(Api);
  route = inject(ActivatedRoute);
  id = this.route.snapshot.paramMap.get("boardId")!;
  members = signal<Member[]>([]);
  error = signal("");
  message = signal("");
  busy = signal(false);
  email = "";
  role = "viewer";
  constructor() {
    void this.load();
  }
  async load() {
    try {
      this.members.set(
        await this.api.request<Member[]>(`/boards/${this.id}/members`),
      );
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }
  async invite() {
    this.busy.set(true);
    this.error.set("");
    try {
      this.members.set(
        await this.api.request<Member[]>(`/boards/${this.id}/members`, "POST", {
          email: this.email,
          role: this.role,
          canExport: false,
        }),
      );
      this.email = "";
      this.message.set(
        "Invitation ajoutée. Le board apparaît dans « Partagés avec moi ».",
      );
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.busy.set(false);
    }
  }
  async update(m: Member, role: string, canExport: boolean) {
    try {
      this.members.set(
        await this.api.request<Member[]>(
          `/boards/${this.id}/members/${m.userId}`,
          "PATCH",
          { role, canExport },
        ),
      );
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }
  async remove(m: Member) {
    if (!confirm(`Retirer l’accès de ${m.email} ?`)) return;
    try {
      await this.api.request(
        `/boards/${this.id}/members/${m.userId}`,
        "DELETE",
      );
      await this.load();
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }
}
