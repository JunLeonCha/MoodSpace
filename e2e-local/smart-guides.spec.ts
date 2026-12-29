import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { smartGuideTests } from "../e2e-support/smart-guides";

let calls: string[];
test.beforeEach(async ({ page }) => {
  calls = [];
  await page.route("**/api/**", (route) => {
    calls.push(route.request().url());
    return route.abort();
  });
  page.on("websocket", (socket) => calls.push(socket.url()));
});
test.afterEach(() => expect(calls).toEqual([]));
smartGuideTests(async (page, snapshot) => {
  const projectId = randomUUID(),
    id = randomUUID();
  await page.addInitScript(
    ({ projectId, id, snapshot }) => {
      if (localStorage.getItem("moodspace.demo.v1")) return;
      const updatedAt = new Date().toISOString();
      localStorage.setItem(
        "moodspace.demo.v1",
        JSON.stringify({
          schemaVersion: 1,
          projects: [
            {
              id: projectId,
              name: "Étude des repères",
              boardCount: 1,
              updatedAt,
            },
          ],
          boards: [
            {
              id,
              projectId,
              projectName: "Étude des repères",
              title: "Aligner, espacer, composer",
              snapshot,
              revision: 1,
              role: "owner",
              canExport: true,
              updatedAt,
            },
          ],
          assets: [],
          leases: {},
          shares: {},
        }),
      );
    },
    { projectId, id, snapshot },
  );
  await page.goto(`/app/boards/${id}`);
  return async () =>
    page.evaluate(
      (id) =>
        JSON.parse(localStorage.getItem("moodspace.demo.v1")!).boards.find(
          (b: { id: string }) => b.id === id,
        ).snapshot,
      id,
    );
});
