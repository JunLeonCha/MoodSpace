import { Backend, ApiError } from "../application/backend";

export class HttpBackend implements Backend {
  readonly kind = "http";
  async request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
    const xsrf = decodeURIComponent(
      document.cookie
        .split("; ")
        .find((v) => v.startsWith("XSRF-TOKEN="))
        ?.slice(11) ?? "",
    );
    const response = await fetch("/api/v1" + path, {
      method,
      credentials: "same-origin",
      headers: {
        ...(body instanceof FormData
          ? {}
          : { "Content-Type": "application/json" }),
        "X-XSRF-TOKEN": xsrf,
      },
      ...(body === undefined
        ? {}
        : { body: body instanceof FormData ? body : JSON.stringify(body) }),
    });
    if (response.status === 204) return undefined as T;
    const data = await response.json().catch(() => ({}));
    if (!response.ok)
      throw new ApiError(
        response.status,
        data.error?.code ?? "ERROR",
        data.error?.message ?? "Le service est indisponible. Réessayez.",
      );
    return data as T;
  }
  assetUrl(id: string, token?: string) {
    return token
      ? `/api/v1/public/boards/${encodeURIComponent(token)}/assets/${id}`
      : `/api/v1/assets/${id}/content`;
  }
}
