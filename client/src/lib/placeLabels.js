// Setzt die Kurvenschilder so neben die Strecke, dass sie weder einander noch die
// Fahrbahn verdecken. Passt eines nicht, faellt es weg und erscheint beim Hineinzoomen.
const H = 24, GAP = 13;
const DIRS = [[1, 0], [-1, 0], [0, -1], [0, 1], [1, -1], [-1, -1], [1, 1], [-1, 1]];

let ctx;
export function labelWidth(text) {
  ctx ??= document.createElement('canvas').getContext('2d');
  ctx.font = '600 12.5px Inter, system-ui, sans-serif';
  return Math.ceil(ctx.measureText(text).width) + 18;
}

/** items: [{ x, y, w, prio }], road: [[x, y]], bounds: [x0, y0, x1, y1] oder null,
 *  blocked: freizuhaltende Flaechen [{ x, y, w }] in Schildhoehe — alles in Pixeln. */
export function placeLabels(items, road, bounds = null, blocked = []) {
  const placed = [...blocked];
  const out = new Array(items.length).fill(null);
  const hit = (r, s) => r.x < s.x + s.w + 3 && s.x < r.x + r.w + 3 && r.y < s.y + H + 3 && s.y < r.y + H + 3;
  const dots = items.map((i) => [i.x, i.y]);
  const order = items.map((_, i) => i).sort((a, b) => items[b].prio - items[a].prio);
  for (const i of order) {
    const { x, y, w } = items[i];
    let best = null;
    for (const [dx, dy] of DIRS) {
      const r = {
        x: dx > 0 ? x + GAP * (dy ? 0.7 : 1) : dx < 0 ? x - w - GAP * (dy ? 0.7 : 1) : x - w / 2,
        y: dy > 0 ? y + GAP * (dx ? 0.5 : 1) : dy < 0 ? y - H - GAP * (dx ? 0.5 : 1) : y - H / 2,
        w,
      };
      if (bounds && (r.x < bounds[0] || r.y < bounds[1] || r.x + w > bounds[2] || r.y + H > bounds[3])) continue;
      if (placed.some((s) => hit(r, s))) continue;
      const over = ([px, py], m) => px > r.x - m && px < r.x + w + m && py > r.y - m && py < r.y + H + m;
      if (dots.some((d, j) => j !== i && over(d, 5))) continue;
      const cost = road.reduce((n, p) => n + (over(p, 4) ? 1 : 0), 0);
      if (!best || cost < best.cost) best = { r, cost };
      if (cost === 0) break;
    }
    if (best) { placed.push(best.r); out[i] = best.r; }
  }
  return out;
}
export const LABEL_H = H;
