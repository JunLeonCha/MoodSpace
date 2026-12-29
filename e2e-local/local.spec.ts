import { test, expect, Page } from "@playwright/test";
import path from "node:path";
async function noServer(page: Page) {
  const calls: string[] = [];
  await page.route("**/api/**", (route) => {
    calls.push(route.request().url());
    return route.abort();
  });
  page.on("websocket", (socket) => calls.push(socket.url()));
  return calls;
}
async function openExample(page: Page) {
  await page.goto("/app/projects");
  await expect(
    page.getByRole("heading", { name: "Place à vos idées." }),
  ).toBeVisible();
  await page
    .getByRole("link", { name: "Maison Sauvage", exact: false })
    .last()
    .click();
  await page
    .getByRole("link", { name: "L’essentiel, naturellement", exact: false })
    .last()
    .click();
  await expect(
    page.getByRole("button", { name: "Ajouter un texte" }),
  ).toBeEnabled();
}
test("studio prérempli, images et export sans API ni WebSocket", async ({
  page,
}) => {
  const calls = await noServer(page);
  await openExample(page);
  await expect(page.getByLabel("Mode de démonstration")).toBeVisible();
  await expect(page.locator(".layer")).toHaveCount(15);
  await expect(page.locator(".editor-footer")).toContainText(
    "Stockage local prêt",
  );
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exporter PNG" }).click();
  expect((await download).suggestedFilename()).toContain(".png");
  expect(calls).toEqual([]);
});
test("création, import, sauvegarde et réouverture du navigateur", async ({
  page,
  browser,
}) => {
  const calls = await noServer(page);
  await page.goto("/");
  await page
    .getByRole("button", { name: "Nouveau projet", exact: true })
    .click();
  await page.getByLabel("Nom du projet").fill("Studio persistant");
  await page.getByRole("button", { name: "Créer et explorer" }).click();
  await page
    .getByRole("link", { name: "Studio persistant", exact: false })
    .last()
    .click();
  await page
    .getByRole("button", { name: "Nouveau board", exact: true })
    .click();
  await page.getByLabel("Titre du board").fill("Board local");
  await page.getByRole("button", { name: "Créer et explorer" }).click();
  await expect(
    page.getByRole("button", { name: "Ajouter un texte" }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Ajouter un texte" }).click();
  await page.getByLabel("Contenu du texte").fill("Conservé sur cet appareil");
  await page.getByLabel("Contenu du texte").press("Tab");
  await expect(
    page.getByLabel("Importer une image", { exact: true }),
  ).toBeEnabled();
  await page
    .getByLabel("Importer une image", { exact: true })
    .setInputFiles(path.resolve("docs/demo-assets/atelier.jpg"));
  await expect(page.locator(".layer")).toHaveCount(2);
  await expect(page.locator(".save-state")).toHaveText("Sauvegardé");
  const url = page.url();
  await page.reload();
  await expect(page.locator(".layer")).toHaveCount(2);
  const state = await page.context().storageState();
  const context = await browser.newContext({
    storageState: state,
    baseURL: "http://localhost:4200",
  });
  const reopened = await context.newPage();
  const reopenedCalls = await noServer(reopened);
  await reopened.goto(url);
  await expect(reopened.locator(".layer")).toHaveCount(2);
  await expect(
    reopened.getByRole("button", {
      name: "Sélectionner Conservé sur cet appareil",
    }),
  ).toBeVisible();
  expect(calls).toEqual([]);
  expect(reopenedCalls).toEqual([]);
  await context.close();
});
test("lien local lisible dans le même navigateur et révocation", async ({
  page,
  context,
  browser,
}) => {
  const calls = await noServer(page);
  await openExample(page);
  await page.getByRole("button", { name: "Partager", exact: true }).click();
  await expect(
    page.getByText(/Ce lien fonctionne uniquement dans ce navigateur/),
  ).toBeVisible();
  await page.getByRole("button", { name: "Créer un lien local" }).click();
  const url = await page.getByLabel("Votre lien de présentation").inputValue();
  const viewer = await context.newPage();
  await noServer(viewer);
  await viewer.goto(url);
  await expect(
    viewer.getByRole("heading", { name: "L’essentiel, naturellement" }),
  ).toBeVisible();
  await expect(
    viewer.getByRole("button", { name: "Ajouter un texte" }),
  ).toHaveCount(0);
  const otherContext = await browser.newContext();
  const other = await otherContext.newPage();
  await other.goto(url);
  await expect(
    other.getByRole("heading", { name: "Ce board n’est plus disponible." }),
  ).toBeVisible();
  await otherContext.close();
  await page.getByRole("button", { name: "Révoquer l’accès public" }).click();
  await expect(
    viewer.getByRole("heading", { name: "Ce board n’est plus disponible." }),
  ).toBeVisible();
  expect(calls).toEqual([]);
});
test("réinitialisation limitée aux données MoodSpace après confirmation", async ({
  page,
}) => {
  await page.goto("/app/projects");
  await page.evaluate(() =>
    localStorage.setItem("autre-application", "conserver"),
  );
  await page
    .getByRole("button", { name: "Nouveau projet", exact: true })
    .click();
  await page.getByLabel("Nom du projet").fill("À effacer");
  await page.getByRole("button", { name: "Créer et explorer" }).click();
  await page.getByRole("link", { name: "Données et réinitialisation" }).click();
  page.once("dialog", (dialog) => dialog.dismiss());
  await page
    .getByRole("button", { name: "Réinitialiser la démo locale" })
    .click();
  await expect(page.getByText("4 projets", { exact: false })).toBeVisible();
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("button", { name: "Réinitialiser la démo locale" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Place à vos idées." }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "À effacer" })).toHaveCount(0);
  expect(
    await page.evaluate(() => localStorage.getItem("autre-application")),
  ).toBe("conserver");
});
test("données corrompues signalées, puis récupération volontaire", async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem("moodspace.demo.v1", "{cassé"),
  );
  await page.goto("/app/projects");
  await expect(page.getByRole("alert")).toContainText(
    "données locales sont invalides",
  );
  await page.getByRole("link", { name: "Données et réinitialisation" }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByRole("button", { name: "Réinitialiser la démo locale" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Place à vos idées." }),
  ).toBeVisible();
});
