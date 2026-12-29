export type P = { lat: number; lon: number; t: number; acc: number; seg: number };
export function meters(a: P, b: P) {
  const r = Math.PI / 180;
  const h = Math.sin((b.lat - a.lat) * r / 2) ** 2 +
    Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lon - a.lon) * r / 2) ** 2;
  return 12742000 * Math.asin(Math.sqrt(h));
}
export function analyze(points: P[]) {
  let dist = 0, ms = 0, last: P | undefined, mark = 0;
  const splits: number[] = [], track: { d: number; ms: number; p: P }[] = [];
  for (const p of points) {
    if (p.acc > 25) continue;
    if (!last || p.seg !== last.seg) { last = p; track.push({ d: dist, ms, p }); continue; }
    const d = meters(last, p), dt = p.t - last.t;
    if (dt <= 0 || d < 4 || d / (dt / 1000) > 9) continue; // ruído ou salto impossível
    while (dist + d >= (splits.length + 1) * 1000) {
      const at = ms + dt * ((splits.length + 1) * 1000 - dist) / d;
      splits.push(at - mark); mark = at;
    }
    dist += d; ms += dt; last = p; track.push({ d: dist, ms, p });
  }
  return { dist, splits, track };
}
export const pace = (m: number, ms: number) => m < 20 ? 0 : ms / m * 1000;
export const speed = (m: number, ms: number) => ms > 0 ? m / ms * 3600 : 0;
export function clock(ms: number) {
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600);
  const mm = String(Math.floor(s / 60) % 60).padStart(2, '0'), ss = String(s % 60).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}
