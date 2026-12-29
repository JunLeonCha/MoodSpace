export type ObjectType = "image" | "text" | "rect" | "ellipse" | "swatch";
export type Role = "owner" | "editor" | "viewer";
export interface BoardObject {
  id: string;
  type: ObjectType;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  opacity: number;
  locked: boolean;
  z: number;
  color?: string;
  text?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
  assetId?: string;
}
export interface Snapshot {
  schemaVersion: 1;
  presentation: { width: 1600; height: 1000; background: string };
  objects: BoardObject[];
}
export interface Project {
  id: string;
  name: string;
  boardCount: number;
  updatedAt: string;
}
export interface Board {
  id: string;
  projectId: string;
  projectName: string;
  title: string;
  snapshot: Snapshot;
  revision: number;
  role: Role;
  canExport: boolean;
  updatedAt: string;
  shareEnabled?: boolean;
}
export interface User {
  id: string;
  email: string;
}
export interface Asset {
  id: string;
  width: number;
  height: number;
  contentUrl: string;
}
export const emptySnapshot = (): Snapshot => ({
  schemaVersion: 1,
  presentation: { width: 1600, height: 1000, background: "#F8F5EF" },
  objects: [],
});
export const fonts = ["Arial", "Georgia", "Verdana", "Courier New"] as const;
export function createObject(type: ObjectType, index = 0): BoardObject {
  return {
    id: crypto.randomUUID(),
    type,
    x: 140 + ((index * 24) % 500),
    y: 140 + ((index * 24) % 300),
    width: type === "text" ? 600 : 240,
    height: type === "text" ? 100 : 240,
    rotation: 0,
    opacity: 1,
    locked: false,
    z: index,
    color: type === "text" ? "#293F35" : "#C6AD8F",
    ...(type === "text"
      ? {
          text: "Une nouvelle idée",
          fontFamily: "Georgia",
          fontSize: 64,
          fontWeight: 400,
        }
      : {}),
  };
}
export function validateSnapshot(snapshot: Snapshot): void {
  if (snapshot.schemaVersion !== 1 || snapshot.objects.length > 200)
    throw new Error("Composition invalide (200 objets maximum).");
  if (snapshot.objects.filter((o) => o.type === "image").length > 100)
    throw new Error("100 images maximum.");
  if (new TextEncoder().encode(JSON.stringify(snapshot)).length > 1048576)
    throw new Error("Composition trop volumineuse.");
  const ids = new Set<string>();
  for (const o of snapshot.objects) {
    if (ids.has(o.id)) throw new Error("Identifiant dupliqué.");
    ids.add(o.id);
    if (
      ![o.x, o.y, o.width, o.height, o.rotation, o.opacity, o.z].every(
        Number.isFinite,
      )
    )
      throw new Error("Nombre invalide.");
    if (
      o.width < 8 ||
      o.height < 8 ||
      o.width > 10000 ||
      o.height > 10000 ||
      Math.abs(o.x) > 100000 ||
      Math.abs(o.y) > 100000
    )
      throw new Error("Dimensions invalides.");
    if (o.opacity < 0 || o.opacity > 1 || Math.abs(o.rotation) > 360)
      throw new Error("Transformation invalide.");
    if (o.text && o.text.length > 5000) throw new Error("Texte trop long.");
  }
}
