import { chromium, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { readFileSync, mkdirSync, copyFileSync } from "node:fs";
import { installVideoCursor, cleanScreenshotStyle } from "./video-cursor.mjs";

// Isolated browser data: never changes an existing user's demo.
const projectId = randomUUID();
const files = ["atelier", "botanique", "matieres"];
const assets = files.map((name) => {
  const bytes = readFileSync(`docs/demo-assets/${name}.jpg`);
  return {
    id: randomUUID(),
    projectId,
    width: 1200,
    height: 800,
    sizeBytes: bytes.length,
    contentUrl: `data:image/jpeg;base64,${bytes.toString("base64")}`,
  };
});
const object = (type, x, y, width, height, extra = {}) => ({
  id: randomUUID(),
  type,
  x,
  y,
  width,
  height,
  rotation: 0,
  opacity: 1,
  locked: false,
  z: 0,
  ...extra,
});
const text = (content, x, y, width, fontSize) =>
  object("text", x, y, width, 100, {
    text: content,
    fontFamily: "Georgia",
    fontSize,
    fontWeight: 400,
    color: "#293F35",
  });
const image = (index, x, y, width = 280, height = 280) =>
  object("image", x, y, width, height, { assetId: assets[index].id });
const updatedAt = new Date().toISOString();
const board = (title, objects) => ({
  id: randomUUID(),
  projectId,
  projectName: "Le sens de l'équilibre",
  title,
  snapshot: {
    schemaVersion: 1,
    presentation: { width: 1600, height: 1000, background: "#F8F5EF" },
    objects: objects.map((o, z) => ({ ...o, z })),
  },
  revision: 1,
  role: "owner",
  canExport: true,
  updatedAt,
});
const boards = [
  board("Un même rythme", [
    text("Trouver le bon équilibre.", 200, 115, 1100, 64),
    text("Trois inspirations, un même rythme.", 200, 220, 1100, 28),
    image(0, 200, 350),
    image(1, 660, 350),
    image(2, 1120, 650),
  ]),
  board("Chaque détail à sa place", [
    text("Chaque détail\nà sa place.", 650, 195, 800, 68),
    text("Aligner les bords.\nRetrouver le même espace.", 650, 440, 800, 30),
    image(0, 250, 100, 250, 200),
    image(1, 250, 420, 250, 200),
    image(2, 900, 700, 250, 200),
  ]),
];
const state = {
  schemaVersion: 1,
  projects: [
    { id: projectId, name: "Le sens de l'équilibre", boardCount: 2, updatedAt },
  ],
  boards,
  assets,
  leases: {},
  shares: {},
};

mkdirSync("artifacts/video-guides", { recursive: true });
mkdirSync("docs/screenshots", { recursive: true });
const browser = await chromium.launch();
try {
  const context = await browser.newContext({
    baseURL: process.env.LOCAL_DEMO_URL || "http://localhost:4200",
    viewport: { width: 1440, height: 1000 },
    recordVideo: {
      dir: "artifacts/video-guides",
      size: { width: 1440, height: 1000 },
    },
  });
  await installVideoCursor(context);
  await context.addInitScript((state) => {
    if (!localStorage.getItem("moodspace.demo.v1"))
      localStorage.setItem("moodspace.demo.v1", JSON.stringify(state));
  }, state);
  const page = await context.newPage();
  const video = page.video();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/api/**", (route) => {
    errors.push(`Unexpected API: ${route.request().url()}`);
    return route.abort();
  });
  const scenes = [
    {
      board: boards[0],
      from: [1260, 790],
      to: [1265, 494],
      expected: "Espacements égaux X : 180 px",
      png: "13-reperes-horizontaux.png",
    },
    {
      board: boards[1],
      from: [1025, 800],
      to: [379, 844],
      expected: "Espacements égaux Y : 120 px",
      png: "14-reperes-verticaux.png",
    },
  ];
  for (const scene of scenes) {
    await page.goto(`/app/boards/${scene.board.id}`);
    await expect(
      page.getByRole("button", { name: "Ajouter un rectangle" }),
    ).toBeEnabled();
    await expect(page.locator(".canvas-loading")).toHaveCount(0);
    const bounds = await page.locator("canvas.upper-canvas").boundingBox();
    const zoom = Math.max(
      0.25,
      Math.min(1, (bounds.width - 90) / 1600, (bounds.height - 90) / 1000),
    );
    const point = ([x, y]) => ({
      x: bounds.x + (bounds.width - 1600 * zoom) / 2 + x * zoom,
      y: bounds.y + (bounds.height - 1000 * zoom) / 2 + y * zoom,
    });
    const from = point(scene.from),
      to = point(scene.to);
    await page.mouse.move(from.x, from.y, { steps: 20 });
    await page.waitForTimeout(1700);
    await page.mouse.down();
    await page.waitForTimeout(400);
    await page.mouse.move(to.x, to.y, { steps: 80 });
    await expect(page.getByLabel("Repères de déplacement")).toContainText(
      scene.expected,
    );
    await page.waitForTimeout(2200);
    await page.screenshot({
      path: `docs/screenshots/${scene.png}`,
      style: cleanScreenshotStyle,
    });
    await page.mouse.up();
    await expect(page.getByLabel("Repères de déplacement")).toHaveCount(0);
    await expect(page.locator(".save-state")).toHaveText("Sauvegardé");
    await page.waitForTimeout(1300);
  }
  await context.close();
  copyFileSync(await video.path(), "docs/demo-reperes.webm");
  if (errors.length) throw new Error(errors.join("\n"));
  console.log(
    "Repères : 2 captures réelles et docs/demo-reperes.webm avec curseur visible.",
  );
} finally {
  await browser.close();
}
