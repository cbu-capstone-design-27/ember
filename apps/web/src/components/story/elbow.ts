// The connector path shared by <Links> (links.tsx) and the landing's
// architecture figure. Plain module, so server components can call it.

const RADIUS = 10;

/** An orthogonal path from (x1, y1) to (x2, y2) that turns at the midpoint
 * with rounded corners. axis "y" leaves vertically, axis "x" horizontally. */
export function elbow(x1: number, y1: number, x2: number, y2: number, axis: "x" | "y" = "y") {
  // "out" runs along the axis it leaves on, "side" across it
  const y = axis === "y";
  const [side1, out1, side2, out2] = y ? [x1, y1, x2, y2] : [y1, x1, y2, x2];
  const [out, side] = y ? ["V", "H"] : ["H", "V"];
  const at = (s: number, o: number) => (y ? `${s} ${o}` : `${o} ${s}`);
  const d = side2 - side1;
  if (Math.abs(d) < 0.5) return `M${x1} ${y1}${out}${out2}`;
  const s = Math.sign(d);
  const mid = (out1 + out2) / 2;
  const r = Math.min(RADIUS, Math.abs(d) / 2, Math.abs(out2 - out1) / 2);
  const sweep = s > 0 === y ? 0 : 1;
  const arc = (turn: number, to: string) => `A${r} ${r} 0 0 ${turn} ${to}`;
  return `M${x1} ${y1}${out}${mid - r}${arc(sweep, at(side1 + s * r, mid))}${side}${side2 - s * r}${arc(1 - sweep, at(side2, mid + r))}${out}${out2}`;
}
