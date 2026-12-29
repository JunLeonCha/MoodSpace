import { describe, expect, it } from "vitest";
import { History } from "./history";
import { emptySnapshot } from "../domain/board";
describe("Historique local", () => {
  it("annule puis rétablit une composition", () => {
    const h = new History(),
      s = emptySnapshot();
    h.reset(s);
    h.push({
      ...s,
      presentation: { ...s.presentation, background: "#000000" },
    });
    expect(h.undo()?.presentation.background).toBe("#F8F5EF");
    expect(h.redo()?.presentation.background).toBe("#000000");
  });
  it("supprime la branche redo lorsqu’on repart d’une ancienne version", () => {
    const h = new History(),
      s = emptySnapshot();
    h.reset(s);
    h.push({
      ...s,
      presentation: { ...s.presentation, background: "#000000" },
    });
    h.undo();
    h.push({
      ...s,
      presentation: { ...s.presentation, background: "#FFFFFF" },
    });
    expect(h.canRedo).toBe(false);
    expect(h.redo()).toBeNull();
  });
  it("protège ses états des mutations extérieures", () => {
    const h = new History(),
      s = emptySnapshot();
    h.reset(s);
    s.presentation.background = "#000000";
    h.push(s);
    const previous = h.undo()!;
    previous.presentation.background = "#123456";
    h.redo();
    expect(h.undo()?.presentation.background).toBe("#F8F5EF");
  });
  it("garde 50 étapes d’annulation", () => {
    const h = new History(),
      s = emptySnapshot();
    h.reset(s);
    for (let i = 0; i < 60; i++)
      h.push({
        ...s,
        presentation: {
          ...s.presentation,
          background: "#" + i.toString().padStart(6, "0"),
        },
      });
    let count = 0;
    while (h.undo()) count++;
    expect(count).toBe(50);
  });
  it("ignore les doubles événements et réinitialise la session", () => {
    const h = new History(),
      s = emptySnapshot();
    h.reset(s);
    h.push(s);
    expect(h.canUndo).toBe(false);
    h.push({
      ...s,
      presentation: { ...s.presentation, background: "#000000" },
    });
    h.reset(s);
    expect(h.canUndo).toBe(false);
    expect(h.canRedo).toBe(false);
  });
});
