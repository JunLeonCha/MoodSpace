/** Port partagé par l'API serveur et la démonstration autonome. */
export interface Backend {
  readonly kind: "http" | "local";
  request<T>(path: string, method?: string, body?: unknown): Promise<T>;
  assetUrl(id: string, publicToken?: string): string;
  watchBoard?(
    id: string,
    callbacks: BoardEvents,
    publicToken?: string,
  ): () => void;
}

export interface BoardEvents {
  saved: (revision: number) => void;
  presence: (count: number) => void;
  publicCount: (count: number) => void;
  status: (online: boolean) => void;
  revoked: () => void;
  changed: () => void;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
