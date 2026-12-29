import { Component, inject } from "@angular/core";
import { RouterOutlet, RouterLink } from "@angular/router";
import { Api } from "./core/api";
@Component({
  selector: "ms-root",
  standalone: true,
  imports: [RouterOutlet, RouterLink],
  host: { "[class.local-mode]": "api.isLocal" },
  templateUrl: "./app.html",
  styleUrl: "./app.css",
})
export class App {
  api = inject(Api);
}
