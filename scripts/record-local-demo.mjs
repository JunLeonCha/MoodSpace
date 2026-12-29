import { chromium } from "@playwright/test";
import { mkdirSync } from "node:fs";
import {
  installVideoCursor,
  videoClick,
  cleanScreenshotStyle,
} from "./video-cursor.mjs";
const browser = await chromium.launch();
mkdirSync("artifacts/video-local", { recursive: true });
mkdirSync("docs/screenshots", { recursive: true });
const context = await browser.newContext({
  baseURL: process.env.LOCAL_DEMO_URL || "http://localhost:4200",
  viewport: { width: 1440, height: 1000 },
  recordVideo: {
    dir: "artifacts/video-local",
    size: { width: 1440, height: 1000 },
  },
});
await installVideoCursor(context);
const page = await context.newPage();
const click = (locator) => videoClick(page, locator);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.goto("/");
await page.getByRole("heading", { name: "Place à vos idées." }).waitFor();
await page.mouse.move(500, 225, { steps: 15 });
await page.waitForTimeout(2000);
await page.screenshot({
  path: "docs/screenshots/11-demo-locale.png",
  style: cleanScreenshotStyle,
});
await click(
  page.getByRole("link", { name: "Maison Sauvage", exact: false }).last(),
);
await page.waitForTimeout(1800);
await click(
  page
    .getByRole("link", { name: "L’essentiel, naturellement", exact: false })
    .last(),
);
await page.getByRole("button", { name: "Ajouter un texte" }).waitFor();
await page.waitForTimeout(2300);
await click(
  page.getByRole("button", {
    name: "Sélectionner L’essentiel, naturellement.",
    exact: true,
  }),
);
await page.waitForTimeout(1500);
await click(page.getByLabel("Contenu du texte"));
await page.getByLabel("Contenu du texte").fill("Une idée, un nouvel univers.");
await page.getByLabel("Contenu du texte").press("Tab");
await page.locator(".save-state").filter({ hasText: "Sauvegardé" }).waitFor();
await page.waitForTimeout(1800);
await click(page.getByRole("button", { name: "Annuler", exact: true }));
await page.locator(".save-state").filter({ hasText: "Sauvegardé" }).waitFor();
await page.waitForTimeout(1500);
await click(page.getByRole("button", { name: "Bibliothèque", exact: true }));
await page.waitForTimeout(2000);
await click(
  page.getByRole("button", { name: "Calques", exact: false }).first(),
);
const download = page.waitForEvent("download");
await click(page.getByRole("button", { name: "Exporter PNG" }));
await download;
await page.waitForTimeout(1500);
await click(page.getByRole("button", { name: "Partager", exact: true }));
await page.waitForTimeout(1200);
await click(page.getByRole("button", { name: "Créer un lien local" }));
const link = await page.getByLabel("Votre lien de présentation").inputValue();
await page.waitForTimeout(2200);
await click(page.getByRole("button", { name: "Fermer le partage" }));
await page.goto(link);
await page
  .getByRole("heading", { name: "L’essentiel, naturellement" })
  .waitFor();
await page.waitForLoadState("networkidle");
await page.mouse.move(760, 250, { steps: 20 });
await page.waitForTimeout(2500);
await click(page.getByRole("link", { name: "Données et réinitialisation" }));
await page
  .getByRole("heading", { name: "Vos données sur cet appareil" })
  .waitFor();
await page.mouse.move(710, 350, { steps: 15 });
await page.waitForTimeout(2500);
await page.screenshot({
  path: "docs/screenshots/12-donnees-locales.png",
  style: cleanScreenshotStyle,
});
const video = page.video();
await context.close();
await video.saveAs("docs/demo-local.webm");
await browser.close();
if (errors.length) throw new Error(errors.join("\n"));
console.log(
  "Vidéo locale enregistrée avec curseur et clics visibles : docs/demo-local.webm",
);
