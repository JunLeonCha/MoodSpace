import { describe, expect, it } from "vitest";
import { calculateSmartGuides, GuideObject } from "./smart-guides";

const box = (
  id: string,
  left: number,
  top = 100,
  width = 100,
  height = 100,
): GuideObject => ({ id, left, top, width, height });
const calculate = (moving: GuideObject, others: GuideObject[], zoom = 1) =>
  calculateSmartGuides(moving, others, { zoom });

describe("repères de déplacement", () => {
  it("aligne les bords et les centres sur les deux axes", () => {
    const result = calculate(box("moving", 103, 204), [box("other", 100, 200)]);
    expect([result.dx, result.dy]).toEqual([-3, -4]);
    expect(
      result.alignments.filter((g) => g.axis === "x").map((g) => g.position),
    ).toEqual([100, 150, 200]);
    expect(
      result.alignments.filter((g) => g.axis === "y").map((g) => g.position),
    ).toEqual([200, 250, 300]);
  });

  it("aligne les centres de deux objets de tailles différentes", () => {
    const result = calculate(box("moving", 78, 400, 140), [box("other", 100)]);
    expect(result.dx).toBe(2);
    expect(result.alignments).toContainEqual({
      axis: "x",
      position: 150,
      start: 100,
      end: 500,
    });
  });

  it("permet de juxtaposer deux bords opposés", () => {
    const result = calculate(box("moving", 202, 400), [box("other", 100)]);
    expect(result.dx).toBe(-2);
    expect(
      result.alignments.some((g) => g.axis === "x" && g.position === 200),
    ).toBe(true);
  });

  it.each([0.25, 0.5, 1, 2, 4])(
    "garde une attraction de six pixels écran au zoom %s",
    (zoom) => {
      const reference = box("other", 100, 500, 600);
      const within = calculate(
        box("moving", 100 + 5.5 / zoom, 100, 600),
        [reference],
        zoom,
      );
      expect(within.dx * zoom).toBeCloseTo(-5.5);
      const outside = calculate(
        box("moving", 100 + 6.5 / zoom, 100, 600),
        [reference],
        zoom,
      );
      expect(outside.dx).toBe(0);
    },
  );

  it("retient la correction la plus proche plutôt que le premier objet", () => {
    const result = calculate(box("moving", 104, 400), [
      box("far", 100),
      box("close", 105),
    ]);
    expect(result.dx).toBe(1);
  });

  it("ignore sa propre référence et ne modifie aucun objet", () => {
    const moving = Object.freeze(box("moving", 103));
    const other = Object.freeze(box("other", 100));
    const objects = Object.freeze([moving, other]);
    const result = calculate(moving, [...objects]);
    expect(result.dx).toBe(-3);
    expect(moving.left).toBe(103);
    expect(other.left).toBe(100);
    expect(calculate(moving, [moving])).toEqual({
      dx: 0,
      dy: 0,
      alignments: [],
      measurements: [],
    });
  });

  it("utilise les bords et le centre de la présentation sans la mesurer comme un objet", () => {
    const result = calculateSmartGuides(box("moving", 747, 448), [], {
      zoom: 1,
      frame: { left: 0, top: 0, width: 1600, height: 1000 },
    });
    expect([result.dx, result.dy]).toEqual([3, 2]);
    expect(result.alignments.map((g) => [g.axis, g.position])).toEqual([
      ["x", 800],
      ["y", 500],
    ]);
    expect(result.measurements).toEqual([]);
  });

  it("centre entre deux voisins avec deux écarts horizontaux égaux", () => {
    const result = calculate(box("moving", 174), [
      box("left", 0),
      box("right", 350),
    ]);
    expect(result.dx).toBe(1);
    expect(
      result.measurements
        .filter((g) => g.axis === "x")
        .map((g) => [g.distance, g.equal]),
    ).toEqual([
      [75, true],
      [75, true],
    ]);
  });

  it("répète l'écart à droite d'une paire existante", () => {
    const result = calculate(box("moving", 354), [box("a", 0), box("b", 180)]);
    expect(result.dx).toBe(6);
    expect(
      result.measurements.filter((g) => g.axis === "x").map((g) => g.distance),
    ).toEqual([80, 80]);
  });

  it("répète l'écart à gauche d'une paire existante", () => {
    const result = calculate(box("moving", 25), [box("a", 200), box("b", 380)]);
    expect(result.dx).toBe(-5);
    expect(
      result.measurements.filter((g) => g.axis === "x").map((g) => g.distance),
    ).toEqual([80, 80]);
  });

  it("calcule aussi le centrage vertical", () => {
    const result = calculate(box("moving", 100, 274), [
      box("top", 100, 100),
      box("bottom", 100, 450),
    ]);
    expect(result.dy).toBe(1);
    expect(
      result.measurements
        .filter((g) => g.axis === "y")
        .map((g) => [g.distance, g.equal]),
    ).toEqual([
      [75, true],
      [75, true],
    ]);
  });

  it("répète également les écarts au-dessus et au-dessous", () => {
    const refs = [box("a", 100, 200), box("b", 100, 380)];
    expect(calculate(box("moving", 100, 23), refs).dy).toBe(-3);
    expect(calculate(box("moving", 100, 557), refs).dy).toBe(3);
  });

  it("ne propose pas d'espacement égal avec des objets sur une autre rangée", () => {
    const result = calculate(box("moving", 354, 500), [
      box("a", 0),
      box("b", 180),
    ]);
    expect(result.dx).toBe(0);
    expect(result.measurements).toEqual([]);
  });

  it("ne répète pas un écart qui ferait chevaucher un autre voisin", () => {
    const result = calculate(box("moving", 454), [
      box("a", 0),
      box("b", 230),
      box("obstacle", 450, 100, 30),
    ]);
    expect(result.measurements.some((g) => g.equal)).toBe(false);
  });

  it("mesure le voisin le plus proche sur chaque axe en pixels de composition", () => {
    const result = calculate(box("moving", 300, 300), [
      box("left", -30, 300),
      box("closer", 150, 300),
      box("top", 300, 100),
    ]);
    expect(
      result.measurements.map((g) => [g.axis, g.distance, g.equal]),
    ).toEqual([
      ["x", 50, false],
      ["y", 100, false],
    ]);
  });

  it("ne mesure pas les chevauchements comme des écarts négatifs", () => {
    const result = calculate(box("moving", 130, 130), [box("other", 100, 100)]);
    expect(result.measurements).toEqual([]);
  });

  it("laisse le déplacement libre quand le magnétisme est désactivé", () => {
    const result = calculateSmartGuides(
      box("moving", 102),
      [box("other", 100)],
      { zoom: 1, snap: false },
    );
    expect(result).toEqual({ dx: 0, dy: 0, alignments: [], measurements: [] });
  });

  it("ignore les géométries invalides et tolère un zoom invalide", () => {
    const result = calculate(
      box("moving", 103),
      [box("invalid", NaN), box("other", 100)],
      NaN,
    );
    expect(result.dx).toBe(-3);
    expect(
      calculate(box("invalid", Infinity), [box("other", 100)]).alignments,
    ).toEqual([]);
  });
});
