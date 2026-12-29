import { expect } from "@playwright/test";
import { smartGuideTests } from "../e2e-support/smart-guides";
import { mutation, workspace } from "./helpers";

smartGuideTests(async (page, snapshot) => {
  const { board } = await workspace(page.request);
  const { leaseId } = await (
    await mutation(page.request, `/boards/${board.id}/lease`, "POST")
  ).json();
  const response = await mutation(
    page.request,
    `/boards/${board.id}/snapshot`,
    "PUT",
    {
      snapshot,
      expectedRevision: board.revision,
      leaseId,
    },
  );
  expect(response.ok()).toBe(true);
  await mutation(page.request, `/boards/${board.id}/lease`, "DELETE", {
    leaseId,
  });
  await page.goto(`/app/boards/${board.id}`);
  return async () =>
    (await (await page.request.get(`/api/v1/boards/${board.id}`)).json())
      .snapshot;
});
