/** Scene coordinates only: no renderer, storage or framework dependencies. */
export interface GuideBounds {
  left: number;
  top: number;
  width: number;
  height: number;
}
export interface GuideObject extends GuideBounds {
  id: string;
}
export type GuideAxis = "x" | "y";
export interface AlignmentGuide {
  axis: GuideAxis;
  position: number;
  start: number;
  end: number;
}
export interface GapGuide {
  axis: GuideAxis;
  start: number;
  end: number;
  cross: number;
  distance: number;
  equal: boolean;
}
export interface SmartGuides {
  dx: number;
  dy: number;
  alignments: AlignmentGuide[];
  measurements: GapGuide[];
}
interface Projection {
  start: number;
  end: number;
  size: number;
  crossStart: number;
  crossEnd: number;
}
interface Spacing {
  delta: number;
  boxes: GuideBounds[];
}
const EPSILON = 0.001;
const axes: GuideAxis[] = ["x", "y"];
const empty = (): SmartGuides => ({
  dx: 0,
  dy: 0,
  alignments: [],
  measurements: [],
});
function valid(box: GuideBounds) {
  return (
    [box.left, box.top, box.width, box.height].every(Number.isFinite) &&
    box.width > 0 &&
    box.height > 0
  );
}
function project(box: GuideBounds, axis: GuideAxis): Projection {
  const start = axis === "x" ? box.left : box.top;
  const size = axis === "x" ? box.width : box.height;
  const crossStart = axis === "x" ? box.top : box.left;
  const crossSize = axis === "x" ? box.height : box.width;
  return {
    start,
    end: start + size,
    size,
    crossStart,
    crossEnd: crossStart + crossSize,
  };
}
function anchors(p: Projection) {
  return [p.start, (p.start + p.end) / 2, p.end];
}
function sharesLane(projections: Projection[]) {
  return (
    Math.min(...projections.map((p) => p.crossEnd)) -
      Math.max(...projections.map((p) => p.crossStart)) >
    EPSILON
  );
}
function alignmentDeltas(
  moving: GuideBounds,
  references: GuideBounds[],
  axis: GuideAxis,
  tolerance: number,
) {
  const own = anchors(project(moving, axis));
  return references.flatMap((reference) =>
    anchors(project(reference, axis)).flatMap((position, index) =>
      own.flatMap((value, ownIndex) => {
        // Centers match centers; edges can match either edge.
        if ((index === 1) !== (ownIndex === 1)) return [];
        const delta = position - value;
        return Math.abs(delta) <= tolerance ? [delta] : [];
      }),
    ),
  );
}
function spacingCandidates(
  moving: GuideBounds,
  references: GuideBounds[],
  axis: GuideAxis,
  tolerance: number,
): Spacing[] {
  const own = project(moving, axis);
  const row = references
    .filter((box) => sharesLane([own, project(box, axis)]))
    .sort((a, b) => project(a, axis).start - project(b, axis).start);
  const candidates: Spacing[] = [];
  for (let i = 0; i < row.length - 1; i++) {
    const a = row[i],
      b = row[i + 1];
    const first = project(a, axis),
      second = project(b, axis);
    if (!sharesLane([own, first, second])) continue;
    const gap = second.start - first.end;
    if (gap <= EPSILON) continue;
    // Insert between neighbors, or repeat their gap before/after the pair.
    const positions = [
      {
        start: (first.end + second.start - own.size) / 2,
        boxes: [a, moving, b],
        possible: gap > own.size + EPSILON,
      },
      { start: second.end + gap, boxes: [a, b, moving], possible: true },
      {
        start: first.start - gap - own.size,
        boxes: [moving, a, b],
        possible: true,
      },
    ];
    for (const position of positions) {
      const delta = position.start - own.start;
      if (!position.possible || Math.abs(delta) > tolerance) continue;
      const obstructed = row.some((box) => {
        const p = project(box, axis);
        return (
          Math.min(position.start + own.size, p.end) -
            Math.max(position.start, p.start) >
          EPSILON
        );
      });
      if (!obstructed) candidates.push({ delta, boxes: position.boxes });
    }
  }
  return candidates.sort((a, b) => Math.abs(a.delta) - Math.abs(b.delta));
}
function alignmentLines(
  moving: GuideBounds,
  references: GuideBounds[],
  axis: GuideAxis,
): AlignmentGuide[] {
  const own = project(moving, axis);
  return anchors(own).flatMap((position, ownIndex) => {
    const matches = references
      .map((r) => project(r, axis))
      .filter((p) =>
        anchors(p).some(
          (value, index) =>
            (index === 1) === (ownIndex === 1) &&
            Math.abs(value - position) < EPSILON,
        ),
      );
    return matches.length
      ? [
          {
            axis,
            position,
            start: Math.min(
              own.crossStart,
              ...matches.map((p) => p.crossStart),
            ),
            end: Math.max(own.crossEnd, ...matches.map((p) => p.crossEnd)),
          },
        ]
      : [];
  });
}
function measurements(
  moving: GuideBounds,
  references: GuideBounds[],
  axis: GuideAxis,
  zoom: number,
): GapGuide[] {
  const equal = spacingCandidates(moving, references, axis, EPSILON)[0];
  const own = project(moving, axis);
  let pairs: [GuideBounds, GuideBounds][];
  if (equal) {
    pairs = [
      [equal.boxes[0], equal.boxes[1]],
      [equal.boxes[1], equal.boxes[2]],
    ];
  } else {
    // Show the closest non-overlapping neighbor on this axis.
    const neighbors = references
      .filter((box) => {
        const p = project(box, axis);
        return sharesLane([own, p]) && (p.end < own.start || p.start > own.end);
      })
      .map((box) => {
        const p = project(box, axis);
        return {
          box,
          gap: p.end < own.start ? own.start - p.end : p.start - own.end,
        };
      })
      .sort((a, b) => a.gap - b.gap);
    if (!neighbors.length) return [];
    const other = neighbors[0].box;
    pairs =
      project(other, axis).start < own.start
        ? [[other, moving]]
        : [[moving, other]];
  }
  const projections = pairs.flat().map((box) => project(box, axis));
  const cross =
    axis === "x"
      ? Math.min(...projections.map((p) => p.crossStart)) - 24 / zoom
      : Math.max(...projections.map((p) => p.crossEnd)) + 24 / zoom;
  return pairs.flatMap(([a, b]) => {
    const start = project(a, axis).end,
      end = project(b, axis).start;
    return end - start > EPSILON
      ? [{ axis, start, end, cross, distance: end - start, equal: !!equal }]
      : [];
  });
}

