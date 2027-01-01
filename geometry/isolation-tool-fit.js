/*!
 * @file        geometry/isolation-tool-fit.js
 * @description Scores an isolation tool against the clearances of a copper layer
 *
 * SPDX-License-Identifier: AGPL-3.0-or-later
 *
 * Isolation keeps its facing passes while a gap is wider than the tool less
 * twice isolationOffsetSlack. Below that the two offsets merge and the gap is
 * left uncut, which the preview alone does not say.
 */
(function () {
  'use strict';

  const ROOT = globalThis;
  const PRECISION = ROOT.CAMConfig.constants.precision.coordinate;

  /** Disjoint sets over 0..n-1. */
  function islandSets(n) {
    const parent = Array.from({ length: n }, (_, i) => i);
    const find = i => {
      while (parent[i] !== i) i = parent[i] = parent[parent[i]];
      return i;
    };
    return { find, union: (a, b) => { parent[find(a)] = find(b); } };
  }

  /** @returns {'fits'|'exact'|'blocked'} */
  function describe(gap, toolDiameter, slack) {
    if (gap + PRECISION >= toolDiameter) return 'fits';
    return gap + PRECISION >= Math.max(PRECISION, toolDiameter - 2 * slack) ? 'exact' : 'blocked';
  }

  /**
   * Copper primitives as line segments plus a half width. Filled shapes
   * use half = 0 and keep their contours for the containment test.
   */
  function copperBodies(primitives) {
    const bodies = [];
    const add = (segs, half, fill = null) => {
      if (segs.length === 0) return;
      const b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
      for (const s of segs) {
        b.minX = Math.min(b.minX, s.a.x, s.b.x); b.maxX = Math.max(b.maxX, s.a.x, s.b.x);
        b.minY = Math.min(b.minY, s.a.y, s.b.y); b.maxY = Math.max(b.maxY, s.a.y, s.b.y);
      }
      b.minX -= half; b.minY -= half; b.maxX += half; b.maxY += half;
      bodies.push({ segs, half, fill, bounds: b });
    };
    const chain = (pts, closed) => {
      const segs = [];
      for (let i = 1; i < pts.length; i++) segs.push({ a: pts[i - 1], b: pts[i] });
      if (closed && pts.length > 2) segs.push({ a: pts[pts.length - 1], b: pts[0] });
      return segs;
    };

    for (const prim of primitives) {
      if (!prim) continue;
      const props = prim.properties || {};
      if (props.polarity === 'clear') continue;
      const isStroke = (props.stroke && !props.fill) || props.isTrace;
      const half = isStroke && props.strokeWidth > 0 ? props.strokeWidth / 2 : 0;

      if (prim.type === 'circle' && prim.center && prim.radius > 0) {
        add([{ a: prim.center, b: prim.center }], prim.radius + half);
      } else if (prim.type === 'arc' && prim.center && prim.radius > 0 && half > 0) {
        const sweep = GeometryTessellation.sweepOf(prim);
        const n = GeometryTessellation.arcSegmentsFor(prim.radius, sweep);
        const pts = [];
        for (let i = 0; i <= n; i++) {
          const t = prim.startAngle + sweep * i / n;
          pts.push({
            x: prim.center.x + prim.radius * Math.cos(t),
            y: prim.center.y + prim.radius * Math.sin(t)
          });
        }
        add(chain(pts, false), half);
      } else if (prim.type === 'path' && half > 0) {
        for (const c of prim.contours || []) {
          const dense = GeometryTessellation.contourArcsToPath(c);
          add(chain(dense.points || [], prim.closed !== false), half);
        }
      } else {
        const path = prim.type === 'path' ? prim : GeometryUtils.primitiveToPath(prim);
        const fill = (path?.contours || [])
          .map(c => GeometryTessellation.contourArcsToPath(c).points)
          .filter(pts => pts?.length >= 3);
        add(fill.flatMap(pts => chain(pts, true)), 0, fill);
      }
    }
    return bodies;
  }

  function boxSeparation(a, b) {
    const dx = Math.max(0, Math.max(a.minX - b.maxX, b.minX - a.maxX));
    const dy = Math.max(0, Math.max(a.minY - b.maxY, b.minY - a.maxY));
    if (dx === 0 && dy === 0) return 0;
    if (dx === 0) return dy;
    if (dy === 0) return dx;
    return Math.hypot(dx, dy);
  }

  /** Edge-to-edge gap; 0 when they touch, Infinity when beyond `limit`. */
  function bodyGap(a, b, limit = Infinity) {
    for (const [outer, inner] of [[a, b], [b, a]]) {
      if (!outer.fill) continue;
      const p = inner.segs[0].a;
      if (outer.fill.reduce((odd, ring) => odd !== GeometryUtils.pointInPolygon(p, ring), false)) return 0;
    }

    // Only segments near the other body's box can set the minimum.
    const near = (body, box) => {
      const r = limit + body.half;
      return body.segs.filter(s =>
        Math.max(s.a.x, s.b.x) >= box.minX - r && Math.min(s.a.x, s.b.x) <= box.maxX + r &&
        Math.max(s.a.y, s.b.y) >= box.minY - r && Math.min(s.a.y, s.b.y) <= box.maxY + r);
    };
    const segsA = near(a, b.bounds), segsB = near(b, a.bounds);
    const side = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
    const touch = a.half + b.half;
    let minSq = Infinity;
    for (const s of segsA) {
      for (const t of segsB) {
        if (side(s.a, s.b, t.a) * side(s.a, s.b, t.b) < 0 &&
          side(t.a, t.b, s.a) * side(t.a, t.b, s.b) < 0) return 0;
        minSq = Math.min(minSq,
          GeometryUtils.getSqDistToSegment(s.a, t.a, t.b), GeometryUtils.getSqDistToSegment(s.b, t.a, t.b),
          GeometryUtils.getSqDistToSegment(t.a, s.a, s.b), GeometryUtils.getSqDistToSegment(t.b, s.a, s.b));
      }
      if (minSq <= touch * touch) return 0;
    }
    return Math.max(0, Math.sqrt(minSq) - touch);
  }

  ROOT.IsolationToolFit = {
    /**
     * Measures the clearance between separate copper islands and scores each channel against the
     * tool. Primitives that touch belong to one island.
     * @param {Array} primitives
     * @param {number} toolDiameter
     * @returns {{toolDiameter: number, sampled: number, fits: number, exact: number, blocked: number,
     *  minGap: ?number, verdict: string}} verdict: ok | tight | blocked | unknown
     */
    analyze(primitives, toolDiameter, opts = {}) {
      const slack = opts.slack ?? ROOT.CAMConfig.defaults.geometry.offsetting.isolationOffsetSlack;
      const maxConsider = opts.maxGap ?? (toolDiameter > 0 ? toolDiameter * 4 : 2);
      const empty = {
        toolDiameter: toolDiameter || 0,
        slack,
        sampled: 0,
        fits: 0,
        exact: 0,
        blocked: 0,
        minGap: null,
        verdict: 'unknown'
      };
      if (!primitives?.length || !(toolDiameter > 0)) return empty;

      const bodies = copperBodies(primitives);
      if (bodies.length < 2) return { ...empty, verdict: 'ok' };

      const cell = Math.max(maxConsider, 2);
      const grid = new Map();
      bodies.forEach((body, i) => {
        // Grown by half the search range so two bodies within range
        // always share at least one cell.
        const b = body.bounds, m = maxConsider / 2;
        for (let ix = Math.floor((b.minX - m) / cell); ix <= Math.floor((b.maxX + m) / cell); ix++) {
          for (let iy = Math.floor((b.minY - m) / cell); iy <= Math.floor((b.maxY + m) / cell); iy++) {
            const k = ix + ',' + iy;
            const bucket = grid.get(k);
            if (bucket) bucket.push(i);
            else grid.set(k, [i]);
          }
        }
      });

      // A trace touching its own pad is one piece of copper, not a
      // channel. Measure every close pair, merge the touching ones into
      // islands, then score only the gaps BETWEEN islands.
      const seen = new Set();
      const islands = islandSets(bodies.length);
      const gaps = [];
      for (const bucket of grid.values()) {
        for (let a = 0; a < bucket.length; a++) {
          for (let b = a + 1; b < bucket.length; b++) {
            const i = bucket[a], j = bucket[b];
            const id = i * bodies.length + j;
            if (seen.has(id)) continue;
            seen.add(id);
            if (boxSeparation(bodies[i].bounds, bodies[j].bounds) > maxConsider) continue;
            const gap = bodyGap(bodies[i], bodies[j], maxConsider);
            if (gap <= PRECISION) islands.union(i, j);
            else if (gap <= maxConsider) gaps.push([i, j, gap]);
          }
        }
      }

      // Narrowest gap per pair of neighbouring islands = one channel.
      const channels = new Map();
      for (const [i, j, gap] of gaps) {
        const a = islands.find(i), b = islands.find(j);
        if (a === b) continue;
        const k = Math.min(a, b) + ':' + Math.max(a, b);
        if (!(channels.get(k) <= gap)) channels.set(k, gap);
      }

      let fits = 0, exact = 0, blocked = 0, minGap = Infinity;
      const sampled = channels.size;
      for (const gap of channels.values()) {
        if (gap < minGap) minGap = gap;
        const fit = describe(gap, toolDiameter, slack);
        if (fit === 'fits') fits++;
        else if (fit === 'exact') exact++;
        else blocked++;
      }

      let verdict = 'ok';
      if (blocked > 0) verdict = 'blocked';
      else if (exact > 0) verdict = 'tight';
      else if (sampled === 0) verdict = 'unknown';

      return {
        toolDiameter,
        slack,
        sampled,
        fits,
        exact,
        blocked,
        minGap: Number.isFinite(minGap) ? minGap : null,
        verdict
      };
    }
  };
})();
