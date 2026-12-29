import { Component, inject } from "@angular/core";
import {
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from "@angular/router";
import { Api } from "../../core/api";
import { Icon } from "../../shared/icon";
@Component({
  standalone: true,
  imports: [RouterLink, RouterLinkActive, RouterOutlet, Icon],
  templateUrl: "./projects.page.html",
  styleUrl: "./projects.page.css",
})
export class ProjectsPage {
  api = inject(Api);
  private router = inject(Router);
  async logout() {
    await this.api.logout();
    await this.router.navigateByUrl("/login");
  }
}
