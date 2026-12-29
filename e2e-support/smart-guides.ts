import { expect, Page, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
import {
  BoardObject,
  Snapshot,
  emptySnapshot,
} from "../apps/web/src/app/domain/board";

export type PrepareGuides = (
  page: Page,
  snapshot: Snapshot,
) => Promise<() => Promise<Snapshot>>;
const rectangle = (
  x: number,
  y: number,
  extra: Partial<BoardObject> = {},
): BoardObject => ({
  id: randomUUID(),
  type: "rect",
  x,
  y,
  width: 200,
  height: 200,
  rotation: 0,
  opacity: 1,
  z: 0,
  locked: false,
  color: "#819477",
  ...extra,
});
function snapshot(objects: BoardObject[]): Snapshot {
  return { ...emptySnapshot(), objects: objects.map((o, z) => ({ ...o, z })) };
}
async function ready(page: Page) {
  await expect(
    page.getByRole("button", { name: "Ajouter un rectangle" }),
  ).toBeEnabled();
  await expect(page.locator(".canvas-loading")).toHaveCount(0);
}
async function scene(page: Page, zoomIncrease = 0) {
  const bounds = (await page.locator("canvas.upper-canvas").boundingBox())!;
  const fit = Math.max(
    0.25,
    Math.min(1, (bounds.width - 90) / 1600, (bounds.height - 90) / 1000),
  );
  const zoom = fit + zoomIncrease;
  return (x: number, y: number) => ({
    x: bounds.x + (bounds.width - 1600 * zoom) / 2 + x * zoom,
    y: bounds.y + (bounds.height - 1000 * zoom) / 2 + y * zoom,
  });
}
async function move(
  page: Page,
  from: { x: number; y: number },
  to: { x: number; y: number },
) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 12 });
}
async function saved(page: Page) {
  await expect(page.locator(".save-state")).toHaveText("Sauvegardé");
}

