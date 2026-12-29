import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  inject,
  signal,
  viewChild,
} from "@angular/core";
import { ActivatedRoute, RouterLink } from "@angular/router";
import { Api } from "../../core/api";
import { Snapshot } from "../../domain/board";
import { CanvasAdapter } from "../editor/canvas-adapter";
import { Icon } from "../../shared/icon";
import { Socket, Channel } from "phoenix";
@Component({
  standalone: true,
  imports: [RouterLink, Icon],
  templateUrl: "./public.page.html",
  styleUrl: "./public.page.css",
})
export class PublicPage implements AfterViewInit, OnDestroy {
  api = inject(Api);
  route = inject(ActivatedRoute);
  canvas = viewChild.required<ElementRef<HTMLCanvasElement>>("canvas");
  surface = viewChild.required<ElementRef<HTMLElement>>("surface");
  title = signal("Votre inspiration se prépare…");
  error = signal("");
  zoom = signal(0.5);
  private token = this.route.snapshot.paramMap.get("token")!;
  private adapter?: CanvasAdapter;
  private observer?: ResizeObserver;
  private interval?: ReturnType<typeof setInterval>;
  private revision = 0;
  private destroyed = false;
  private socket?: Socket;
  private channel?: Channel;
  private stopLocal?: () => void;
  async ngAfterViewInit() {
    this.adapter = new CanvasAdapter(this.canvas().nativeElement, (id) =>
      this.api.assetUrl(id, this.token),
    );
    this.adapter.onZoom = (z) => this.zoom.set(z);
    this.adapter.setReadOnly(true);
    this.observer = new ResizeObserver((e) => {
      this.adapter?.resize(e[0].contentRect.width, e[0].contentRect.height);
      this.adapter?.fit();
    });
    this.observer.observe(this.surface().nativeElement);
    await this.load();
    this.interval = setInterval(() => void this.load(), 10000);
  }
  async load() {
    try {
      const board = await this.api.request<{
        id: string;
        title: string;
        snapshot: Snapshot;
        revision: number;
      }>(`/public/boards/${encodeURIComponent(this.token)}`);
      if (this.destroyed) return;
      this.title.set(board.title);
      if (this.api.isLocal && !this.stopLocal) {
        this.stopLocal = this.api.backend.watchBoard?.(
          board.id,
          {
            saved: () => void this.load(),
            changed: () => {},
            presence: () => {},
            publicCount: () => {},
            status: () => {},
            revoked: () => this.error.set("Ce board n’est plus disponible."),
          },
          this.token,
        );
      }
      if (!this.api.isLocal && !this.socket) {
        this.socket = new Socket("/socket", {
          params: { shareToken: this.token },
        });
        this.socket.connect();
        this.channel = this.socket.channel("public:" + board.id);
        this.channel.on("board:saved", () => void this.load());
        this.channel.on("share:revoked", () => {
          this.error.set("Ce board n’est plus disponible.");
          this.socket?.disconnect();
        });
        this.channel.join();
      }
      if (board.revision !== this.revision) {
        await this.adapter?.load(board.snapshot);
        this.revision = board.revision;
        this.adapter?.fit();
      }
    } catch (e) {
      this.error.set((e as Error).message);
      if (this.adapter)
        await this.adapter.load({
          schemaVersion: 1,
          presentation: { width: 1600, height: 1000, background: "#F8F5EF" },
          objects: [],
        });
    }
  }
  zoomBy(delta: number) {
    this.adapter?.zoom(this.zoom() + delta);
  }
  fit() {
    this.adapter?.fit();
  }
  ngOnDestroy() {
    this.destroyed = true;
    this.stopLocal?.();
    this.channel?.leave();
    this.socket?.disconnect();
    clearInterval(this.interval);
    this.observer?.disconnect();
    this.adapter?.dispose();
  }
}
