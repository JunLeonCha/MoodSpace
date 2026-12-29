import { request as playwrightRequest } from "@playwright/test";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { randomBytes, randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
export const baseURL = process.env.BASE_URL || "http://localhost:8088";
async function token(request) {
  await request.get("/api/v1/auth/csrf");
  const state = await request.storageState();
  return decodeURIComponent(
    state.cookies.find((c) => c.name === "XSRF-TOKEN")?.value || "",
  );
}
export async function call(request, path, method = "GET", data) {
  const response = await request.fetch("/api/v1" + path, {
    method,
    headers: { "X-XSRF-TOKEN": await token(request) },
    data,
  });
  if (!response.ok())
    throw new Error(
      `${method} ${path}: ${response.status()} ${await response.text()}`,
    );
  return response.status() === 204 ? null : response.json();
}
export async function createDemo(request) {
  let email = "studio@example.test",
    password =
      process.env.MOODSPACE_DEMO_PASSWORD ||
      `Studio-${randomBytes(16).toString("hex")}-26`;
  if (existsSync(".env.demo")) {
    const saved = Object.fromEntries(
      readFileSync(".env.demo", "utf8")
        .trim()
        .split("\n")
        .map((line) => line.split("=")),
    );
    email = saved.EMAIL;
    password = saved.PASSWORD;
  }
  const xsrf = await token(request);
  let response = await request.post("/api/v1/auth/login", {
    headers: { "X-XSRF-TOKEN": xsrf },
    data: { email, password },
  });
  if (!response.ok()) {
    await call(request, "/auth/register", "POST", { email, password });
    writeFileSync(".env.demo", `EMAIL=${email}\nPASSWORD=${password}\n`, {
      mode: 0o600,
    });
  }
  const projects = await call(request, "/projects");
  let project = projects.find((p) => p.name === "Maison Sauvage");
  let board;
  if (project) {
    const boards = await call(request, `/projects/${project.id}/boards`);
    if (boards[0]?.snapshot.objects.length)
      return { email, password, project, board: boards[0] };
    board = boards[0];
  }
  project =
    project ||
    (await call(request, "/projects", "POST", {
      name: "Maison Sauvage",
    }));
  board =
    board ||
    (await call(request, `/projects/${project.id}/boards`, "POST", {
      title: "L’essentiel, naturellement",
    }));
  const assets = [];
  for (const file of ["botanique.jpg", "atelier.jpg", "matieres.jpg"]) {
    const response = await request.post(
      `/api/v1/projects/${project.id}/assets`,
      {
        headers: { "X-XSRF-TOKEN": await token(request) },
        multipart: {
          boardId: board.id,
          file: {
            name: file,
            mimeType: "image/jpeg",
            buffer: readFileSync(`docs/demo-assets/${file}`),
          },
        },
      },
    );
    if (!response.ok())
      throw new Error("Import de la démo : " + (await response.text()));
    assets.push(await response.json());
  }
  const objects = [];
  const add = (type, props) =>
    objects.push({
      id: randomUUID(),
      type,
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      rotation: 0,
      opacity: 1,
      locked: false,
      z: objects.length,
      ...props,
    });
  const text = (
    content,
    x,
    y,
    width,
    size,
    color = "#314D3F",
    font = "Georgia",
  ) =>
    add("text", {
      x,
      y,
      width,
      height: size * 1.2,
      text: content,
      fontSize: size,
      fontFamily: font,
      fontWeight: 400,
      color,
    });
  text(
    "MAISON SAUVAGE  /  DIRECTION ARTISTIQUE — 01",
    75,
    47,
    1100,
    17,
    "#8C957E",
    "Arial",
  );
  text("L’essentiel, naturellement.", 70, 98, 1400, 80);
  text(
    "MATIÈRES BRUTES. LUMIÈRE DOUCE. ESPRIT LIBRE.",
    75,
    208,
    1000,
    17,
    "#8C957E",
    "Arial",
  );
  add("image", {
    assetId: assets[0].id,
    x: 75,
    y: 280,
    width: 430,
    height: 610,
  });
  add("image", {
    assetId: assets[1].id,
    x: 535,
    y: 280,
    width: 505,
    height: 315,
  });
  add("image", {
    assetId: assets[2].id,
    x: 535,
    y: 625,
    width: 505,
    height: 265,
  });
  add("rect", { x: 1080, y: 280, width: 440, height: 260, color: "#E7E8D8" });
  text("Moins de bruit.\nPlus de sens.", 1110, 330, 375, 56, "#506746");
  ["#314D3F", "#819477", "#C6AD8F", "#E8E0D1"].forEach((color, index) =>
    add("swatch", {
      x: 1080 + index * 110,
      y: 585,
      width: 90,
      height: 90,
      color,
    }),
  );
  text(
    "FORÊT       SAUGE        SABLE        LIN",
    1083,
    700,
    450,
    13,
    "#89917E",
    "Arial",
  );
  text(
    "Revenir aux choses simples.\nCréer avec intention.",
    1080,
    780,
    450,
    31,
    "#6C7A5C",
  );
  text(
    "COLLECTION D’INSPIRATIONS  ·  AUTOMNE 2026",
    75,
    945,
    900,
    15,
    "#9BA18C",
    "Arial",
  );
  const lease = await call(request, `/boards/${board.id}/lease`, "POST");
  const snapshot = {
    schemaVersion: 1,
    presentation: { width: 1600, height: 1000, background: "#F8F5EF" },
    objects,
  };
  await call(request, `/boards/${board.id}/snapshot`, "PUT", {
    snapshot,
    expectedRevision: board.revision,
    leaseId: lease.leaseId,
  });
  await call(request, `/boards/${board.id}/lease`, "DELETE", {
    leaseId: lease.leaseId,
  });
  for (const name of ["Café du matin", "Lignes & matières"]) {
    const p = await call(request, "/projects", "POST", { name });
    await call(request, `/projects/${p.id}/boards`, "POST", {
      title: "Premières inspirations",
    });
  }
  return {
    email,
    password,
    project,
    board: await call(request, "/boards/" + board.id),
  };
}
if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  const request = await playwrightRequest.newContext({ baseURL });
  try {
    const result = await createDemo(request);
    console.log(
      `Démo créée : ${baseURL}/app/boards/${result.board.id}\nCompte : ${result.email}\nMot de passe local : voir .env.demo (non versionné).`,
    );
  } finally {
    await request.dispose();
  }
}
