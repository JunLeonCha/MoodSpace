import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { workspace } from "./helpers";
test("login et inscription naviguent sans rechargement", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("link", { name: "Créer mon espace" }).click();
  await expect(
    page.getByRole("heading", { name: "Faites place à vos idées." }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Se connecter", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Ravi de vous retrouver." }),
  ).toBeVisible();
});
test("accessibilité des écrans principaux", async ({ page }) => {
  const reports = [];
  await page.goto("/login");
  reports.push({
    page: "login",
    violations: (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze()
    ).violations,
  });
  const { board } = await workspace(page.request);
  await page.goto("/app/projects");
  await page.getByRole("heading", { name: "Place à vos idées." }).waitFor();
  reports.push({
    page: "projects",
    violations: (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze()
    ).violations,
  });
  await page.goto("/app/boards/" + board.id);
  await expect(
    page.getByRole("button", { name: "Ajouter un texte" }),
  ).toBeEnabled();
  reports.push({
    page: "editor",
    violations: (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze()
    ).violations,
  });
  expect(
    reports
      .map((report) => ({
        page: report.page,
        violations: report.violations.map((v) => ({
          id: v.id,
          impact: v.impact,
          nodes: v.nodes.map((n) => ({
            target: n.target,
            summary: n.failureSummary,
          })),
        })),
      }))
      .filter((report) => report.violations.length),
  ).toEqual([]);
});
test("dialogue utilisable au clavier avec retour du focus", async ({
  page,
}) => {
  await workspace(page.request);
  await page.goto("/app/projects");
  const create = page.getByRole("button", {
    name: "Nouveau projet",
    exact: true,
  });
  await create.click();
  await expect(page.getByLabel("Nom du projet")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(create).toBeFocused();
});
