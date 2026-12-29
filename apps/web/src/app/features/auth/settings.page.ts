import { Component, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { Router } from "@angular/router";
import { Api } from "../../core/api";
@Component({
  standalone: true,
  imports: [FormsModule],
  templateUrl: "./settings.page.html",
  styleUrl: "./settings.page.css",
})
export class SettingsPage {
  api = inject(Api);
  router = inject(Router);
  current = "";
  next = "";
  error = signal("");
  busy = signal(false);
  stats = signal<{
    projects: number;
    boards: number;
    assets: number;
    bytes: number;
    limit: number;
  } | null>(null);
  constructor() {
    if (this.api.isLocal)
      void this.api
        .request<{
          projects: number;
          boards: number;
          assets: number;
          bytes: number;
          limit: number;
        }>("/demo/stats")
        .then((s) => this.stats.set(s))
        .catch((e) => this.error.set((e as Error).message));
  }
  async reset() {
    if (
      !confirm(
        "Effacer toutes vos créations locales et restaurer les exemples ? Cette action est définitive.",
      )
    )
      return;
    this.busy.set(true);
    try {
      await this.api.request("/demo/reset", "POST");
      await this.router.navigateByUrl("/app/projects");
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.busy.set(false);
    }
  }
  async save() {
    this.busy.set(true);
    try {
      await this.api.request("/auth/password", "PATCH", {
        currentPassword: this.current,
        password: this.next,
      });
      this.api.user.set(null);
      await this.router.navigateByUrl("/login");
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.busy.set(false);
    }
  }
}
