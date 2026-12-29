import { SmartGuides, guideDistance } from "../../application/smart-guides";

const alignmentColor = "#B33573";
const equalColor = "#246B50";
const distanceColor = "#8A531E";

/** Paint transient annotations after Fabric: these are never canvas objects. */
export function drawSmartGuides(
  ctx: CanvasRenderingContext2D,
  guides: SmartGuides,
  zoom: number,
  viewport: [number, number, number, number, number, number],
) {
  ctx.save();
  ctx.transform(...viewport);
  ctx.lineWidth = 1 / zoom;
  ctx.strokeStyle = alignmentColor;
  ctx.setLineDash([4 / zoom, 3 / zoom]);
  const line = (x1: number, y1: number, x2: number, y2: number) => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };
  for (const guide of guides.alignments) {
    const padding = 10 / zoom;
    if (guide.axis === "x")
      line(
        guide.position,
        guide.start - padding,
        guide.position,
        guide.end + padding,
      );
    else
      line(
        guide.start - padding,
        guide.position,
        guide.end + padding,
        guide.position,
      );
  }
  ctx.setLineDash([]);
  ctx.font = `500 ${11 / zoom}px Arial, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const gap of guides.measurements) {
    const color = gap.equal ? equalColor : distanceColor;
    ctx.strokeStyle = color;
    const tick = 4 / zoom;
    const center = (gap.start + gap.end) / 2;
    const horizontal = gap.axis === "x";
    if (horizontal) {
      line(gap.start, gap.cross, gap.end, gap.cross);
      line(gap.start, gap.cross - tick, gap.start, gap.cross + tick);
      line(gap.end, gap.cross - tick, gap.end, gap.cross + tick);
    } else {
      line(gap.cross, gap.start, gap.cross, gap.end);
      line(gap.cross - tick, gap.start, gap.cross + tick, gap.start);
      line(gap.cross - tick, gap.end, gap.cross + tick, gap.end);
    }
    const text = `${gap.equal ? "= " : ""}${guideDistance(gap.distance)}`;
    const x = horizontal ? center : gap.cross;
    const y = horizontal ? gap.cross : center;
    const width = ctx.measureText(text).width + 12 / zoom;
    const height = 21 / zoom;
    ctx.fillStyle = "#FFFEFA";
    ctx.fillRect(x - width / 2, y - height / 2, width, height);
    ctx.strokeRect(x - width / 2, y - height / 2, width, height);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
  }
  ctx.restore();
}

export function describeSmartGuides(guides: SmartGuides | null) {
  if (!guides) return "";
  const parts: string[] = [];
  if (guides.alignments.some((g) => g.axis === "x")) parts.push("Alignement X");
  if (guides.alignments.some((g) => g.axis === "y")) parts.push("Alignement Y");
  for (const axis of ["x", "y"] as const) {
    const gaps = guides.measurements.filter((g) => g.axis === axis);
    if (gaps.length)
      parts.push(
        `${gaps[0].equal ? "Espacements égaux" : "Écart"} ${axis.toUpperCase()} : ${guideDistance(gaps[0].distance)}`,
      );
  }
  return parts.join(" · ");
}
