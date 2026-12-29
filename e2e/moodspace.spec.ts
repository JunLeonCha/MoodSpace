import { test, expect } from "@playwright/test";
import { account, csrf, mutation, workspace } from "./helpers";
import path from "node:path";
test("inscription, projet, board, édition, sauvegarde et rechargement", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/register");
  await page
    .getByLabel("Adresse email", { exact: true })
    .fill(`interface-${Date.now()}@example.test`);
  await page
    .getByLabel("Mot de passe", { exact: true })
    .fill("Interface-password-12345");
  await page.getByRole("button", { name: "Créer mon espace" }).click();
  await expect(
    page.getByRole("heading", { name: "Place à vos idées." }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Nouveau projet", exact: true })
    .click();
  await page.getByLabel("Nom du projet").fill("Atelier botanique");
  await page.getByRole("button", { name: "Créer et explorer" }).click();
  await page.getByRole("link", { name: "Atelier botanique" }).click();
  await expect(
    page.getByRole("heading", { name: "Atelier botanique" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Nouveau board", exact: true })
    .click();
  await page.getByLabel("Titre du board").fill("Slow living");
  await page.getByRole("button", { name: "Créer et explorer" }).click();
  await expect(
    page.getByRole("button", { name: "Ajouter un texte" }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Ajouter un texte" }).click();
  await page.getByLabel("Contenu du texte").fill("Les idées prennent forme.");
  await page.getByLabel("Position X", { exact: true }).fill("220");
  await page.getByLabel("Position Y", { exact: true }).fill("170");
  await page.getByLabel("Position Y", { exact: true }).press("Tab");
  await page.getByRole("button", { name: "Ajouter un rectangle" }).click();
  await page.getByLabel("Position X", { exact: true }).fill("900");
  await page.getByLabel("Position X", { exact: true }).press("Tab");
  await page
    .getByLabel("Importer une image", { exact: true })
    .setInputFiles(path.resolve("docs/demo-assets/botanique.jpg"));
  await expect(page.locator(".layer")).toHaveCount(3);
  await expect(page.locator(".save-state")).toHaveText("Sauvegardé");
  const before = await (
    await page.request.get("/api/v1/boards/" + page.url().split("/").pop())
  ).json();
  expect(before.snapshot.objects).toHaveLength(3);
  await page.reload();
  await expect(page.locator(".layer")).toHaveCount(3);
  await expect(
    page.getByRole("button", { name: "Ajouter un texte" }),
  ).toBeEnabled();
  const after = await (
    await page.request.get("/api/v1/boards/" + page.url().split("/").pop())
  ).json();
  expect(after.snapshot).toEqual(before.snapshot);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exporter PNG" }).click();
  const png = await download;
  expect(png.suggestedFilename()).toBe("slow-living.png");
  expect(errors).toEqual([]);
});
test("partage public anonyme, média privé et révocation", async ({
  page,
  browser,
}) => {
  const { board } = await workspace(page.request);
  await page.goto("/app/boards/" + board.id);
  await expect(
    page.getByRole("button", { name: "Ajouter un texte" }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Ajouter un texte" }).click();
  await expect(page.locator(".save-state")).toHaveText("Sauvegardé");
  await page.getByRole("button", { name: "Partager", exact: true }).click();
  await page.getByRole("button", { name: "Créer un lien public" }).click();
  const url = await page.getByLabel("Votre lien de présentation").inputValue();
  const publicContext = await browser.newContext();
  const publicPage = await publicContext.newPage();
  const publicFrames: string[] = [];
  publicPage.on("websocket", (socket) =>
    socket.on("framereceived", (frame) =>
      publicFrames.push(String(frame.payload)),
    ),
  );
  await publicPage.goto(url);
  await expect(
    publicPage.getByRole("heading", { name: board.title }),
  ).toBeVisible();
  await expect(
    publicPage.getByRole("button", { name: "Ajouter un texte" }),
  ).toHaveCount(0);
  await expect(page.locator(".public-visitors")).toHaveText(
    "1 visiteur(s) public(s)",
  );
  const owner = await (await page.request.get("/api/v1/auth/me")).json();
  expect(publicFrames.join("")).not.toContain(owner.email);
  await page.getByRole("button", { name: "Révoquer l’accès public" }).click();
  await expect(
    publicPage.getByRole("heading", {
      name: "Ce board n’est plus disponible.",
    }),
  ).toBeVisible();
  await publicPage.reload();
  await expect(
    publicPage.getByRole("heading", {
      name: "Ce board n’est plus disponible.",
    }),
  ).toBeVisible();
  await publicContext.close();
});
test("deux sessions du même utilisateur ne peuvent pas éditer simultanément", async ({
  page,
  browser,
}) => {
  const credentials = await account(page.request);
  const project = await (
    await mutation(page.request, "/projects", "POST", { name: "Concurrence" })
  ).json();
  const board = await (
    await mutation(page.request, `/projects/${project.id}/boards`, "POST", {
      title: "Board exclusif",
    })
  ).json();
  await page.goto("/app/boards/" + board.id);
  await expect(
    page.getByRole("button", { name: "Ajouter un texte" }),
  ).toBeEnabled();
  const other = await browser.newContext({ baseURL: "http://localhost:8088" });
  await mutation(other.request, "/auth/login", "POST", credentials);
  const second = await other.newPage();
  await second.goto("/app/boards/" + board.id);
  await expect(
    second.getByRole("button", { name: "Ajouter un texte" }),
  ).toBeDisabled();
  await expect(
    second.getByRole("button", { name: "Prendre l’édition" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Libérer l’édition" }).click();
  await second.getByRole("button", { name: "Prendre l’édition" }).click();
  await expect(
    second.getByRole("button", { name: "Ajouter un texte" }),
  ).toBeEnabled();
  await other.close();
});
test("échec de sauvegarde : mémoire conservée et nouvelle tentative", async ({
  page,
}) => {
  const { board } = await workspace(page.request);
  await page.goto("/app/boards/" + board.id);
  await expect(
    page.getByRole("button", { name: "Ajouter un texte" }),
  ).toBeEnabled();
  await page.route("**/snapshot", (route) => route.abort("failed"));
  await page.getByRole("button", { name: "Ajouter un texte" }).click();
  await expect(
    page.getByText("Non synchronisé", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".layer")).toHaveCount(1);
  await page.unroute("**/snapshot");
  await page.getByRole("button", { name: "Réessayer", exact: true }).click();
  await expect(page.locator(".save-state")).toHaveText("Sauvegardé");
});
test("409 suspend la sauvegarde et permet une copie JSON", async ({ page }) => {
  const { board } = await workspace(page.request);
  await page.goto("/app/boards/" + board.id);
  await expect(
    page.getByRole("button", { name: "Ajouter un texte" }),
  ).toBeEnabled();
  await page.route("**/snapshot", (route) =>
    route.fulfill({
      status: 409,
      contentType: "application/json",
      body: JSON.stringify({
        error: { code: "REVISION_CONFLICT", message: "Conflit de version" },
      }),
    }),
  );
  await page.getByRole("button", { name: "Ajouter un texte" }).click();
  await expect(
    page.getByText("Conflit de version", { exact: true }),
  ).toBeVisible();
  const pending = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Copier mon contenu en JSON" })
    .click();
  expect((await pending).suggestedFilename()).toBe(
    "moodspace-copie-locale.json",
  );
});
test("clavier, copie, undo et calques", async ({ page }) => {
  const { board } = await workspace(page.request);
  await page.goto("/app/boards/" + board.id);
  await expect(
    page.getByRole("button", { name: "Ajouter un rectangle" }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Ajouter un rectangle" }).click();
  await page.keyboard.press("Control+d");
  await expect(page.locator(".layer")).toHaveCount(2);
  await page.keyboard.press("Control+z");
  await expect(page.locator(".layer")).toHaveCount(1);
  await page.keyboard.press("Control+Shift+z");
  await expect(page.locator(".layer")).toHaveCount(2);
  await page
    .getByRole("button", { name: "Sélectionner Rectangle", exact: true })
    .first()
    .focus();
  await expect(
    page
      .getByRole("button", { name: "Sélectionner Rectangle", exact: true })
      .first(),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Position X", { exact: true })).toBeVisible();
});
