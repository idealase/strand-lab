// @ts-check
// The scalp: a map of substances over the head surface, and ray casting onto the head.
// Pure functions and typed arrays, so it runs and is tested in Node.
//
// The map covers azimuth -pi..pi around the head (0 at the back centre, positive to the
// client's right, matching atan(x, z)) and polar angle 0..MAX_POLAR from the crown down.
// Each cell holds two amounts of serum: fresh (liquid on the skin) and absorbed.

export const HEAD = { sx: 0.92, sy: 1.04, sz: 1.0 };
export const MAX_POLAR = 2.1; // radians from the crown: below this is neck

/** Physical behaviour of a scalp substance. Defaults do nothing. */
export const SCALP_DEFAULTS = Object.freeze({
  absorb: 0,   // fraction of fresh substance absorbed per second
  fade: 0,     // fraction of absorbed substance that stops showing per second
});

/**
 * @param {{ su?: number, sv?: number }} [opts]
 */
export function createScalp({ su = 128, sv = 64 } = {}) {
  const fresh = new Float32Array(su * sv), absorbed = new Float32Array(su * sv);
  const params = { ...SCALP_DEFAULTS };
  let version = 0;
  let placed = 0; // total units ever deposited since the last clear (what practice feedback counts)
  let any = false; // anything on the map at all

  // Area of each row of cells on the unit sphere, so a deposit spreads evenly in space.
  const cellArea = new Float32Array(sv);
  for (let j = 0; j < sv; j++) {
    const a = (j / sv) * MAX_POLAR, b = ((j + 1) / sv) * MAX_POLAR;
    cellArea[j] = (Math.cos(a) - Math.cos(b)) * (2 * Math.PI / su);
  }

  /** Azimuth and polar angle of a point on or near the head. */
  function toUV(p) {
    const x = p[0] / HEAD.sx, y = p[1] / HEAD.sy, z = p[2] / HEAD.sz;
    const r = Math.sqrt(x * x + y * y + z * z) || 1;
    return { az: Math.atan2(x, z), polar: Math.acos(Math.max(-1, Math.min(1, y / r))) };
  }
  /** Unit-sphere direction for an azimuth and polar angle. */
  function dir(az, polar) { return [Math.sin(polar) * Math.sin(az), Math.cos(polar), Math.sin(polar) * Math.cos(az)]; }

  /**
   * Deposit `amount` units around a point, weighted (1 - d/r)^2 by distance on the unit
   * sphere within `radius` (radians). Returns the amount deposited (all of it, unless the
   * point is off the scalp map).
   */
  function deposit(point, amount, radius = 0.06) {
    if (!(amount > 0)) return 0;
    const { az, polar } = toUV(point);
    if (polar > MAX_POLAR) return 0;
    const c = dir(az, polar), cells = [], wts = [];
    let wsum = 0;
    const j0 = Math.max(0, Math.floor(((polar - radius) / MAX_POLAR) * sv)), j1 = Math.min(sv - 1, Math.ceil(((polar + radius) / MAX_POLAR) * sv));
    for (let j = j0; j <= j1; j++) for (let i = 0; i < su; i++) {
      const d = dir(((i + 0.5) / su) * 2 * Math.PI - Math.PI, ((j + 0.5) / sv) * MAX_POLAR);
      const ang = Math.acos(Math.max(-1, Math.min(1, d[0] * c[0] + d[1] * c[1] + d[2] * c[2])));
      if (ang >= radius) continue;
      const w = (1 - ang / radius) ** 2 * cellArea[j];
      cells.push(j * su + i); wts.push(w); wsum += w;
    }
    if (!wsum) {
      // Smaller than a cell: put it all in the nearest one.
      const i = Math.min(su - 1, Math.floor(((az + Math.PI) / (2 * Math.PI)) * su)), j = Math.min(sv - 1, Math.floor((polar / MAX_POLAR) * sv));
      fresh[j * su + i] += amount / cellArea[j];
    } else {
      // Stored as amount per unit area, so the shader shows density, not cell size.
      for (let k = 0; k < cells.length; k++) fresh[cells[k]] += (amount * wts[k] / wsum) / cellArea[Math.floor(cells[k] / su)];
    }
    placed += amount; version++; any = true;
    return amount;
  }

  /** Total units on the scalp, fresh and absorbed. */
  function total() {
    let t = 0;
    for (let j = 0; j < sv; j++) for (let i = 0; i < su; i++) { const k = j * su + i; t += (fresh[k] + absorbed[k]) * cellArea[j]; }
    return t;
  }

  function step(dt) {
    if (!params.absorb && !params.fade) return;
    const a = 1 - Math.exp(-params.absorb * dt), f = Math.exp(-params.fade * dt);
    if (!any) return;
    let still = false;
    for (let k = 0; k < fresh.length; k++) {
      if (!fresh[k] && !absorbed[k]) continue;
      const moved = fresh[k] * a;
      fresh[k] -= moved; absorbed[k] = (absorbed[k] + moved) * f;
      if (fresh[k] < 1e-5) fresh[k] = 0;
      if (absorbed[k] < 1e-5) absorbed[k] = 0;
      if (fresh[k] || absorbed[k]) still = true;
    }
    any = still; version++;
  }

  /**
   * Intersect a ray with the head ellipsoid. Returns the nearest hit in front of the origin,
   * or null. Used to pick the scalp under the pointer.
   */
  function raycast(origin, direction) {
    const o = [origin[0] / HEAD.sx, origin[1] / HEAD.sy, origin[2] / HEAD.sz];
    const d = [direction[0] / HEAD.sx, direction[1] / HEAD.sy, direction[2] / HEAD.sz];
    const a = d[0] * d[0] + d[1] * d[1] + d[2] * d[2], b = 2 * (o[0] * d[0] + o[1] * d[1] + o[2] * d[2]), c = o[0] * o[0] + o[1] * o[1] + o[2] * o[2] - 1;
    const disc = b * b - 4 * a * c;
    if (disc < 0) return null;
    const t = (-b - Math.sqrt(disc)) / (2 * a);
    if (t <= 0) return null;
    const point = [origin[0] + direction[0] * t, origin[1] + direction[1] * t, origin[2] + direction[2] * t];
    return { point, distance: t, ...toUV(point) };
  }

  return {
    su, sv, fresh, absorbed, params, toUV, deposit, total, step, raycast,
    get version() { return version; },
    get placed() { return placed; },
    clear() { fresh.fill(0); absorbed.fill(0); placed = 0; any = false; version++; },
    /** True while anything is on the scalp. */
    active: () => any,
  };
}
