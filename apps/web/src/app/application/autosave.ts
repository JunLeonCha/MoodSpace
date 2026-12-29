import { Snapshot } from "../domain/board";
export type SaveState = "saved" | "dirty" | "saving" | "offline" | "conflict";
export interface SavePort {
  save(snapshot: Snapshot, revision: number): Promise<{ revision: number }>;
}
export class Autosave {
  state: SaveState = "saved";
  revision: number;
  private generation = 0;
  private persisted = 0;
  private pending?: Snapshot;
  private timer?: ReturnType<typeof setTimeout>;
  private inFlight = false;
  private disposed = false;
  constructor(
    private port: SavePort,
    revision: number,
    private changed: (state: SaveState) => void,
    private delay = 1500,
  ) {
    this.revision = revision;
  }
  get unsaved() {
    return this.generation !== this.persisted;
  }
  edit(snapshot: Snapshot) {
    this.pending = structuredClone(snapshot);
    this.generation++;
    if (this.state !== "conflict") {
      this.setState("dirty");
      this.schedule();
    }
  }
  private setState(state: SaveState) {
    if (!this.disposed) {
      this.state = state;
      this.changed(state);
    }
  }
  private schedule() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.flush(), this.delay);
  }
  async flush() {
    clearTimeout(this.timer);
    if (
      this.disposed ||
      this.inFlight ||
      !this.pending ||
      this.state === "conflict" ||
      !this.unsaved
    )
      return;
    this.inFlight = true;
    const generation = this.generation;
    const snapshot = structuredClone(this.pending);
    this.setState("saving");
    try {
      const result = await this.port.save(snapshot, this.revision);
      this.revision = result.revision;
      this.persisted = generation;
      this.setState(this.unsaved ? "dirty" : "saved");
    } catch (error) {
      this.setState(
        (error as { status?: number }).status === 409 ? "conflict" : "offline",
      );
    } finally {
      this.inFlight = false;
      if (!this.disposed && this.state === "dirty") this.schedule();
    }
  }
  dispose() {
    this.disposed = true;
    clearTimeout(this.timer);
  }
  conflict() {
    clearTimeout(this.timer);
    this.setState("conflict");
  }
}