/** The exact same pointer scenarios run against HTTP and localStorage. */
export function smartGuideTests(prepare: PrepareGuides) {
  for (const zoomed of [false, true]) {
    test(`alignement et espacement horizontal${zoomed ? " après zoom" : ", historique et PNG"}`, async ({
      page,
    }) => {
      const initial = snapshot([
        rectangle(200, 300),
        rectangle(600, 300, { color: "#C6AD8F", locked: true }),
        rectangle(1000, 600, { color: "#A9694C" }),
      ]);
      const read = await prepare(page, initial);
      await ready(page);
      if (zoomed)
        for (let i = 0; i < 3; i++)
          await page.getByRole("button", { name: "Augmenter le zoom" }).click();
      const point = await scene(page, zoomed ? 0.3 : 0);
      await move(page, point(1100, 700), point(1105, 404));
      const feedback = page.getByLabel("Repères de déplacement");
      await expect(feedback).toContainText("Alignement Y");
      await expect(feedback).toContainText("Espacements égaux X : 200 px");
      await page.mouse.up();
      await expect(feedback).toHaveCount(0);
      await expect
        .poll(async () => (await read()).objects[2].y)
        .toBeCloseTo(300, 3);
      await saved(page);
      const result = await read();
      expect(result.objects).toHaveLength(3);
      expect(result.objects[2].x).toBeCloseTo(1000, 3);
      expect(result.objects[2].y).toBeCloseTo(300, 3);
      expect(Object.keys(result).sort()).toEqual([
        "objects",
        "presentation",
        "schemaVersion",
      ]);
      expect(Object.keys(result.objects[2]).sort()).toEqual(
        Object.keys(initial.objects[2]).sort(),
      );
      if (!zoomed) {
        await page
          .getByRole("button", { name: "Annuler", exact: true })
          .click();
        await expect
          .poll(async () => (await read()).objects[2].y)
          .toBeCloseTo(600, 3);
        await saved(page);
        await page
          .getByRole("button", { name: "Rétablir", exact: true })
          .click();
        await expect
          .poll(async () => (await read()).objects[2].y)
          .toBeCloseTo(300, 3);
        await saved(page);
        const download = page.waitForEvent("download");
        await page
          .getByRole("button", { name: "Exporter PNG", exact: true })
          .click();
        expect((await download).suggestedFilename()).toMatch(/\.png$/);
      }
    });
  }

  test("espacement vertical et déplacement libre avec Alt", async ({
    page,
  }) => {
    const read = await prepare(
      page,
      snapshot([
        rectangle(300, 100, { width: 180, height: 180 }),
        rectangle(300, 380, { width: 180, height: 180, color: "#C6AD8F" }),
        rectangle(700, 700, { width: 180, height: 180, color: "#A9694C" }),
      ]),
    );
    await ready(page);
    const point = await scene(page);
    await move(page, point(790, 790), point(394, 755));
    await expect(page.getByLabel("Repères de déplacement")).toContainText(
      "Espacements égaux Y : 100 px",
    );
    await page.mouse.up();
    await expect
      .poll(async () => (await read()).objects[2].y)
      .toBeCloseTo(660, 3);
    await saved(page);
    expect((await read()).objects[2].y).toBeCloseTo(660, 3);
    await page.keyboard.down("Alt");
    await move(page, point(390, 750), point(394, 754));
    await expect(page.getByLabel("Repères de déplacement")).toHaveCount(0);
    await page.mouse.up();
    await page.keyboard.up("Alt");
    await expect
      .poll(async () => (await read()).objects[2].x)
      .toBeGreaterThan(302);
    await saved(page);
    const result = (await read()).objects[2];
    // Browser pointer coordinates may be rounded to a physical screen pixel.
    expect(result.x).toBeGreaterThan(302);
    expect(result.x).toBeLessThan(306);
    expect(result.y).toBeGreaterThan(662);
    expect(result.y).toBeLessThan(666);
  });

  test("les repères utilisent l'enveloppe d'un objet tourné", async ({
    page,
  }) => {
    const read = await prepare(
      page,
      snapshot([
        rectangle(200, 200, { height: 100, locked: true }),
        rectangle(800, 600, {
          width: 100,
          height: 200,
          rotation: 90,
          color: "#A9694C",
        }),
      ]),
    );
    await ready(page);
    const point = await scene(page);
    await move(page, point(700, 650), point(303, 253));
    await expect(page.getByLabel("Repères de déplacement")).toContainText(
      "Alignement X · Alignement Y",
    );
    await page.mouse.up();
    await expect
      .poll(async () => (await read()).objects[1].x)
      .toBeCloseTo(400, 3);
    await saved(page);
    const result = (await read()).objects[1];
    expect(result.x).toBeCloseTo(400, 3);
    expect(result.y).toBeCloseTo(200, 3);
    expect(result.rotation).toBeCloseTo(90, 3);
  });

  test("une sélection multiple s'aligne en conservant ses écarts internes", async ({
    page,
  }) => {
    const read = await prepare(
      page,
      snapshot([
        rectangle(200, 300, { width: 100, height: 100 }),
        rectangle(350, 300, { width: 100, height: 100, color: "#C6AD8F" }),
        rectangle(800, 600, { width: 250, height: 100, locked: true }),
      ]),
    );
    await ready(page);
    const point = await scene(page);
    const a = point(250, 350),
      b = point(400, 350);
    await page.mouse.click(a.x, a.y);
    await page.keyboard.down("Shift");
    await page.mouse.click(b.x, b.y);
    await page.keyboard.up("Shift");
    await expect(page.locator(".inspector-heading")).toContainText(
      "Sélection multiple",
    );
    await move(page, b, point(1003, 153));
    await expect(page.getByLabel("Repères de déplacement")).toContainText(
      "Alignement X",
    );
    await page.mouse.up();
    await expect
      .poll(async () => (await read()).objects[0].x)
      .toBeCloseTo(800, 2);
    await saved(page);
    const result = await read();
    expect(result.objects[0].x).toBeCloseTo(800, 2);
    expect(result.objects[1].x - result.objects[0].x).toBeCloseTo(150, 3);
    expect(result.objects[1].y - result.objects[0].y).toBeCloseTo(0, 3);
    expect(result.objects[2].x).toBe(800);
    expect(result.objects[2].y).toBe(600);
  });
}
