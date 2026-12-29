import { Component, input } from "@angular/core";
const paths: Record<string, string> = {
  grid: "M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z",
  plus: "M12 5v14M5 12h14",
  arrow: "m9 5 7 7-7 7",
  back: "m15 5-7 7 7 7",
  image:
    "M4 3h16a1 1 0 0 1 1 1v16H3V4a1 1 0 0 1 1-1Z M3 16l6-6 5 5 3-3 4 4 M15 7h.01",
  text: "M4 5V3h16v2M12 3v18M8 21h8",
  circle: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0",
  square: "M4 4h16v16H4z",
  palette:
    "M12 3a9 9 0 1 0 0 18c3 0 1-4 3-5s6 0 6-4a9 9 0 0 0-9-9Z M7 9h.01M11 6h.01M16 8h.01M6 14h.01",
  layers: "m12 3 10 6-10 6L2 9Z M2 13l10 6 10-6M2 17l10 6 10-6",
  cursor: "m5 3 14 9-7 1-3 7Z",
  hand: "M8 12V5a2 2 0 0 1 4 0v7-9a2 2 0 0 1 4 0v9-6a2 2 0 0 1 4 0v10c0 4-3 6-7 6-3 0-5-2-7-5l-3-5a2 2 0 0 1 3-2l2 2",
  undo: "M3 10h10a7 7 0 0 1 7 7v3M3 10l5-5M3 10l5 5",
  redo: "M21 10H11a7 7 0 0 0-7 7v3M21 10l-5-5M21 10l-5 5",
  share: "M12 16V3m-5 5 5-5 5 5M4 13v8h16v-8",
  download: "M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5",
  users:
    "M16 21v-3a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v3M9 10a4 4 0 1 0 0-8 4 4 0 0 0 0 8M18 3a4 4 0 0 1 0 8M22 21v-3a4 4 0 0 0-3-4",
  search: "M21 21l-6-6M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0",
  more: "M5 12h.01M12 12h.01M19 12h.01",
  settings:
    "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2",
  logout: "M9 3H3v18h6M9 12h12m-5-5 5 5-5 5",
  check: "m5 12 4 4L19 6",
  lock: "M6 10h12v11H6zM8 10V6a4 4 0 0 1 8 0v4",
  unlock: "M6 10h12v11H6zM8 10V6a4 4 0 0 1 8 0",
  trash: "M3 6h18M8 6V3h8v3M5 6l1 15h12l1-15M10 10v7M14 10v7",
  copy: "M8 8h13v13H8zM16 8V3H3v13h5",
  close: "m6 6 12 12M6 18 18 6",
  fit: "M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5",
  folder: "M3 5h6l2 2h10v13H3z",
  link: "m10 13 4-4M8 15l-2 2a4 4 0 0 1-6-6l5-5a4 4 0 0 1 6 0M16 9l2-2a4 4 0 0 1 6 6l-5 5a4 4 0 0 1-6 0",
  up: "m6 14 6-6 6 6",
  down: "m6 10 6 6 6-6",
  sun: "M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10M12 1v3M12 20v3M1 12h3M20 12h3M4 4l2 2M18 18l2 2M4 20l2-2M18 6l2-2",
  spark: "m12 3 3 6 6 3-6 3-3 6-3-6-6-3 6-3Z",
  minus: "M5 12h14",
  edit: "m16 3 5 5-12 12-6 1 1-6ZM13 6l5 5",
};
@Component({
  selector: "ms-icon",
  standalone: true,
  templateUrl: "./icon.html",
  styleUrl: "./icon.css",
})
export class Icon {
  name = input("grid");
  path() {
    return paths[this.name()] ?? paths["square"];
  }
}
