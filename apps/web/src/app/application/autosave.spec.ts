import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Autosave } from "./autosave";
import { emptySnapshot } from "../domain/board";
describe("Autosave : sauvegardes séquentielles et sans perte", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  it("regroupe les changements pendant le debounce", async () => {
    const save = vi.fn().mockResolvedValue({ revision: 2 }),
      changed = vi.fn();
    const a = new Autosave({ save }, 1, changed);
    a.edit(emptySnapshot());
    await vi.advanceTimersByTimeAsync(1000);
    a.edit(emptySnapshot());
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(500);
    expect(save).toHaveBeenCalledTimes(1);
    expect(a.revision).toBe(2);
    expect(a.unsaved).toBe(false);
    expect(a.state).toBe("saved");
  });
  it("conserve dirty si un changement survient pendant l’envoi et utilise la nouvelle révision", async () => {
    let resolve!: (v: { revision: number }) => void;
    const save = vi
      .fn()
      .mockImplementationOnce(() => new Promise((r) => (resolve = r)))
      .mockResolvedValueOnce({ revision: 3 });
    const a = new Autosave({ save }, 1, () => {});
    a.edit(emptySnapshot());
    const first = a.flush();
    a.edit({
      ...emptySnapshot(),
      presentation: { width: 1600, height: 1000, background: "#000000" },
    });
    await a.flush();
    expect(save).toHaveBeenCalledTimes(1);
    resolve({ revision: 2 });
    await first;
    expect(a.state).toBe("dirty");
    expect(a.unsaved).toBe(true);
    await vi.advanceTimersByTimeAsync(1500);
    expect(save).toHaveBeenLastCalledWith(
      expect.objectContaining({
        presentation: expect.objectContaining({ background: "#000000" }),
      }),
      2,
    );
    expect(a.unsaved).toBe(false);
  });
  it("suspend définitivement les envois après 409, y compris les nouveaux changements", async () => {
    const save = vi.fn().mockRejectedValue({ status: 409 });
    const a = new Autosave({ save }, 8, () => {});
    a.edit(emptySnapshot());
    await a.flush();
    a.edit(emptySnapshot());
    await vi.advanceTimersByTimeAsync(10000);
    await a.flush();
    expect(a.state).toBe("conflict");
    expect(a.unsaved).toBe(true);
    expect(save).toHaveBeenCalledTimes(1);
    expect(a.revision).toBe(8);
  });
  it("garde la copie en mémoire sur erreur réseau et permet une nouvelle tentative", async () => {
    const save = vi
      .fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({ revision: 2 });
    const a = new Autosave({ save }, 1, () => {});
    a.edit(emptySnapshot());
    await a.flush();
    expect(a.state).toBe("offline");
    expect(a.unsaved).toBe(true);
    await a.flush();
    expect(a.state).toBe("saved");
  });
  it("ne sauvegarde pas une instance détruite", async () => {
    const save = vi.fn();
    const a = new Autosave({ save }, 1, () => {});
    a.edit(emptySnapshot());
    a.dispose();
    await vi.advanceTimersByTimeAsync(5000);
    expect(save).not.toHaveBeenCalled();
  });
  it("gèle les envois lorsqu’une révision distante crée un conflit", async () => {
    const save = vi.fn();
    const a = new Autosave({ save }, 1, () => {});
    a.edit(emptySnapshot());
    a.conflict();
    await vi.advanceTimersByTimeAsync(5000);
    expect(save).not.toHaveBeenCalled();
  });
  it("ne relance pas une sauvegarde inchangée", async () => {
    const save = vi.fn().mockResolvedValue({ revision: 2 });
    const a = new Autosave({ save }, 1, () => {});
    await a.flush();
    expect(save).not.toHaveBeenCalled();
    a.edit(emptySnapshot());
    await a.flush();
    await a.flush();
    expect(save).toHaveBeenCalledTimes(1);
  });
});
