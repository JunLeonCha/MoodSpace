import { Socket, Presence, Channel } from "phoenix";
import { Api } from "./api";
import { BoardEvents } from "../application/backend";
export class BoardRealtime {
  private socket?: Socket;
  private channel?: Channel;
  private destroyed = false;
  private token = "";
  private refresh?: ReturnType<typeof setInterval>;
  private stopLocal?: () => void;
  constructor(private api: Api) {}
  async connect(id: string, callbacks: BoardEvents) {
    if (this.api.isLocal) {
      this.stopLocal = this.api.backend.watchBoard?.(id, callbacks);
      return;
    }
    const { token } = await this.api.request<{ token: string }>("/auth/socket");
    if (this.destroyed) return;
    this.token = token;
    this.socket = new Socket("/socket", {
      params: () => ({ token: this.token }),
    });
    this.refresh = setInterval(() => {
      void this.api
        .request<{ token: string }>("/auth/socket")
        .then((result) => (this.token = result.token))
        .catch(() => {});
    }, 45000);
    this.socket.onError(() => callbacks.status(false));
    this.socket.onClose(() => callbacks.status(false));
    this.socket.connect();
    this.channel = this.socket.channel("board:" + id);
    const presence = new Presence(this.channel);
    presence.onSync(() => callbacks.presence(presence.list().length));
    this.channel.on("board:saved", (p: { revision: number }) =>
      callbacks.saved(p.revision),
    );
    this.channel.on("public:count", (p: { count: number }) =>
      callbacks.publicCount(p.count),
    );
    this.channel.on("member:revoked", (p: { userId: string }) => {
      if (p.userId === this.api.user()?.id) callbacks.revoked();
    });
    this.channel.on("member:changed", () => callbacks.changed());
    this.channel.on("lease:changed", () => callbacks.changed());
    this.channel.on("board:deleted", callbacks.revoked);
    this.channel
      .join()
      .receive("ok", () => {
        callbacks.status(true);
        callbacks.changed();
      })
      .receive("error", () => callbacks.status(false));
  }
  dispose() {
    this.destroyed = true;
    this.stopLocal?.();
    clearInterval(this.refresh);
    this.channel?.leave();
    this.socket?.disconnect();
  }
}
