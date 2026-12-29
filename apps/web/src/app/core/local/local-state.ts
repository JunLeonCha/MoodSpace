import { Board, Project, User, Asset } from "../../domain/board";

export const LOCAL_STORAGE_KEY = "moodspace.demo.v1";
export const LOCAL_SESSION_KEY = "moodspace.demo.tab";
export const LOCAL_DATA_LIMIT = 3_500_000;
export const DEMO_USER: User = {
  id: "00000000-0000-4000-8000-000000000001",
  email: "studio@demo.local",
};
export interface LocalAsset extends Asset {
  projectId: string;
  sizeBytes: number;
}
export interface LocalLease {
  leaseId: string;
  holder: string;
  expiresAt: number;
}
export interface LocalState {
  schemaVersion: 1;
  projects: Project[];
  boards: Board[];
  assets: LocalAsset[];
  leases: Record<string, LocalLease>;
  shares: Record<string, string>;
}
export const emptyLocalState = (): LocalState => ({
  schemaVersion: 1,
  projects: [],
  boards: [],
  assets: [],
  leases: {},
  shares: {},
});
