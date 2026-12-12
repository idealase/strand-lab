// @ts-check
// Screen-space picking of guide points. Pure function, so it can be tested in Node.

/**
 * Find the guide point under a screen position. Points are projected with the same matrix the
 * strands are drawn with. Among points within `radiusPx`, the one nearest the camera wins,
 * because that is the hair the client sees on top.
 * @param {Float32Array} pos      guide positions, xyz per point, guide-major
 * @param {number} G              guides
 * @param {number} S              points per guide
 * @param {Float32Array|number[]} viewProj  column-major 4x4
 * @param {number} x              pointer position in clip space, -1..1
 * @param {number} y              pointer position in clip space, -1..1 (up is positive)
 * @param {number} widthPx        canvas width in CSS pixels
 * @param {number} heightPx       canvas height in CSS pixels
 * @param {number} radiusPx       how far from the pointer a point may be, in CSS pixels
 * @returns {{ guide: number, segment: number, point: number[], distancePx: number } | null}
 */
export function pickGuidePoint(pos, G, S, viewProj, x, y, widthPx, heightPx, radiusPx) {
  const m = viewProj, r2 = radiusPx * radiusPx;
  let best = -1, bestW = Infinity, bestD2 = 0;
  for (let g = 0; g < G; g++) for (let s = 1; s < S; s++) {
    const i = (g * S + s) * 3, px = pos[i], py = pos[i + 1], pz = pos[i + 2];
    const cw = m[3] * px + m[7] * py + m[11] * pz + m[15];
    if (cw <= 0) continue;
    const cx = (m[0] * px + m[4] * py + m[8] * pz + m[12]) / cw;
    const cy = (m[1] * px + m[5] * py + m[9] * pz + m[13]) / cw;
    const dx = (cx - x) * widthPx * 0.5, dy = (cy - y) * heightPx * 0.5, d2 = dx * dx + dy * dy;
    if (d2 > r2) continue;
    // Prefer the nearest point to the camera. Ties within a hair's depth go to the closer pixel.
    if (cw < bestW - 0.05 || (Math.abs(cw - bestW) <= 0.05 && d2 < bestD2)) { best = i / 3; bestW = cw; bestD2 = d2; }
  }
  if (best < 0) return null;
  const j = best * 3;
  return { guide: Math.floor(best / S), segment: best % S, point: [pos[j], pos[j + 1], pos[j + 2]], distancePx: Math.sqrt(bestD2) };
}
