import {
  AfterViewInit,
  Component,
  ElementRef,
  OnDestroy,
  computed,
  inject,
  signal,
  viewChild,
  HostListener,
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { Api, ApiError } from "../../core/api";
import { BoardRealtime } from "../../core/realtime";
import {
  Board,
  Asset,
  BoardObject,
  ObjectType,
  createObject,
  fonts,
  validateSnapshot,
} from "../../domain/board";
import { Autosave, SaveState } from "../../application/autosave";
import { History } from "../../application/history";
import { Icon } from "../../shared/icon";
import { DialogFocus } from "../../shared/dialog-focus";
import { CanvasAdapter } from "./canvas-adapter";
import { describeSmartGuides } from "./smart-guide-overlay";
@Component({
  standalone: true,
  imports: [FormsModule, RouterLink, Icon, DialogFocus],
  templateUrl: "./editor.page.html",
  styleUrl: "./editor.page.css",
})
export class EditorPage implements AfterViewInit, OnDestroy {
  api = inject(Api);
  route = inject(ActivatedRoute);
  router = inject(Router);
  canvasElement = viewChild.required<ElementRef<HTMLCanvasElement>>("canvas");
  surface = viewChild.required<ElementRef<HTMLElement>>("surface");
  id = this.route.snapshot.paramMap.get("boardId")!;
  board = signal<Board | null>(null);
  objects = signal<BoardObject[]>([]);
  libraryAssets = signal<Asset[]>([]);
  selectedIds = signal<string[]>([]);
  selected = computed(() =>
    this.objects().find((o) => o.id === this.selectedIds()[0]),
  );
  editable = computed(
    () => !!this.leaseId() && this.board()?.role !== "viewer",
  );
  leaseId = signal("");
  state = signal<SaveState>("saved");
  loading = signal(true);
  compositionReady = signal(false);
  error = signal("");
  notice = signal("");
  zoom = signal(0.5);
  guideStatus = signal("");
  connected = signal(false);
  participants = signal(1);
  publicVisitors = signal(0);
  panel = signal("layers");
  hand = signal(false);
  shareOpen = signal(false);
  shareUrl = signal("");
  shareBusy = signal(false);
  copied = signal(false);
  exporting = signal(false);
  uploading = signal(false);
  shortcuts = signal(false);
  fonts = fonts;
  palette = [
    "#314D3F",
    "#819477",
    "#C6AD8F",
    "#DBBFA8",
    "#E8E0D1",
    "#A9694C",
    "#F8F5EF",
    "#252D28",
  ];
  history = new History();
  private adapter?: CanvasAdapter;
  private autosave?: Autosave;
  private realtime = new BoardRealtime(this.api);
  private observer?: ResizeObserver;
  private renewTimer?: ReturnType<typeof setInterval>;
  private clipboard: BoardObject[] = [];
  private destroyed = false;
  saveLabels: Record<SaveState, string> = {
    saved: "Sauvegardé",
    dirty: "Non sauvegardé",
    saving: "Sauvegarde…",
    offline: "Non synchronisé",
    conflict: "Conflit de version",
  };
  async ngAfterViewInit() {
    this.adapter = new CanvasAdapter(this.canvasElement().nativeElement, (id) =>
      this.api.assetUrl(id),
    );
    this.adapter.onSelect = (ids) => this.selectedIds.set(ids);
    this.adapter.onZoom = (z) => this.zoom.set(z);
    this.adapter.onGuides = (guides) =>
      this.guideStatus.set(describeSmartGuides(guides));
    this.adapter.onChange = (s) => {
      try {
        validateSnapshot(s);
        this.objects.set(s.objects);
        this.history.push(s);
        this.autosave?.edit(s);
      } catch (e) {
        this.error.set((e as Error).message);
      }
    };
    this.observer = new ResizeObserver((entries) => {
      if (!this.destroyed) {
        this.adapter!.resize(
          entries[0].contentRect.width,
          entries[0].contentRect.height,
        );
        if (this.loading()) this.adapter!.fit();
      }
    });
    this.observer.observe(this.surface().nativeElement);
    try {
      await this.load();
      if (this.board()?.role !== "viewer") await this.acquire();
      await this.realtime.connect(this.id, {
        saved: (r) => void this.remoteSaved(r),
        presence: (n) => this.participants.set(n),
        publicCount: (n) => this.publicVisitors.set(n),
        status: (online) => {
          this.connected.set(online);
          if (!online)
            this.notice.set(
              "Connexion temps réel interrompue. Le bail reste contrôlé par le serveur.",
            );
        },
        revoked: () => {
          this.notice.set("Votre accès à ce board a été retiré.");
          this.leaseId.set("");
          this.adapter?.setReadOnly(true);
          void this.router.navigateByUrl("/app/shared");
        },
        changed: () => void this.refreshRights(),
      });
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.loading.set(false);
      this.adapter.fit();
    }
    this.renewTimer = setInterval(() => void this.renew(), 15000);
  }
  private setupAutosave(revision: number) {
    this.autosave?.dispose();
    this.autosave = new Autosave(
      {
        save: async (s, r) => {
          if (!this.leaseId())
            throw new ApiError(423, "LEASE_EXPIRED", "Bail expiré.");
          return this.api.save(this.id, s, r, this.leaseId());
        },
      },
      revision,
      (s) => this.state.set(s),
    );
    this.state.set("saved");
  }
  private async load() {
    this.compositionReady.set(false);
    const board = await this.api.board(this.id);
    if (this.destroyed) return;
    this.board.set(board);
    await this.adapter!.load(board.snapshot);
    this.compositionReady.set(true);
    this.objects.set(board.snapshot.objects);
    this.selectedIds.set([]);
    this.history.reset(board.snapshot);
    this.setupAutosave(board.revision);
    this.libraryAssets.set(
      await this.api.request<Asset[]>(
        `/projects/${board.projectId}/assets?boardId=${this.id}`,
      ),
    );
  }
  async acquire() {
    try {
      const latest = await this.api.board(this.id);
      if (
        this.autosave?.unsaved &&
        latest.revision !== this.autosave.revision
      ) {
        this.autosave.conflict();
        return;
      }
      if (!this.autosave?.unsaved) await this.load();
      const lease = await this.api.request<{ leaseId: string }>(
        `/boards/${this.id}/lease`,
        "POST",
      );
      if (this.destroyed) return;
      this.leaseId.set(lease.leaseId);
      this.adapter!.setReadOnly(false);
      this.history.reset(this.adapter!.snapshot());
      this.notice.set("");
    } catch (e) {
      this.leaseId.set("");
      this.adapter?.setReadOnly(true);
      this.notice.set((e as Error).message);
    }
  }
  async release() {
    await this.autosave?.flush();
    if (this.autosave?.unsaved) {
      this.notice.set(
        "Sauvegardez ou copiez votre JSON avant de libérer l’édition.",
      );
      return;
    }
    try {
      await this.api.request(`/boards/${this.id}/lease`, "DELETE", {
        leaseId: this.leaseId(),
      });
      this.leaseId.set("");
      this.adapter?.setReadOnly(true);
      this.notice.set(
        "Vous consultez le board. Un autre éditeur peut prendre la main.",
      );
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }
  private async renew() {
    if (!this.leaseId()) return;
    try {
      await this.api.request(`/boards/${this.id}/lease/renew`, "POST", {
        leaseId: this.leaseId(),
      });
    } catch (e) {
      this.leaseId.set("");
      this.adapter?.setReadOnly(true);
      this.notice.set(
        "Bail perdu. Vos modifications restent en mémoire. Reprenez l’édition pour vérifier la version serveur.",
      );
    }
  }
  private async remoteSaved(revision: number) {
    if (
      this.destroyed ||
      !this.autosave ||
      revision <= this.autosave.revision ||
      this.state() === "saving"
    )
      return;
    if (this.autosave.unsaved) {
      this.autosave.conflict();
      return;
    }
    if (!this.editable()) {
      try {
        await this.load();
      } catch (e) {
        this.error.set((e as Error).message);
      }
    }
  }
  private async refreshRights() {
    if (this.destroyed) return;
    try {
      const b = await this.api.board(this.id);
      if (
        this.autosave &&
        b.revision !== this.autosave.revision &&
        this.state() !== "saving"
      ) {
        if (this.autosave.unsaved) this.autosave.conflict();
        else await this.load();
      }
      if (this.board())
        this.board.set({
          ...this.board()!,
          role: b.role,
          canExport: b.canExport,
        });
      if (b.role === "viewer") {
        this.leaseId.set("");
        this.adapter?.setReadOnly(true);
      }
    } catch {
      this.leaseId.set("");
      this.adapter?.setReadOnly(true);
    }
  }
  hasUnsaved() {
    return !!this.autosave?.unsaved;
  }
  async reload() {
    if (
      this.hasUnsaved() &&
      !confirm("Recharger effacera vos modifications locales. Continuer ?")
    )
      return;
    try {
      await this.load();
      if (this.editable()) this.adapter?.setReadOnly(false);
      this.error.set("");
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }
  async add(type: ObjectType) {
    if (!this.editable()) return;
    if (this.objects().length >= 200) {
      this.error.set("200 objets maximum.");
      return;
    }
    await this.adapter?.add(createObject(type, this.objects().length));
  }
  async addColor(color: string) {
    if (!this.editable()) return;
    if (this.objects().length >= 200) {
      this.error.set("200 objets maximum.");
      return;
    }
    const object = createObject("swatch", this.objects().length);
    object.color = color;
    await this.adapter?.add(object);
  }
  select(id: string) {
    this.adapter?.select(id);
    this.selectedIds.set([id]);
  }
  objectName(o: BoardObject) {
    return (
      o.text ||
      {
        image: "Image",
        rect: "Rectangle",
        ellipse: "Ellipse",
        swatch: "Couleur",
        text: "Texte",
      }[o.type]
    );
  }
  async patch(field: keyof BoardObject, value: unknown) {
    if (!this.editable() || !this.selected()) return;
    await this.adapter?.patch(this.selected()!.id, { [field]: value });
  }
  number(event: Event) {
    return Number((event.target as HTMLInputElement).value);
  }
  async keepRatio() {
    const o = this.selected();
    if (!o?.assetId) return;
    const image = new Image();
    image.onload = () =>
      void this.patch(
        "height",
        Math.max(8, (o.width * image.naturalHeight) / image.naturalWidth),
      );
    image.onerror = () => this.error.set("Image indisponible.");
    image.src = this.api.assetUrl(o.assetId);
  }
  value(event: Event) {
    return (event.target as HTMLInputElement).value;
  }
  deleteSelected() {
    this.adapter?.remove(this.selectedIds());
  }
  async duplicate() {
    if (!this.editable()) return;
    const items = this.objects().filter((o) =>
      this.selectedIds().includes(o.id),
    );
    await this.pasteObjects(items);
  }
  private async pasteObjects(items: BoardObject[]) {
    if (!this.editable()) return;
    if (this.objects().length + items.length > 200) {
      this.error.set("200 objets maximum.");
      return;
    }
    for (const item of items) {
      await this.adapter?.add({
        ...structuredClone(item),
        id: crypto.randomUUID(),
        x: item.x + 30,
        y: item.y + 30,
        z: this.objects().length,
      });
    }
  }
  order(direction: "up" | "down" | "front" | "back") {
    if (this.selected()) this.adapter?.order(this.selected()!.id, direction);
  }
  async undo() {
    if (!this.editable()) return;
    const s = this.history.undo();
    if (s) {
      await this.adapter?.load(s);
      this.objects.set(s.objects);
      this.selectedIds.set([]);
      this.autosave?.edit(s);
    }
  }
  async redo() {
    if (!this.editable()) return;
    const s = this.history.redo();
    if (s) {
      await this.adapter?.load(s);
      this.objects.set(s.objects);
      this.selectedIds.set([]);
      this.autosave?.edit(s);
    }
  }
  setHand(value: boolean) {
    this.hand.set(value);
    this.adapter?.setHand(value);
  }
  fit() {
    this.adapter?.fit();
  }
  changeZoom(delta: number) {
    this.adapter?.zoom(this.zoom() + delta);
  }
  background(event: Event) {
    this.adapter?.backgroundColorChange(this.value(event));
  }
  retry() {
    void this.autosave?.flush();
  }
  async upload(event: Event) {
    const input = event.target as HTMLInputElement;
    for (const file of Array.from(input.files ?? []))
      await this.uploadFile(file);
    input.value = "";
  }
  async drop(event: DragEvent) {
    event.preventDefault();
    if (!this.editable()) return;
    for (const file of Array.from(event.dataTransfer?.files ?? []))
      await this.uploadFile(file);
  }
  private async uploadFile(file: File) {
    if (!this.editable() || !this.board()) return;
    if (
      file.size > 10485760 ||
      !["image/png", "image/jpeg", "image/webp"].includes(file.type)
    ) {
      this.error.set("PNG, JPEG ou WebP uniquement, 10 Mio maximum.");
      return;
    }
    if (
      this.objects().filter((o) => o.type === "image").length >= 100 ||
      this.objects().length >= 200
    ) {
      this.error.set("Limite de la composition atteinte.");
      return;
    }
    this.uploading.set(true);
    try {
      const asset = await this.api.upload(
        this.board()!.projectId,
        this.id,
        file,
      );
      this.libraryAssets.update((assets) => [asset, ...assets]);
      await this.addAsset(asset);
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.uploading.set(false);
    }
  }
  async addAsset(asset: Asset) {
    if (!this.editable()) return;
    if (
      this.objects().length >= 200 ||
      this.objects().filter((o) => o.type === "image").length >= 100
    ) {
      this.error.set("Limite de la composition atteinte.");
      return;
    }
    try {
      const o = createObject("image", this.objects().length);
      delete o.color;
      o.assetId = asset.id;
      o.width = 480;
      o.height = Math.max(8, (480 * asset.height) / asset.width);
      await this.adapter!.add(o);
    } catch (e) {
      this.error.set("Cette image est indisponible.");
    }
  }
  async deleteAsset(asset: Asset) {
    if (
      this.board()?.role !== "owner" ||
      !confirm("Supprimer définitivement cette image de la bibliothèque ?")
    )
      return;
    try {
      await this.api.request(`/assets/${asset.id}`, "DELETE");
      this.libraryAssets.update((assets) =>
        assets.filter((a) => a.id !== asset.id),
      );
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }
  async exportPng() {
    if (!this.compositionReady()) {
      this.error.set("Rechargez la composition : une image est indisponible.");
      return;
    }
    if (!this.board()?.canExport || !this.adapter) return;
    if (
      this.hasUnsaved() &&
      !confirm("Le PNG inclura vos modifications non sauvegardées. Continuer ?")
    )
      return;
    this.exporting.set(true);
    try {
      const url = await this.adapter.png();
      this.download(
        url,
        this.board()!
          .title.toLowerCase()
          .replace(/[^\p{L}\p{N}]+/gu, "-") + ".png",
      );
    } catch {
      this.error.set(
        "Export impossible : une image est manquante. Rechargez le board.",
      );
    } finally {
      this.exporting.set(false);
    }
  }
  downloadJson() {
    if (!this.adapter) return;
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(this.adapter.snapshot(), null, 2)], {
        type: "application/json",
      }),
    );
    this.download(url, "moodspace-copie-locale.json");
    URL.revokeObjectURL(url);
  }
  private download(url: string, name: string) {
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
  }
  async createShare() {
    this.shareBusy.set(true);
    try {
      const share = await this.api.request<{ url: string }>(
        `/boards/${this.id}/share`,
        "POST",
      );
      this.shareUrl.set(location.origin + share.url);
      this.board.update((b) => (b ? { ...b, shareEnabled: true } : b));
      this.copied.set(false);
    } catch (e) {
      this.error.set((e as Error).message);
    } finally {
      this.shareBusy.set(false);
    }
  }
  async revokeShare() {
    try {
      await this.api.request(`/boards/${this.id}/share`, "DELETE");
      this.shareUrl.set("");
      this.board.update((b) => (b ? { ...b, shareEnabled: false } : b));
    } catch (e) {
      this.error.set((e as Error).message);
    }
  }
  async copyLink() {
    try {
      await navigator.clipboard.writeText(this.shareUrl());
      this.copied.set(true);
    } catch {
      this.notice.set("Sélectionnez le lien pour le copier manuellement.");
    }
  }
  @HostListener("window:beforeunload", ["$event"]) beforeUnload(
    event: BeforeUnloadEvent,
  ) {
    if (this.hasUnsaved()) {
      event.preventDefault();
      event.returnValue = "";
    }
  }
  @HostListener("window:keydown", ["$event"]) key(event: KeyboardEvent) {
    const target = event.target as HTMLElement;
    if (
      target.closest("input,textarea,select,[contenteditable=true]") ||
      (this.adapter?.canvas.getActiveObject()?.isType("textbox") &&
        (this.adapter.canvas.getActiveObject() as { isEditing?: boolean })
          .isEditing)
    )
      return;
    const meta = event.ctrlKey || event.metaKey;
    if (event.code === "Space") {
      event.preventDefault();
      this.adapter?.setSpace(true);
    }
    if (!this.editable()) return;
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      this.deleteSelected();
    }
    if (meta && event.key.toLowerCase() === "z") {
      event.preventDefault();
      void (event.shiftKey ? this.redo() : this.undo());
    }
    if (meta && event.key.toLowerCase() === "d") {
      event.preventDefault();
      void this.duplicate();
    }
    if (meta && event.key.toLowerCase() === "c") {
      this.clipboard = structuredClone(
        this.objects().filter((o) => this.selectedIds().includes(o.id)),
      );
    }
    if (meta && event.key.toLowerCase() === "v") {
      event.preventDefault();
      void this.pasteObjects(this.clipboard);
    }
    if (event.key === "Escape") {
      this.shareOpen.set(false);
      this.shortcuts.set(false);
    }
  }
  @HostListener("window:keyup", ["$event"]) keyup(event: KeyboardEvent) {
    if (event.code === "Space") this.adapter?.setSpace(false);
  }
  ngOnDestroy() {
    this.destroyed = true;
    this.observer?.disconnect();
    clearInterval(this.renewTimer);
    this.autosave?.dispose();
    this.realtime.dispose();
    if (this.leaseId())
      void this.api
        .request(`/boards/${this.id}/lease`, "DELETE", {
          leaseId: this.leaseId(),
        })
        .catch(() => {});
    this.adapter?.dispose();
  }
}
