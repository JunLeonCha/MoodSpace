import { describe, expect, it } from "vitest";
import { createObject, emptySnapshot, validateSnapshot } from "./board";
describe("Invariants de composition", () => {
  it("crée des objets à identifiants stables et distincts", () => {
    const a = createObject("text"),
      b = createObject("rect");
    expect(a.id).not.toBe(b.id);
    expect(a.text).toBe("Une nouvelle idée");
    expect(() =>
      validateSnapshot({ ...emptySnapshot(), objects: [a, b] }),
    ).not.toThrow();
  });
  it("refuse les données non finies", () => {
    expect(() =>
      validateSnapshot({
        ...emptySnapshot(),
        objects: [{ ...createObject("rect"), x: NaN }],
      }),
    ).toThrow("Nombre invalide");
  });
  it("refuse les objets dupliqués", () => {
    const a = createObject("rect");
    expect(() =>
      validateSnapshot({ ...emptySnapshot(), objects: [a, a] }),
    ).toThrow("dupliqué");
  });
  it("refuse 201 objets", () => {
    expect(() =>
      validateSnapshot({
        ...emptySnapshot(),
        objects: Array.from({ length: 201 }, () => createObject("rect")),
      }),
    ).toThrow("200 objets");
  });
  it("refuse 101 images", () => {
    expect(() =>
      validateSnapshot({
        ...emptySnapshot(),
        objects: Array.from({ length: 101 }, () => createObject("image")),
      }),
    ).toThrow("100 images");
  });
  it.each([
    { width: 0 },
    { height: 10001 },
    { opacity: 1.1 },
    { rotation: 361 },
    { x: 100001 },
    { text: "x".repeat(5001) },
  ])("refuse une propriété hors limite : %o", (patch) => {
    expect(() =>
      validateSnapshot({
        ...emptySnapshot(),
        objects: [{ ...createObject("text"), ...patch }],
      }),
    ).toThrow();
  });
  it("ne partage pas la liste des objets entre deux boards vides", () => {
    const a = emptySnapshot(),
      b = emptySnapshot();
    a.objects.push(createObject("rect"));
    expect(b.objects).toHaveLength(0);
  });
});
