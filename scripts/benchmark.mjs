import { request as playwrightRequest } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { writeFileSync, mkdirSync } from "node:fs";
import { baseURL, call } from "./demo.mjs";
const request = await playwrightRequest.newContext({ baseURL });
try {
  await call(request, "/auth/register", "POST", {
    email: `benchmark-${randomUUID()}@example.test`,
    password: "Benchmark-password-12345",
  });
  const project = await call(request, "/projects", "POST", {
    name: "Mesure de performance",
  });
  const board = await call(request, `/projects/${project.id}/boards`, "POST", {
    title: "200 objets",
  });
  const lease = await call(request, `/boards/${board.id}/lease`, "POST");
  const snapshot = {
    schemaVersion: 1,
    presentation: { width: 1600, height: 1000, background: "#F8F5EF" },
    objects: Array.from({ length: 200 }, (_, i) => ({
      id: randomUUID(),
      type: "rect",
      x: (i % 20) * 75,
      y: Math.floor(i / 20) * 85,
      width: 65,
      height: 70,
      rotation: 0,
      opacity: 1,
      locked: false,
      z: i,
      color: "#819477",
    })),
  };
  const save = [],
    read = [];
  let revision = board.revision;
  for (let i = 0; i < 10; i++) {
    const start = performance.now();
    const result = await call(request, `/boards/${board.id}/snapshot`, "PUT", {
      snapshot,
      expectedRevision: revision,
      leaseId: lease.leaseId,
    });
    save.push(performance.now() - start);
    revision = result.revision;
  }
  for (let i = 0; i < 20; i++) {
    const start = performance.now();
    await request.get("/api/v1/boards/" + board.id);
    read.push(performance.now() - start);
  }
  const p95 = (values) =>
    Math.round(
      [...values].sort((a, b) => a - b)[Math.ceil(values.length * 0.95) - 1],
    );
  const result = {
    date: "2026-10-29",
    scope:
      "Local Docker Desktop, HTTP same-origin, 200 rectangles, sans médias",
    samples: { save: 10, read: 20 },
    saveP95ms: p95(save),
    readP95ms: p95(read),
    note: "Mesure indicative sur cette machine, pas une garantie de production.",
  };
  mkdirSync("docs", { recursive: true });
  writeFileSync("docs/benchmark.json", JSON.stringify(result, null, 2) + "\n");
  console.log(result);
  await call(request, "/projects/" + project.id, "DELETE");
} finally {
  await request.dispose();
}
