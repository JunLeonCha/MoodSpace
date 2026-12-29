import { Board, BoardObject, Project } from "../../domain/board";
import { LocalState, emptyLocalState } from "./local-state";
import { prepareLocalImage } from "./local-images";
import { ApiError } from "../../application/backend";

export async function seedLocalState(): Promise<LocalState> {
  const state = emptyLocalState(),
    timestamp = new Date().toISOString();
  for (const name of ["Maison Sauvage", "Café du matin", "Lignes & matières"]) {
    const project: Project = {
      id: crypto.randomUUID(),
      name,
      boardCount: 1,
      updatedAt: timestamp,
    };
    const board: Board = {
      id: crypto.randomUUID(),
      projectId: project.id,
      projectName: name,
      title:
        name === "Maison Sauvage"
          ? "L’essentiel, naturellement"
          : "Premières inspirations",
      revision: 1,
      role: "owner",
      canExport: true,
      updatedAt: timestamp,
      snapshot: {
        schemaVersion: 1,
        presentation: { width: 1600, height: 1000, background: "#F8F5EF" },
        objects: [],
      },
    };
    state.projects.push(project);
    state.boards.push(board);
  }
  const board = state.boards[0];
  for (const name of ["botanique.jpg", "atelier.jpg", "matieres.jpg"]) {
    const response = await fetch("/demo/" + name);
    if (!response.ok)
      throw new ApiError(
        503,
        "DEMO_ASSETS_MISSING",
        "Les illustrations de la démo ne sont pas disponibles. Rechargez la page.",
      );
    const image = await prepareLocalImage(
      new File([await response.blob()], name, { type: "image/jpeg" }),
    );
    state.assets.push({
      ...image,
      id: crypto.randomUUID(),
      projectId: board.projectId,
    });
  }
  const objects = board.snapshot.objects;
  const add = (type: BoardObject["type"], properties: Partial<BoardObject>) =>
    objects.push({
      id: crypto.randomUUID(),
      type,
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      rotation: 0,
      opacity: 1,
      locked: false,
      z: objects.length,
      ...properties,
    });
  const text = (
    text: string,
    x: number,
    y: number,
    width: number,
    fontSize: number,
    color = "#314D3F",
    fontFamily = "Georgia",
  ) =>
    add("text", {
      text,
      x,
      y,
      width,
      height: fontSize * 1.2,
      fontSize,
      fontFamily,
      fontWeight: 400,
      color,
    });
  text(
    "MAISON SAUVAGE  /  DIRECTION ARTISTIQUE — 01",
    75,
    47,
    1100,
    17,
    "#8C957E",
    "Arial",
  );
  text("L’essentiel, naturellement.", 70, 98, 1400, 80);
  text(
    "MATIÈRES BRUTES. LUMIÈRE DOUCE. ESPRIT LIBRE.",
    75,
    208,
    1000,
    17,
    "#8C957E",
    "Arial",
  );
  add("image", {
    assetId: state.assets[0].id,
    x: 75,
    y: 280,
    width: 430,
    height: 610,
  });
  add("image", {
    assetId: state.assets[1].id,
    x: 535,
    y: 280,
    width: 505,
    height: 315,
  });
  add("image", {
    assetId: state.assets[2].id,
    x: 535,
    y: 625,
    width: 505,
    height: 265,
  });
  add("rect", { x: 1080, y: 280, width: 440, height: 260, color: "#E7E8D8" });
  text("Moins de bruit.\nPlus de sens.", 1110, 330, 375, 56, "#506746");
  ["#314D3F", "#819477", "#C6AD8F", "#E8E0D1"].forEach((color, i) =>
    add("swatch", { x: 1080 + i * 110, y: 585, width: 90, height: 90, color }),
  );
  text(
    "FORÊT       SAUGE        SABLE        LIN",
    1083,
    700,
    450,
    13,
    "#89917E",
    "Arial",
  );
  text(
    "Revenir aux choses simples.\nCréer avec intention.",
    1080,
    780,
    450,
    31,
    "#6C7A5C",
  );
  text(
    "COLLECTION D’INSPIRATIONS  ·  AUTOMNE 2026",
    75,
    945,
    900,
    15,
    "#9BA18C",
    "Arial",
  );
  return state;
}
