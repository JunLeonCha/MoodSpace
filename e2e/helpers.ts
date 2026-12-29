import { APIRequestContext, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
export async function csrf(request: APIRequestContext) {
  await request.get("/api/v1/auth/csrf");
  const state = await request.storageState();
  return decodeURIComponent(
    state.cookies.find((c) => c.name === "XSRF-TOKEN")?.value || "",
  );
}
export async function mutation(
  request: APIRequestContext,
  path: string,
  method: string,
  data?: unknown,
) {
  const token = await csrf(request);
  return request.fetch("/api/v1" + path, {
    method,
    headers: { "X-XSRF-TOKEN": token },
    data,
  });
}
export async function account(request: APIRequestContext) {
  const email = `e2e-${randomUUID()}@example.test`,
    password = "Test-password-12345";
  const result = await mutation(request, "/auth/register", "POST", {
    email,
    password,
  });
  expect(result.status()).toBe(201);
  return { email, password };
}
export async function workspace(request: APIRequestContext) {
  await account(request);
  const project = await (
    await mutation(request, "/projects", "POST", { name: "Mon studio de test" })
  ).json();
  const board = await (
    await mutation(request, `/projects/${project.id}/boards`, "POST", {
      title: "Direction naturelle",
    })
  ).json();
  return { project, board };
}
