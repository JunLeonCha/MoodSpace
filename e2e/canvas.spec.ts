import { test, expect } from "@playwright/test";
import { workspace, mutation } from "./helpers";
import { readFileSync } from "node:fs";
import path from "node:path";
test("déplacement au pointeur, verrouillage, zoom et export aux dimensions exactes", async ({
  page,
}) => {
  const { board } = await workspace(page.request);
  await page.goto("/app/boards/" + board.id);
  await expect(
    page.getByRole("button", { name: "Ajouter un rectangle" }),
  ).toBeEnabled();
  await expect(
    page.getByLabel("Importer une image", { exact: true }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Ajouter un rectangle" }).click();
  await expect(page.locator(".save-state")).toHaveText("Sauvegardé");
  const before = await (
    await page.request.get("/api/v1/boards/" + board.id)
  ).json();
  const box = (await page.locator("canvas.upper-canvas").boundingBox())!;
  const zoom = Math.max(
    0.25,
    Math.min(1, Math.min((box.width - 90) / 1600, (box.height - 90) / 1000)),
  );
  const start = {
    x: box.x + (box.width - 1600 * zoom) / 2 + 260 * zoom,
    y: box.y + (box.height - 1000 * zoom) / 2 + 260 * zoom,
  };
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + 80, start.y + 40, { steps: 10 });
  await page.mouse.up();
  await expect(page.locator(".save-state")).toHaveText("Sauvegardé");
  const moved = await (
    await page.request.get("/api/v1/boards/" + board.id)
  ).json();
  expect(moved.snapshot.objects[0].x).toBeGreaterThan(
    before.snapshot.objects[0].x + 100,
  );
  expect(moved.snapshot.objects[0].width).toBeCloseTo(
    before.snapshot.objects[0].width,
    1,
  );
  await page.getByRole("button", { name: "Verrouiller la sélection" }).click();
  await expect(page.locator(".save-state")).toHaveText("Sauvegardé");
  await page.mouse.move(start.x + 80, start.y + 40);
  await page.mouse.down();
  await page.mouse.move(start.x + 120, start.y + 90, { steps: 5 });
  await page.mouse.up();
  await page.getByRole("button", { name: "Augmenter le zoom" }).click();
  const locked = await (
    await page.request.get("/api/v1/boards/" + board.id)
  ).json();
  expect(locked.snapshot.objects[0].x).toBe(moved.snapshot.objects[0].x);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exporter PNG" }).click();
  const png = readFileSync((await (await download).path())!);
  expect(png.readUInt32BE(16)).toBe(1600);
  expect(png.readUInt32BE(20)).toBe(1000);
});
test("réutiliser un média conserve un seul fichier dans le projet", async ({
  page,
}) => {
  const { board, project } = await workspace(page.request);
  await page.goto("/app/boards/" + board.id);
  await expect(
    page.getByRole("button", { name: "Ajouter un rectangle" }),
  ).toBeEnabled();
  await expect(
    page.getByLabel("Importer une image", { exact: true }),
  ).toBeEnabled();
  await page
    .getByLabel("Importer une image", { exact: true })
    .setInputFiles(path.resolve("docs/demo-assets/atelier.jpg"));
  await expect(page.locator(".layer")).toHaveCount(1);
  await expect(page.locator(".save-state")).toHaveText("Sauvegardé");
  await page.getByRole("button", { name: "Bibliothèque", exact: true }).click();
  await page.getByRole("button", { name: /Réutiliser l’image/ }).click();
  await expect(
    page.getByRole("button", { name: "Calques 2", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".save-state")).toHaveText("Sauvegardé");
  const assets = await (
    await page.request.get(
      `/api/v1/projects/${project.id}/assets?boardId=${board.id}`,
    )
  ).json();
  const result = await (
    await page.request.get("/api/v1/boards/" + board.id)
  ).json();
  expect(assets).toHaveLength(1);
  expect(result.snapshot.objects).toHaveLength(2);
  expect(result.snapshot.objects[0].assetId).toBe(
    result.snapshot.objects[1].assetId,
  );
});
test("un viewer ne peut pas écrire par appel API manuel", async ({
  page,
  browser,
}) => {
  const { board } = await workspace(page.request);
  const viewer = await browser.newContext({ baseURL: "http://localhost:8088" });
  const email = `viewer-${Date.now()}@example.test`;
  await mutation(viewer.request, "/auth/register", "POST", {
    email,
    password: "Viewer-password-1234",
  });
  await mutation(page.request, `/boards/${board.id}/members`, "POST", {
    email,
    role: "viewer",
  });
  const second = await viewer.newPage();
  await second.goto("/app/boards/" + board.id);
  await expect(
    second.getByRole("button", { name: "Ajouter un texte" }),
  ).toBeDisabled();
  expect(
    (
      await mutation(viewer.request, `/boards/${board.id}/lease`, "POST")
    ).status(),
  ).toBe(403);
  expect(
    (
      await mutation(viewer.request, `/boards/${board.id}/snapshot`, "PUT", {
        expectedRevision: 1,
        snapshot: board.snapshot,
      })
    ).status(),
  ).toBe(403);
  await viewer.close();
});
