import {
  Canvas,
  StaticCanvas,
  FabricObject,
  Rect,
  Ellipse,
  Textbox,
  FabricImage,
  Point,
  util,
} from "fabric";
import { BoardObject, ObjectType, Snapshot } from "../../domain/board";
import {
  SmartGuides,
  calculateSmartGuides,
} from "../../application/smart-guides";
import { drawSmartGuides } from "./smart-guide-overlay";
type Item = FabricObject & {
  msId?: string;
  msType?: ObjectType;
  msAssetId?: string;
};
export class CanvasAdapter {
  readonly canvas: Canvas;
  private background: Rect;
  private readOnly = true;
  private loading = false;
  private panning = false;
  private last = { x: 0, y: 0 };
  private hand = false;
  private space = false;
  private destroyed = false;
  private backgroundColor = "#F8F5EF";
  private guides: SmartGuides | null = null;
  private clearOnBlur = () => this.clearGuides();
  private clearOnAlt = (event: KeyboardEvent) => {
    if (event.key === "Alt") this.clearGuides();
  };
  onChange: (snapshot: Snapshot) => void = () => {};
  onSelect: (ids: string[]) => void = () => {};
  onZoom: (zoom: number) => void = () => {};
  onGuides: (guides: SmartGuides | null) => void = () => {};
  constructor(
    element: HTMLCanvasElement,
    private assetUrl: (id: string) => string,
  ) {
    this.canvas = new Canvas(element, {
      preserveObjectStacking: true,
      selection: true,
      backgroundColor: "#EAEAE4",
      stopContextMenu: true,
    });
    this.background = new Rect({
      originX: "left",
      originY: "top",
      left: 0,
      top: 0,
      width: 1600,
      height: 1000,
      fill: this.backgroundColor,
      selectable: false,
      evented: false,
      strokeWidth: 0,
    });
    this.canvas.add(this.background);
    this.canvas.on("object:moving", ({ target, e }) => {
      if (
        this.readOnly ||
        this.loading ||
        this.panning ||
        this.hand ||
        this.space ||
        e.altKey
      ) {
        this.clearGuides();
        return;
      }
      target.setCoords();
      const selected = new Set(this.canvas.getActiveObjects());
      const bounds = target.getBoundingRect();
      const guides = calculateSmartGuides(
        { id: (target as Item).msId ?? "$selection", ...bounds },
        this.items()
          .filter(
            (item) =>
              item !== target &&
              !selected.has(item) &&
              item.visible &&
              item.opacity > 0,
          )
          .map((item) => ({ id: item.msId!, ...item.getBoundingRect() })),
        {
          zoom: this.canvas.getZoom(),
          frame: { left: 0, top: 0, width: 1600, height: 1000 },
        },
      );
      target.set({
        left: target.left + guides.dx,
        top: target.top + guides.dy,
      });
      target.setCoords();
      this.guides = guides;
      this.onGuides(guides);
      this.canvas.requestRenderAll();
    });
    this.canvas.on("after:render", ({ ctx }) => {
      if (this.guides)
        drawSmartGuides(
          ctx,
          this.guides,
          this.canvas.getZoom(),
          this.canvas.viewportTransform,
        );
    });
    window.addEventListener("blur", this.clearOnBlur);
    window.addEventListener("pointercancel", this.clearOnBlur);
    window.addEventListener("keydown", this.clearOnAlt);
    this.canvas.on("object:modified", () => this.emit());
    this.canvas.on("text:editing:exited", () => this.emit());
    for (const name of [
      "selection:created",
      "selection:updated",
      "selection:cleared",
    ] as const)
      this.canvas.on(name, () => {
        this.clearGuides();
        this.onSelect(
          this.canvas
            .getActiveObjects()
            .map((o) => (o as Item).msId!)
            .filter(Boolean),
        );
      });
    this.canvas.on("mouse:wheel", (opt) => {
      this.clearGuides();
      opt.e.preventDefault();
      opt.e.stopPropagation();
      const zoom = Math.max(
        0.25,
        Math.min(4, this.canvas.getZoom() * 0.999 ** opt.e.deltaY),
      );
      this.canvas.zoomToPoint(new Point(opt.e.offsetX, opt.e.offsetY), zoom);
      this.onZoom(zoom);
    });
    this.canvas.on("mouse:down", (opt) => {
      if (this.hand || this.space || (opt.e as MouseEvent).button === 1) {
        this.panning = true;
        this.last = {
          x: (opt.e as MouseEvent).clientX,
          y: (opt.e as MouseEvent).clientY,
        };
        this.canvas.selection = false;
        this.canvas.setCursor("grabbing");
      }
    });
    this.canvas.on("mouse:move", (opt) => {
      if (!this.panning) return;
      const e = opt.e as MouseEvent,
        v = this.canvas.viewportTransform;
      v[4] += e.clientX - this.last.x;
      v[5] += e.clientY - this.last.y;
      this.last = { x: e.clientX, y: e.clientY };
      this.canvas.requestRenderAll();
    });
    this.canvas.on("mouse:up", () => {
      this.clearGuides();
      if (this.panning) {
        this.panning = false;
        this.canvas.setViewportTransform(this.canvas.viewportTransform);
        this.canvas.selection = !this.readOnly && !this.hand;
      }
    });
    FabricObject.ownDefaults.cornerColor = "#FFFFFF";
    FabricObject.ownDefaults.cornerStrokeColor = "#34644E";
    FabricObject.ownDefaults.borderColor = "#34644E";
    FabricObject.ownDefaults.cornerStyle = "circle";
    FabricObject.ownDefaults.transparentCorners = false;
    FabricObject.ownDefaults.cornerSize = 9;
  }
  private clearGuides() {
    if (!this.guides) return;
    this.guides = null;
    this.onGuides(null);
    this.canvas.requestRenderAll();
  }
  resize(width: number, height: number) {
    this.clearGuides();
    this.canvas.setDimensions({ width, height });
  }
  fit() {
    this.clearGuides();
    const z = Math.max(
      0.25,
      Math.min(
        1,
        Math.min(
          (this.canvas.width - 90) / 1600,
          (this.canvas.height - 90) / 1000,
        ),
      ),
    );
    this.canvas.setViewportTransform([
      z,
      0,
      0,
      z,
      (this.canvas.width - 1600 * z) / 2,
      (this.canvas.height - 1000 * z) / 2,
    ]);
    this.onZoom(z);
  }
  zoom(value: number) {
    this.clearGuides();
    value = Math.max(0.25, Math.min(4, value));
    this.canvas.zoomToPoint(
      new Point(this.canvas.width / 2, this.canvas.height / 2),
      value,
    );
    this.onZoom(value);
  }
  setHand(value: boolean) {
    this.clearGuides();
    this.hand = value;
    this.canvas.defaultCursor = value ? "grab" : "default";
    this.applyPermissions();
  }
  setSpace(value: boolean) {
    if (value) this.clearGuides();
    this.space = value;
    this.canvas.skipTargetFind = value || this.hand;
  }
  setReadOnly(value: boolean) {
    this.clearGuides();
    this.readOnly = value;
    if (value) this.canvas.discardActiveObject();
    this.applyPermissions();
    this.canvas.requestRenderAll();
  }
  private applyPermissions() {
    this.canvas.selection = !this.readOnly && !this.hand;
    this.canvas.skipTargetFind = this.hand || this.space;
    for (const item of this.items()) {
      item.selectable = !this.readOnly;
      item.evented = !this.readOnly;
      item.hasControls = !this.readOnly;
      item.lockMovementX =
        item.lockMovementY =
        item.lockScalingX =
        item.lockScalingY =
        item.lockRotation =
          !!item.get("msLocked");
    }
  }
  private items() {
    return this.canvas
      .getObjects()
      .filter((o) => o !== this.background) as Item[];
  }
  async load(snapshot: Snapshot) {
    this.clearGuides();
    this.loading = true;
    this.canvas.discardActiveObject();
    for (const o of this.items()) this.canvas.remove(o);
    this.backgroundColor = snapshot.presentation.background;
    this.background.set("fill", this.backgroundColor);
    try {
      for (const object of [...snapshot.objects].sort((a, b) => a.z - b.z)) {
        const item = await this.build(object);
        if (this.destroyed) return;
        this.canvas.add(item);
      }
      this.applyPermissions();
      this.canvas.requestRenderAll();
    } finally {
      this.loading = false;
    }
  }
  private async build(o: BoardObject): Promise<Item> {
    let item: Item;
    const common = {
      left: o.x,
      top: o.y,
      angle: o.rotation,
      opacity: o.opacity,
      originX: "left" as const,
      originY: "top" as const,
      strokeWidth: 0,
    };
    if (o.type === "image") {
      item = await FabricImage.fromURL(this.assetUrl(o.assetId!), {
        crossOrigin: "anonymous",
      });
      item.set({
        ...common,
        scaleX: o.width / item.width,
        scaleY: o.height / item.height,
      });
    } else if (o.type === "text") {
      item = new Textbox(o.text ?? "", {
        ...common,
        width: o.width,
        fontFamily: o.fontFamily,
        fontSize: o.fontSize,
        fontWeight: o.fontWeight ?? 400,
        fill: o.color,
        splitByGrapheme: false,
      });
    } else if (o.type === "ellipse") {
      item = new Ellipse({
        ...common,
        rx: o.width / 2,
        ry: o.height / 2,
        fill: o.color,
      });
    } else {
      item = new Rect({
        ...common,
        width: o.width,
        height: o.height,
        fill: o.color,
        rx: o.type === "swatch" ? o.width / 2 : 0,
        ry: o.type === "swatch" ? o.height / 2 : 0,
      });
    }
    item.msId = o.id;
    item.msType = o.type;
    item.msAssetId = o.assetId;
    item.set("msLocked", o.locked);
    return item;
  }
  snapshot(): Snapshot {
    return {
      schemaVersion: 1,
      presentation: {
        width: 1600,
        height: 1000,
        background: this.backgroundColor,
      },
      objects: this.items().map((o, z) => {
        const matrix = o.calcTransformMatrix(),
          transform = util.qrDecompose(matrix),
          pos = util.transformPoint(
            new Point(-o.width / 2, -o.height / 2),
            matrix,
          );
        const base: BoardObject = {
          id: o.msId!,
          type: o.msType!,
          x: pos.x,
          y: pos.y,
          width: Math.max(8, Math.abs(o.width * transform.scaleX)),
          height: Math.max(8, Math.abs(o.height * transform.scaleY)),
          rotation: transform.angle,
          opacity: o.opacity,
          locked: !!o.get("msLocked"),
          z,
        };
        if (o.msType === "image") base.assetId = o.msAssetId;
        else {
          base.color = String(o.fill);
          if (o instanceof Textbox) {
            base.text = o.text;
            base.fontFamily = o.fontFamily;
            base.fontSize = o.fontSize * Math.abs(transform.scaleY);
            base.fontWeight = Number(o.fontWeight) === 700 ? 700 : 400;
          }
        }
        return base;
      }),
    };
  }
  async add(o: BoardObject) {
    if (this.readOnly) return;
    const item = await this.build(o);
    this.canvas.add(item);
    this.applyPermissions();
    this.canvas.setActiveObject(item);
    this.emit();
  }
  select(id: string) {
    const o = this.items().find((o) => o.msId === id);
    if (o) {
      this.canvas.setActiveObject(o);
      this.canvas.requestRenderAll();
      this.onSelect([id]);
    }
  }
  async patch(id: string, patch: Partial<BoardObject>) {
    if (this.readOnly) return;
    const snapshot = this.snapshot(),
      data = snapshot.objects.find((o) => o.id === id);
    if (!data) return;
    const next = { ...data, ...patch };
    next.width = Math.max(8, Math.min(10000, next.width));
    next.height = Math.max(8, Math.min(10000, next.height));
    const old = this.items().find((o) => o.msId === id)!;
    const idx = this.canvas.getObjects().indexOf(old);
    this.canvas.discardActiveObject();
    this.canvas.remove(old);
    const item = await this.build(next);
    this.canvas.insertAt(idx, item);
    this.applyPermissions();
    this.canvas.setActiveObject(item);
    this.emit();
  }
  remove(ids: string[]) {
    if (this.readOnly) return;
    this.canvas.discardActiveObject();
    this.items()
      .filter((o) => ids.includes(o.msId!))
      .forEach((o) => this.canvas.remove(o));
    this.onSelect([]);
    this.emit();
  }
  order(id: string, direction: "up" | "down" | "front" | "back") {
    if (this.readOnly) return;
    const o = this.items().find((o) => o.msId === id);
    if (!o) return;
    if (direction === "up") this.canvas.bringObjectForward(o);
    if (direction === "down") this.canvas.sendObjectBackwards(o);
    if (direction === "front") this.canvas.bringObjectToFront(o);
    if (direction === "back") this.canvas.moveObjectTo(o, 1);
    if (this.canvas.getObjects()[0] !== this.background)
      this.canvas.moveObjectTo(this.background, 0);
    this.emit();
  }
  backgroundColorChange(color: string) {
    if (this.readOnly) return;
    this.backgroundColor = color;
    this.background.set("fill", color);
    this.emit();
  }
  private emit() {
    if (!this.loading && !this.readOnly) {
      this.canvas.requestRenderAll();
      this.onChange(this.snapshot());
    }
  }
  async png(): Promise<string> {
    const canvas = new StaticCanvas(document.createElement("canvas"), {
      width: 1600,
      height: 1000,
      backgroundColor: this.backgroundColor,
    });
    try {
      for (const o of this.snapshot().objects) canvas.add(await this.build(o));
      canvas.renderAll();
      return canvas.toDataURL({ format: "png", multiplier: 1 });
    } finally {
      void canvas.dispose();
    }
  }
  dispose() {
    this.clearGuides();
    this.destroyed = true;
    window.removeEventListener("blur", this.clearOnBlur);
    window.removeEventListener("pointercancel", this.clearOnBlur);
    window.removeEventListener("keydown", this.clearOnAlt);
    void this.canvas.dispose();
  }
}
