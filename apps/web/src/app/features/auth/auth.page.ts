import { Component, inject, signal } from "@angular/core";
import { FormsModule } from "@angular/forms";
import { Router, RouterLink } from "@angular/router";
import { Api } from "../../core/api";
import { Icon } from "../../shared/icon";
@Component({
  standalone: true,
  imports: [FormsModule, RouterLink, Icon],
  templateUrl: "./auth.page.html",
  styleUrl: "./auth.page.css",
})
export class AuthPage {
  private api = inject(Api);
  private router = inject(Router);
  get register() {
    return this.router.url.includes("register");
  }
  email = "";
  password = "";
  busy = signal(false);
  error = signal("");
  async submit() {
    this.busy.set(true);
    this.error.set("");
    try {
      await this.api.auth(
        this.register ? "register" : "login",
        this.email,
        this.password,
      );
      await this.router.navigateByUrl("/app/projects");
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.busy.set(false);
    }
  }
}
