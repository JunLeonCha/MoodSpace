import { InjectionToken } from "@angular/core";
import { Backend, ApiError } from "../application/backend";
import { HttpBackend } from "./http-backend";
import { LocalBackend } from "./local/local-backend";
import { LOCAL_SESSION_KEY, LOCAL_STORAGE_KEY } from "./local/local-state";
import { seedLocalState } from "./local/local-seed";
import { prepareLocalImage } from "./local/local-images";
import { environment } from "../../environments/environment";

export const BACKEND = new InjectionToken<Backend>("MoodSpace.Backend", {
  providedIn: "root",
  factory: () => {
    if (environment.backend === "http") return new HttpBackend();
    // Accès différés pour rendre les restrictions de stockage comme une erreur produit.
    let sessionId: string;
    try {
      sessionId =
        sessionStorage.getItem(LOCAL_SESSION_KEY) || crypto.randomUUID();
      sessionStorage.setItem(LOCAL_SESSION_KEY, sessionId);
    } catch {
      sessionId = crypto.randomUUID();
    }
    return new LocalBackend({
      storage: {
        getItem: (key) => localStorage.getItem(key),
        setItem: (key, value) => localStorage.setItem(key, value),
      },
      sessionId,
      seed: seedLocalState,
      image: prepareLocalImage,
      exclusive: async (action) => {
        if (!navigator.locks)
          return Promise.reject(
            new ApiError(
              503,
              "LOCAL_LOCKS_UNAVAILABLE",
              "La démo requiert un navigateur récent sur localhost ou HTTPS.",
            ),
          );
        return await navigator.locks.request(LOCAL_STORAGE_KEY, action);
      },
      onStorage: (listener) => {
        const onChange = (event: StorageEvent) => {
          if (event.key === LOCAL_STORAGE_KEY || event.key === null) listener();
        };
        window.addEventListener("storage", onChange);
        return () => window.removeEventListener("storage", onChange);
      },
    });
  },
});
