import { chromium, request as playwrightRequest } from "@playwright/test";
import { mkdirSync } from "node:fs";
import {
  installVideoCursor,
  videoClick,
  cleanScreenshotStyle,
} from "./video-cursor.mjs";
import { createDemo, call, baseURL } from "./demo.mjs";
mkdirSync("docs/screenshots", { recursive: true });
mkdirSync("artifacts/video", { recursive: true });
const request = await playwrightRequest.newContext({ baseURL });
const demo = await createDemo(request);
const browser = await chromium.launch();
const guest = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  baseURL,
});
const login = await guest.newPage();
await login.goto("/login");
await login.getByRole("heading", { name: "Ravi de vous retrouver." }).waitFor();
await login.screenshot({ path: "docs/screenshots/01-connexion.png" });
await guest.close();
const context = await browser.newContext({
  storageState: await request.storageState(),
  viewport: { width: 1440, height: 1000 },
  baseURL,
  recordVideo: { dir: "artifacts/video", size: { width: 1440, height: 1000 } },
});
await installVideoCursor(context);
const page = await context.newPage();
const click = (locator) => videoClick(page, locator);
const errors = [];
page.on("pageerror", (error) => errors.push(error.message));
const capture = async (name) => {
  await page.screenshot({
    path: `docs/screenshots/${name}.png`,
    style: cleanScreenshotStyle,
  });
  console.log("Capture : " + name);
};
// Les pauses ci-dessous donnent un rythme lisible à la vidéo de démonstration.
await page.goto("/app/projects");
await page.getByRole("heading", { name: "Place à vos idées." }).waitFor();
await capture("02-projets");
await page.waitForTimeout(3000);
await click(page.locator(`a[href="/app/projects/${demo.project.id}"]`).first());
await page.getByRole("heading", { name: "Maison Sauvage" }).waitFor();
await capture("03-boards");
await page.waitForTimeout(3000);
await click(page.locator(`a[href="/app/boards/${demo.board.id}"]`).first());
await page.getByRole("button", { name: "Libérer l’édition" }).waitFor();
await page
  .locator(".editor-footer")
  .filter({ hasText: "Connecté au studio" })
  .waitFor();
await capture("04-editeur");
await page.waitForTimeout(4000);
await click(
  page.getByRole("button", {
    name: "Sélectionner L’essentiel, naturellement.",
    exact: true,
  }),
);
await page.getByLabel("Contenu du texte").waitFor();
await capture("05-inspecteur");
await page.waitForTimeout(3000);
await click(page.getByRole("button", { name: "Bibliothèque", exact: true }));
await page.waitForTimeout(2500);
await click(
  page.getByRole("button", { name: "Calques", exact: false }).first(),
);
await click(page.getByRole("button", { name: "Ajuster à la présentation" }));
await page.waitForTimeout(1500);
const downloadPromise = page.waitForEvent("download");
await click(page.getByRole("button", { name: "Exporter PNG" }));
const download = await downloadPromise;
await download.saveAs("docs/screenshots/10-export-presentation.png");
await page.waitForTimeout(2000);
await click(page.getByRole("button", { name: "Partager", exact: true }));
await click(
  page.getByRole("button", { name: /Créer un lien public|Régénérer un lien/ }),
);
const publicURL = await page
  .getByLabel("Votre lien de présentation")
  .inputValue();
await capture("06-partage");
await page.waitForTimeout(4000);
const publicContext = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  baseURL,
});
const publicPage = await publicContext.newPage();
await publicPage.goto(publicURL);
await publicPage.getByRole("heading", { name: demo.board.title }).waitFor();
await publicPage.locator(".canvas-container").waitFor();
await publicPage.waitForLoadState("networkidle");
await publicPage.screenshot({
  path: "docs/screenshots/07-presentation-publique.png",
});
await publicContext.close();
await click(page.getByRole("button", { name: "Fermer le partage" }));
await click(page.getByRole("link", { name: "Inviter", exact: true }));
await page.getByRole("heading", { name: "Une place pour chacun." }).waitFor();
await capture("08-membres");
await page.waitForTimeout(4000);
await page.goto("/app/projects");
await page.getByRole("heading", { name: "Place à vos idées." }).waitFor();
await page.waitForTimeout(3000);
await page.setViewportSize({ width: 390, height: 844 });
await capture("09-galerie-mobile");
await page.setViewportSize({ width: 1440, height: 1000 });
await page.goto(publicURL);
await page.getByRole("heading", { name: demo.board.title }).waitFor();
await page.waitForTimeout(4000);
const video = page.video();
await context.close();
await video.saveAs("docs/demo.webm");
await call(request, `/boards/${demo.board.id}/share`, "DELETE");
await request.dispose();
await browser.close();
if (errors.length) throw new Error("Erreurs navigateur : " + errors.join("\n"));
console.log(
  "Captures et vidéo enregistrées dans docs/. Le lien public de démonstration a été révoqué.",
);