/** Six screen pixels of attraction, regardless of zoom. Never mutates inputs. */
export function calculateSmartGuides(
  moving: GuideObject,
  objects: GuideObject[],
  options: { zoom: number; frame?: GuideBounds; snap?: boolean },
): SmartGuides {
  if (options.snap === false || !valid(moving)) return empty();
  const zoom =
    Number.isFinite(options.zoom) && options.zoom > 0 ? options.zoom : 1;
  const tolerance = 6 / zoom;
  const neighbors = objects.filter((box) => box.id !== moving.id && valid(box));
  const references: GuideBounds[] = [...neighbors];
  if (options.frame && valid(options.frame)) references.push(options.frame);
  const deltas = axes.map((axis) => {
    const alignments = alignmentDeltas(moving, references, axis, tolerance);
    const spacing = spacingCandidates(moving, neighbors, axis, tolerance);
    // Prefer equal spacing when it requires the same correction as an alignment.
    return (
      [...spacing.map((s) => s.delta), ...alignments].sort(
        (a, b) => Math.abs(a) - Math.abs(b),
      )[0] ?? 0
    );
  });
  const snapped = {
    ...moving,
    left: moving.left + deltas[0],
    top: moving.top + deltas[1],
  };
  return {
    dx: deltas[0],
    dy: deltas[1],
    alignments: axes.flatMap((axis) =>
      alignmentLines(snapped, references, axis),
    ),
    measurements: axes.flatMap((axis) =>
      measurements(snapped, neighbors, axis, zoom),
    ),
  };
}

export function guideDistance(value: number) {
  return `${Math.round(value * 10) / 10} px`;
}
