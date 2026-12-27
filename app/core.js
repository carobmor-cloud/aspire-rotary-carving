// Calculation engine. All lengths mm. u = along the rotary, v = across, w = up; v=w=0 is the rotation centre.
// Indexing by angle a turns the part so its +v side comes up.
const CORE = (() => {
const NONE = -1e9, { floor, ceil, sqrt, abs, min, max, hypot, PI } = Math;

function readSTL(buf) {
  const dv = new DataView(buf), size = buf.byteLength;
  const head = new TextDecoder('latin1').decode(new Uint8Array(buf, 0, min(size, 5))).toLowerCase();
  const n = size >= 84 ? dv.getUint32(80, true) : 0;
  let t;
  if (n > 0 && size >= 84 + 50*n && (size === 84 + 50*n || head !== 'solid')) {
    t = new Float32Array(9*n);
    for (let i = 0, k = 0; i < n; i++) for (let j = 0; j < 9; j++) t[k++] = dv.getFloat32(84 + 50*i + 12 + 4*j, true);
  } else {
    const a = [], re = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/gi, CH = 1 << 24; let rest = '';
    const dec = new TextDecoder('latin1');
    for (let o = 0; o < size; o += CH) {
      const s = rest + dec.decode(new Uint8Array(buf, o, min(CH, size-o))); let m, last = 0; re.lastIndex = 0;
      const stop = o + CH < size ? s.lastIndexOf('\n') : s.length, part = s.slice(0, stop);
      while ((m = re.exec(part))) { a.push(+m[1], +m[2], +m[3]); last = re.lastIndex; }
      rest = s.slice(stop);
    }
    t = Float32Array.from(a);
  }
  if (!t.length || t.length % 9) throw Error('No triangles were found. Is this really an STL file?');
  for (let i = 0; i < t.length; i++) if (!isFinite(t[i])) throw Error('The STL file contains invalid coordinates.');
  return t;
}
function bounds(t) {
  const b = [1/0,1/0,1/0,-1/0,-1/0,-1/0];
  for (let i = 0; i < t.length; i += 3) for (let k = 0; k < 3; k++) { const c = t[i+k]; if (c < b[k]) b[k] = c; if (c > b[k+3]) b[k+3] = c; }
  return b;
}
function placeModel(t, o) {
  const ia = o.axis, ib = (ia+1)%3, ic = (ia+2)%3, s = o.scale, r = o.roll*PI/180, cr = Math.cos(r), sr = Math.sin(r), sg = o.flip ? -1 : 1;
  const p = new Float32Array(t.length);
  for (let i = 0; i < t.length; i += 3) { const v = t[i+ib]*s*sg, w = t[i+ic]*s; p[i] = t[i+ia]*s*sg; p[i+1] = v*cr - w*sr; p[i+2] = v*sr + w*cr; }
  const b = bounds(p), du = o.offset - b[0]; let dv = o.dv||0, dw = o.dw||0;
  if (o.centre) { dv -= (b[1]+b[4])/2; dw -= (b[2]+b[5])/2; }
  let q = 0;
  for (let i = 0; i < p.length; i += 3) { p[i] += du; const v = p[i+1] += dv, w = p[i+2] += dw; q = max(q, v*v + w*w); }
  return { p, u0: b[0]+du, u1: b[3]+du, radius: sqrt(q), dv: b[4]-b[1], dw: b[5]-b[2] };
}
function supportContact(p, u, radius) {
  const pts = [];
  for (let ring = 0; ring < 3; ring++) for (let i = 1, k = ring ? 8 : 1; i <= k; i++) {
    const a = (i+0.137)*2*PI/k, r = radius*ring/2.2; pts.push([r*Math.cos(a)+1.7e-5, r*Math.sin(a), 0]); }
  u += 1.3e-5;
  for (let i = 0; i < p.length; i += 9) {
    const u1 = p[i], u2 = p[i+3], u3 = p[i+6];
    if ((u1 > u && u2 > u && u3 > u) || (u1 < u && u2 < u && u3 < u)) continue;
    const v1 = p[i+1], v2 = p[i+4], v3 = p[i+7], d = (u2-u1)*(v3-v1) - (u3-u1)*(v2-v1); if (!d) continue;
    for (const q of pts) {
      const a = ((u-u1)*(v3-v1) - (u3-u1)*(q[0]-v1))/d, b = ((u2-u1)*(q[0]-v1) - (u-u1)*(v2-v1))/d;
      if (a >= 0 && b >= 0 && a+b <= 1 && p[i+2] + a*(p[i+5]-p[i+2]) + b*(p[i+8]-p[i+2]) > q[1]) q[2] ^= 1;
    }
  }
  return pts.reduce((s, q) => s + q[2], 0)/pts.length;
}

// cutter surface height above its tip at distance d
function profile(t, grow = 0) {
  const rf = t.flat, rc = t.corner + grow, R = t.radius + grow; let dt = Infinity, ht = 0, sl = 0;
  if (t.taper > 0.001) { dt = rf + rc*Math.cos(t.taper); ht = rc - rc*Math.sin(t.taper); sl = 1/Math.tan(t.taper); }
  return d => { let h; if (d <= rf) h = 0; else if (d > dt) h = ht + (d-dt)*sl; else { const e = min(d-rf, rc); h = rc - sqrt(rc*rc - e*e); } return h - grow; };
}
function stockTop(st, a) {
  if (st.shape === 'round') { const r = st.size/2; return v => r*r - v*v >= 0 ? sqrt(r*r - v*v) : NONE; }
  const h = st.size/2, c = Math.cos(a), s = Math.sin(a);
  return v => {
    let lo = -Infinity, hi = Infinity;
    for (const [k, b] of [[s, v*c], [c, -v*s]]) {
      if (abs(k) < 1e-9) { if (abs(b) > h + 1e-6) return NONE; continue; }
      const p = (h-b)/k, q = (-h-b)/k; hi = min(hi, max(p, q)); lo = max(lo, min(p, q));
    }
    return hi >= lo ? hi : NONE;
  };
}
const swingOf = st => st.shape === 'round' ? st.size/2 : st.size/Math.SQRT2;

function heightMap(p, a, g, sup) {
  const { nu, nv, cell, u0, v0 } = g, H = new Float32Array(nu*nv).fill(NONE), ca = Math.cos(a), sa = Math.sin(a), inv = 1/cell, tol = 1e-7;
  for (let i = 0; i < p.length; i += 9) {
    let x1 = (p[i]-u0)*inv, x2 = (p[i+3]-u0)*inv, x3 = (p[i+6]-u0)*inv;
    const a1 = p[i+1], b1 = p[i+2], a2 = p[i+4], b2 = p[i+5], a3 = p[i+7], b3 = p[i+8];
    let y1 = (a1*ca-b1*sa-v0)*inv, y2 = (a2*ca-b2*sa-v0)*inv, y3 = (a3*ca-b3*sa-v0)*inv, z1 = a1*sa+b1*ca, z2 = a2*sa+b2*ca, z3 = a3*sa+b3*ca, q;
    if (y1 > y2) { q=x1;x1=x2;x2=q; q=y1;y1=y2;y2=q; q=z1;z1=z2;z2=q; }
    if (y2 > y3) { q=x2;x2=x3;x3=q; q=y2;y2=y3;y3=q; q=z2;z2=z3;z3=q; }
    if (y1 > y2) { q=x1;x1=x2;x2=q; q=y1;y1=y2;y2=q; q=z1;z1=z2;z2=q; }
    const j0 = max(0, ceil(y1-tol)), j1 = min(nv-1, floor(y3+tol)), zmin = min(z1,z2,z3), zmax = max(z1,z2,z3);
    for (let j = j0; j <= j1; j++) {
      let f = y3 > y1 ? (j-y1)/(y3-y1) : 0; f = f < 0 ? 0 : f > 1 ? 1 : f;
      let xa = x1+f*(x3-x1), za = z1+f*(z3-z1), xb, zb;
      if (j < y2 || y3 <= y2) { f = y2 > y1 ? (j-y1)/(y2-y1) : 1; f = f < 0 ? 0 : f > 1 ? 1 : f; xb = x1+f*(x2-x1); zb = z1+f*(z2-z1); }
      else { f = (j-y2)/(y3-y2); f = f < 0 ? 0 : f > 1 ? 1 : f; xb = x2+f*(x3-x2); zb = z2+f*(z3-z2); }
      if (xa > xb) { q=xa;xa=xb;xb=q; q=za;za=zb;zb=q; }
      const i0 = max(0, ceil(xa-tol)), i1 = min(nu-1, floor(xb+tol));
      if (i0 > i1) continue;
      const k = xb-xa > 1e-12 ? (zb-za)/(xb-xa) : 0; let z = za + (i0-xa)*k, idx = j*nu+i0;
      for (let c = i0; c <= i1; c++, idx++, z += k) { const zz = z > zmax ? zmax : z < zmin ? zmin : z; if (zz > H[idx]) H[idx] = zz; }
    }
  }
  // support posts: sup = [start, far end], each { radius, edge }
  if (sup) sup.forEach((q, end) => {
    if (!(q.radius > 0)) return;
    for (let j = 0; j < nv; j++) {
      const v = v0+j*cell, r = q.radius*q.radius - v*v; if (r <= 0) continue; const h = sqrt(r);
      for (let i = 0; i < nu; i++) { const u = u0+i*cell; if ((end ? u > q.edge : u < q.edge) && h > H[j*nu+i]) H[j*nu+i] = h; }
    }
  });
  return H;
}

// posts reach a little into the model so they hold it even where its end is rounded
function posts(m, radii) {
  return radii.map((radius, end) => { const o = min(max(1, radius/2), 5, (m.u1-m.u0)/3); return { radius, depth: o, edge: end ? m.u1-o : m.u0+o }; });
}

function tipMap(H, g, tool, leave, r, progress) {
  const { nu, nv, cell } = g, prof = profile(tool, leave), reach = tool.radius + leave, n = floor(reach/cell), list = [];
  for (let dj = -n; dj <= n; dj++) for (let di = -n; di <= n; di++) { const d = cell*sqrt(di*di+dj*dj); if (d <= reach + 1e-9) list.push([prof(d), dj*nu+di, di*di+dj*dj]); }
  list.sort((a, b) => a[0]-b[0] || a[2]-b[2] || a[1]-b[1]);
  const np = list.length, P = Float64Array.from(list, q => q[0]), O = Int32Array.from(list, q => q[1]);
  const B = 8, tu = ceil(nu/B), tv = ceil(nv/B), tile = new Float64Array(tu*tv).fill(NONE);
  for (let j = 0; j < nv; j++) { const tj = (j>>3)*tu; for (let i = 0; i < nu; i++) { const h = H[j*nu+i], k = tj+(i>>3); if (h > tile[k]) tile[k] = h; } }
  const i0 = max(n, ceil((r.uStart-g.u0)/cell - 1e-6)), i1 = min(nu-1-n, floor((r.uEnd-g.u0)/cell + 1e-6));
  const mid = floor(-g.v0/cell + 0.5), half = ceil(r.vMax/(r.step*cell)), rows = 2*half+1, cols = floor((i1-i0)/r.skip)+1;
  const map = { rows, cols, u0: g.u0+i0*cell, du: r.skip*cell, v0: g.v0+(mid-half*r.step)*cell, dv: r.step*cell, T: new Float32Array(rows*cols) };
  const col = new Float64Array(tu);
  for (let row = 0; row < rows; row++) {
    const j = mid+(row-half)*r.step, ta = max(0, floor((j-n)/B)), tb = min(tv-1, floor((j+n)/B));
    for (let c = 0; c < tu; c++) { let m = NONE; for (let q = ta; q <= tb; q++) { const h = tile[q*tu+c]; if (h > m) m = h; } col[c] = m; }
    for (let c = 0; c < cols; c++) {
      const i = i0+c*r.skip; let wm = NONE;
      for (let q = max(0, floor((i-n)/B)), e = min(tu-1, floor((i+n)/B)); q <= e; q++) if (col[q] > wm) wm = col[q];
      let best = r.wmin; const idx = j*nu+i;
      for (let k = 0; k < np; k++) { const pk = P[k]; if (wm-pk <= best) break; const h = H[idx+O[k]]-pk; if (h > best) best = h; }
      map.T[row*cols+c] = best;
    }
    if (progress && (row & 15) === 0) progress(row/rows);
  }
  return map;
}

function simplify(us, ws, tol) {
  const n = us.length; if (n < 3) return [us, ws];
  const ru = [us[0]], rw = [ws[0]]; let a = 0, lo = -Infinity, hi = Infinity;
  for (let i = 1; i < n; i++) {
    let d = abs(us[i]-us[a]); const s = (ws[i]-ws[a])/d;
    if (s < lo || s > hi) { a = i-1; ru.push(us[a]); rw.push(ws[a]); lo = -Infinity; hi = Infinity; d = abs(us[i]-us[a]); }
    lo = max(lo, (ws[i]-ws[a]-tol)/d); hi = min(hi, (ws[i]-ws[a]+tol)/d);
  }
  ru.push(us[n-1]); rw.push(ws[n-1]); return [ru, rw];
}
class Builder {
  constructor(map, lift, gap) { Object.assign(this, { map, lift, gap, passes: [], last: null }); }
  add(row, ca, cb, rev, height, entry, tol) {
    const m = this.map; let us = [], ws = []; const s = rev ? cb : ca, e = rev ? ca : cb, d = rev ? -1 : 1;
    for (let c = s; rev ? c >= e : c <= e; c += d) { us.push(m.u0+c*m.du); ws.push(height(row, c)); }
    [us, ws] = simplify(us, ws, tol);
    const v = m.v0+row*m.dv, L = this.last; let p, k = 0;
    if (L && L.row === row-1 && abs(L.col-s)*m.du <= 2.5*m.dv) {
      let top = -Infinity; for (let c = min(L.col, s); c <= max(L.col, s); c++) top = max(top, height(row-1, c), height(row, c));
      top += this.lift; p = this.passes[this.passes.length-1].pts; const n = p.length;
      if (top > p[n-1]+1e-6) p.push(p[n-3], p[n-2], top);
      const z = max(top, ws[0]); p.push(us[0], v, z); if (z <= ws[0]+1e-6) k = 1;
    } else { this.passes.push({ clear: max(entry(row, s), ws[0])+this.gap, pts: p = [] }); }
    for (; k < us.length; k++) p.push(us[k], v, ws[k]);
    this.last = { row, col: e };
  }
}
function runs(n, need, join) {
  const out = []; let a = -1, b = -1;
  for (let c = 0; c < n; c++) if (need(c)) { if (a >= 0 && c-b > join) { out.push([a, b]); a = -1; } if (a < 0) a = c; b = c; }
  if (a >= 0) out.push([a, b]); return out;
}
function roughPasses(map, tool, top_v, top, wmin, stepdown, gap, tol) {
  const prof = profile(tool), { rows, cols, T } = map, touch = [];
  for (let r = 0; r < rows; r++) { const v = map.v0+r*map.dv; let best = NONE;
    for (let k = -40; k <= 40; k++) { const d = tool.radius*k/40, s = top_v(v+d); if (s > NONE) best = max(best, s-prof(abs(d))); } touch.push(best); }
  const B = new Builder(map, prof(min(tool.radius, map.dv/2)), gap), levels = max(1, ceil((top-wmin)/stepdown - 1e-6)), dz = (top-wmin)/levels, join = ceil(3*tool.radius/map.du);
  let prev = Infinity;
  for (let k = 1; k <= levels; k++) {
    const level = k === levels ? wmin : top-k*dz; let flip = false; B.last = null;
    const height = (r, c) => max(T[r*cols+c], level), entry = (r, c) => min(max(T[r*cols+c], prev), touch[r]);
    for (let r = 0; r < rows; r++) {
      const tr = touch[r]; if (!(tr > level)) continue;
      const list = runs(cols, c => { const t = T[r*cols+c]; return max(t, level) < min(max(t, prev), tr)-0.01; }, join);
      if (flip) list.reverse();
      for (const [a, b] of list) B.add(r, max(0, a-1), min(cols-1, b+1), flip, height, entry, tol);
      if (list.length) flip = !flip;
    }
    prev = level;
  }
  return B.passes;
}
function finishPasses(map, tool, rm, stock_max, wmin, gap, tol) {
  const prof = profile(tool), { rows, cols, T } = map, B = new Builder(map, prof(min(tool.radius, map.dv/2)), gap), R = tool.radius;
  const height = (r, c) => T[r*cols+c];
  const entry = (r, c) => {
    if (!rm) return stock_max;
    const u = map.u0+c*map.du, v = map.v0+r*map.dv; let best = wmin;
    for (let q = max(0, floor((v-R-rm.v0)/rm.dv)), e = min(rm.rows-1, ceil((v+R-rm.v0)/rm.dv)); q <= e; q++)
      for (let k = max(0, floor((u-R-rm.u0)/rm.du)), f = min(rm.cols-1, ceil((u+R-rm.u0)/rm.du)); k <= f; k++) { const h = rm.T[q*rm.cols+k]; if (h > best) best = h; }
    return min(best, stock_max);
  };
  let flip = false; const join = ceil(2*R/map.du);
  for (let r = 0; r < rows; r++) {
    const list = runs(cols, c => T[r*cols+c] > wmin+0.006, join); if (flip) list.reverse();
    for (const [a, b] of list) B.add(r, max(0, a-1), min(cols-1, b+1), flip, height, entry, tol);
    if (list.length) flip = !flip;
  }
  return B.passes;
}

// ------------------------------------------------------------ continuous rotation
// The cutter stays over the axis (v = 0) and the part turns. For many angles around the part:
// the lowest the tip may go at every position along it. rows = angles, cols = along the part.
function polarMap(m, tool, leave, o, progress) {         // o: cell, uStart, uEnd, count, sup, past
  const cell = o.cell, reach = tool.radius+leave, n = ceil(reach/cell)+1, nv = 2*n+1, N = o.count, prof = profile(tool, leave);
  const g = { cell, u0: o.uStart-(n+1)*cell, v0: -n*cell, nv }; g.nu = ceil((o.uEnd-g.u0)/cell)+n+2;
  const list = [];
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const d = cell*sqrt(i*i+j*j); if (d <= reach+1e-9) list.push([prof(d), (j+n)*g.nu+i]); }
  list.sort((a, b) => a[0]-b[0] || a[1]-b[1]);
  const np = list.length, P = Float64Array.from(list, q => q[0]), O = Int32Array.from(list, q => q[1]);
  const c0 = n+1, cols = floor((o.uEnd-o.uStart)/cell+1e-6)+1, low = -m.radius-1, top = new Float64Array(g.nu);
  const [k0, k1] = o.rows || [0, N], T = new Float32Array((k1-k0)*cols), miss = new Uint8Array((k1-k0)*cols);
  for (let k = k0; k < k1; k++) {
    const H = heightMap(m.p, 2*PI*k/N, g, o.sup);
    for (let i = 0; i < g.nu; i++) { let h = NONE; for (let j = 0; j < nv; j++) { const q = H[j*g.nu+i]; if (q > h) h = q; } top[i] = h; }
    for (let c = 0; c < cols; c++) {
      const i = c0+c; let wm = NONE; for (let q = i-n; q <= i+n; q++) if (top[q] > wm) wm = top[q];
      let best = low;
      for (let q = 0; q < np; q++) { if (wm-P[q] <= best) break; const h = H[i+O[q]]-P[q]; if (h > best) best = h; }
      if (best <= low) { best = -o.past; miss[(k-k0)*cols+c] = 1; }          // nothing of the part here: just past the axis
      T[(k-k0)*cols+c] = best;
    }
    if (progress && (k & 7) === 0) progress((k-k0)/(k1-k0));
  }
  return { polar: true, rows: N, cols, u0: o.uStart, du: cell, T, miss, part: o.rows };
}
// height (along the tool) at which it first touches the raw stock, for each angle
function polarTouch(st, tool, N) {
  const prof = profile(tool), out = [];
  for (let k = 0; k < N; k++) { const f = stockTop(st, 2*PI*k/N); let b = NONE; for (let i = -40; i <= 40; i++) { const d = tool.radius*i/40, s = f(d); if (s > NONE) b = max(b, s-prof(abs(d))); } out.push(b); }
  return out;
}
// Passes as { clear, pts: [u, degrees, w, ...] }. pattern "lines": along the part, turning a step between lines.
// "spiral": the part keeps turning while the tool creeps along.
function polarPasses(map, tool, o) {   // o: pattern, stepover, stepdown (0 = one finishing pass), touch, swing, entry, gap, tol
  const { rows: N, cols, T, miss } = map, prof = profile(tool), passes = [], deg = 360/N, R = tool.radius;
  let floorW = Infinity, ceilR = 1; for (let i = 0; i < T.length; i++) { if (T[i] < floorW) floorW = T[i]; if (T[i] > ceilR) ceilR = T[i]; }
  const levels = []; let top = NONE; for (const q of o.touch) top = max(top, q);
  if (o.stepdown) { const n = max(1, ceil((top-floorW)/o.stepdown-1e-6)); for (let k = 1; k <= n; k++) levels.push(k === n ? floorW : top-k*(top-floorW)/n); } else levels.push(-Infinity);
  let prev = Infinity, flip = false;
  const target = (r, c, L) => max(T[r*cols+c], L);
  const need = (r, c, L) => o.left ? T[r*cols+c] < o.left[r*cols+c]-0.12 && !miss[r*cols+c] : o.stepdown ? target(r, c, L) < min(max(T[r*cols+c], prev), o.touch[r])-0.01 : !miss[r*cols+c];
  const entry = (r, c) => o.entry ? o.entry(r, c) : min(max(T[r*cols+c], prev), o.touch[r]);
  const add = (pts, r, c) => passes.push({ clear: max(entry(r, c), pts[2])+o.gap, pts });
  for (const L of levels) {
    if (o.pattern === 'lines') {
      const rad = min(ceilR, max(5, L === -Infinity ? ceilR : L+o.stepdown)), step = max(1, floor(o.stepover/(rad*deg*PI/180)+1e-6)), lines = ceil(N/step);
      const lift = prof(min(R, o.stepover/2))+R*Math.sin(min(1.5, step*deg*PI/180)), join = ceil(3*R/map.du); let last = null, back = false;
      for (let q = 0; q < lines; q++) {
        const li = flip ? lines-1-q : q, r = li*step, list = runs(cols, c => need(r, c, L), join); if (back) list.reverse();
        for (const [a, b] of list) {
          const ca = max(0, a-1), cb = min(cols-1, b+1), s = back ? cb : ca, e = back ? ca : cb, us = [], ws = [];
          for (let c = s; back ? c >= e : c <= e; c += back ? -1 : 1) { us.push(map.u0+c*map.du); ws.push(target(r, c, L)); }
          const [ru, rw] = simplify(us, ws, o.tol); let p, k = 0;
          if (last && abs(last.li-li) === 1 && abs(last.c-s)*map.du <= 2.5*o.stepover) {
            // turn to the next line without going up to safe height; every angle in between is cleared
            let h = NONE; for (let x = min(r, last.r); x <= max(r, last.r); x++) for (let c = min(last.c, s); c <= max(last.c, s); c++) h = max(h, target(x, c, L));
            h += R*Math.sin(min(1.5, deg*PI/180))+(step > 1 ? 0 : lift); p = passes[passes.length-1].pts; const n = p.length;
            if (h > p[n-1]+1e-6) p.push(p[n-3], p[n-2], h); const z = max(h, rw[0]); p.push(ru[0], r*deg, z); if (z <= rw[0]+1e-6) k = 1;
          } else { p = []; add([ru[0], r*deg, rw[0]], r, s); p = passes[passes.length-1].pts; k = 1; }
          for (; k < ru.length; k++) p.push(ru[k], r*deg, rw[k]);
          last = { li, r, c: e };
        }
        if (list.length) back = !back;
      }
    } else {
      const span = (cols-1)*map.du, turn = o.stepover/N, mid = ceil(span/turn), total = N+mid+N;       // one full turn at each end
      const at = i => { const c = min(cols-1, max(0, i-N)*turn/map.du), a = floor(c), f = c-a, r = i%N, x = T[r*cols+a], y = a+1 < cols ? T[r*cols+a+1] : x; return [map.u0+c*map.du, r, o.stepdown ? (f > 0 ? max(x, y) : x) : x+f*(y-x), min(cols-1, floor(c+0.5))]; };
      const list = runs(total+1, i => { const q = at(i); return o.left ? need(q[1], q[3], L) : o.stepdown ? max(q[2], L) < min(max(q[2], prev), o.touch[q[1]])-0.01 : !miss[q[1]*cols+q[3]]; }, ceil(N/2)); if (flip) list.reverse();
      for (const [a, b] of list) {
        const ds = [], ws = [], cut = [a, ...[N, N+mid].filter(x => x > a && x < b), b], pts = [];
        for (let s = 0; s+1 < cut.length; s++) { ds.length = ws.length = 0; for (let i = cut[s]; i <= cut[s+1]; i++) { ds.push(i); ws.push(max(at(i)[2], L)); }
          const [d, w] = simplify(ds, ws, o.tol); for (let i = s ? 1 : 0; i < d.length; i++) pts.push([at(d[i])[0], d[i]*deg, w[i]]); }
        if (flip) pts.reverse(); const f = [pts[0]]; for (let i = 1; i < pts.length; i++) { // no more than a third of a turn per move
          const p = pts[i-1], q = pts[i], n = ceil(abs(q[1]-p[1])/120-1e-9); for (let j = 1; j <= n; j++) f.push(p.map((x, z) => x+(q[z]-x)*j/n)); if (!n) f.push(q); }
        const i0 = flip ? b : a, q = at(i0); add(f.flat(), q[1], q[3]);
      }
    }
    flip = !flip; prev = L;
  }
  return passes;
}
// highest material a finishing tool can meet when it comes down at (row, col), after continuous roughing
function polarEntry(rm, fm, tool, stock, touch) {
  const N = rm.rows, R = tool.radius+1, nu = ceil(R/rm.du);
  return (r, c) => {
    const rc = floor((fm.u0+c*fm.du-rm.u0)/rm.du+0.5), r0 = floor(r*N/fm.rows+0.5); let best = NONE;
    for (let k = -(N>>2); k <= N>>2; k++) { const b = 2*PI*k/N, sb = abs(Math.sin(b)), cb = Math.cos(b), row = ((r0+k)%N+N)%N;
      for (let q = max(0, rc-nu); q <= min(rm.cols-1, rc+nu); q++) { const t = rm.T[row*rm.cols+q]; if (t > 0) best = max(best, min(t, sb > 1e-6 ? R/sb : t)*cb); } }
    return min(max(best, fm.T[r*fm.cols+c])+0.5, max(touch[r], fm.T[r*fm.cols+c]));
  };
}

// ------------------------------------------------------------------ clean-up tool
// height of the material left on grid g after a tool ran along a tip map (seen from the same side)
function leftBy(map, tool, g) {
  const H = new Float32Array(g.nu*g.nv).fill(NONE), mid = floor(-g.v0/g.cell+0.5);
  const i0 = Math.round((map.u0-g.u0)/g.cell), sk = Math.round(map.du/g.cell), j0 = Math.round((map.v0-g.v0)/g.cell), st = Math.round(map.dv/g.cell);
  for (let r = 0; r < map.rows; r++) for (let c = 0; c < map.cols; c++) H[(j0+r*st)*g.nu+i0+c*sk] = -map.T[r*map.cols+c];
  const m = tipMap(H, g, tool, 0, { uStart: map.u0, uEnd: map.u0+(map.cols-1)*map.du, vMax: map.rows*map.dv/2, step: 1, skip: 1, wmin: NONE }), out = new Float32Array(g.nu*g.nv).fill(NONE);
  const a = Math.round((m.u0-g.u0)/g.cell), b = Math.round((m.v0-g.v0)/g.cell);
  for (let r = 0; r < m.rows; r++) { const j = b+r; if (j < 0 || j >= g.nv) continue; for (let c = 0; c < m.cols; c++) { const q = m.T[r*m.cols+c]; if (q > NONE) out[j*g.nu+a+c] = -q; } }
  return out;
}
// the same along each line of a continuous map
function polarLeft(map, tool) {
  const { rows, cols, T, du } = map, n = floor(tool.radius/du), p = profile(tool), pr = Array.from({ length: n+1 }, (_, i) => p(i*du)), out = new Float32Array(T.length);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { let b = Infinity; for (let i = -n; i <= n; i++) { const q = c+i; if (q < 0 || q >= cols) continue; const h = T[r*cols+q]+pr[i < 0 ? -i : i]; if (h < b) b = h; } out[r*cols+c] = b; }
  return out;
}
// surface left by continuous passes as a mesh, to look at it from any side
function polarMesh(map, left, u0) {
  const A = min(360, map.rows), sa = map.rows/A, sc = max(1, Math.round(0.4/map.du)), n = floor((map.cols-1)/sc)+1, p = new Float32Array(A*(n-1)*18); let k = 0;
  const pt = (a, c) => { const r = max(0.05, left[Math.round((a%A)*sa)%map.rows*map.cols+min(map.cols-1, c*sc)]), b = 2*PI*a/A; return [map.u0+min(map.cols-1, c*sc)*map.du, r*Math.sin(b), r*Math.cos(b)]; };
  for (let a = 0; a < A; a++) for (let c = 0; c+1 < n; c++) { const q = pt(a, c), w = pt(a+1, c), e = pt(a+1, c+1), d = pt(a, c+1); for (const v of [q, w, e, q, e, d]) { p[k++] = v[0]; p[k++] = v[1]; p[k++] = v[2]; } }
  return p;
}
// passes of a clean-up tool: T = where its tip may go, M = where its tip would first touch what is left
function cleanPasses(map, M, tool, stepdown, gap, tol, least) {
  const { rows, cols, T } = map, prof = profile(tool), B = new Builder(map, prof(min(tool.radius, map.dv/2)), gap), join = ceil(1.5*tool.radius/map.du);
  let top = NONE, low = Infinity; for (let i = 0; i < T.length; i++) if (T[i] < M[i]-least) { if (M[i] > top) top = M[i]; if (T[i] < low) low = T[i]; }
  if (top === NONE) return []; const levels = max(1, ceil((top-low)/stepdown-1e-6)); let prev = Infinity;
  for (let k = 1; k <= levels; k++) {
    const L = k === levels ? low : top-k*(top-low)/levels; let flip = false; B.last = null; const height = (r, c) => max(T[r*cols+c], L), entry = (r, c) => min(max(T[r*cols+c], prev), max(M[r*cols+c], T[r*cols+c]));
    for (let r = 0; r < rows; r++) { const list = runs(cols, c => { const i = r*cols+c; return max(T[i], L) < min(max(T[i], prev), M[i])-(L <= T[i] ? least : 0.05) && T[i] < M[i]-least; }, join); if (flip) list.reverse();
      for (const [a, b] of list) B.add(r, max(0, a-1), min(cols-1, b+1), flip, height, entry, tol); if (list.length) flip = !flip; }
    prev = L;
  }
  return B.passes;
}
// clean-up from one side. before: { map, tool } of the finishing pass on this side, or { mesh } left by continuous passes
function cleanSide(job, deg, before, progress) {
  const c = job.clean, m = job.model, a = deg*PI/180, q = plan({ ...job, finish: { ...(job.finish||job.rough), stepover: c.stepover } }), g = q.g, wmin = -job.past;
  const H = heightMap(m.p, a, g, posts(m, job.support)); let left;
  if (before.mesh) { left = heightMap(before.mesh, a, g); }
  else { const f = job.finish, st = max(1, floor(f.stepover/g.cell+0.5)); left = leftBy(tipMap(H, g, f.tool, 0, { uStart: q.fu0, uEnd: q.fu1, vMax: m.radius+f.tool.radius+g.cell, step: st, skip: 1, wmin }), f.tool, g); }
  const R = c.tool.radius, r = { uStart: max(q.fu0, m.u0-R-g.cell), uEnd: min(q.fu1, m.u1+R+g.cell), vMax: m.radius+R, step: max(1, floor(c.stepover/g.cell+0.5)), skip: 1 };
  const T = tipMap(H, g, c.tool, 0, { ...r, wmin }, progress), M = tipMap(left, g, c.tool, 0, { ...r, wmin: NONE });
  return cleanPasses(T, M.T, c.tool, c.stepdown, job.clearance, job.tol||0.005, 0.12);
}

// job: model (placeModel result), stock, angles, past, support [start radius, far radius], rough/finish {tool, stepover, stepdown, leave}, cell, clearance
function plan(job) {
  const { model: m, rough: ro, finish: fi } = job, step = (fi||ro).stepover, cell = step/max(1, ceil(step/job.cell - 1e-9));
  const Rr = max(ro ? ro.tool.radius : 0, job.part ? job.part.tool.radius : 0), Rf = fi ? fi.tool.radius : 0, leave = ro ? ro.leave : 0, swing = swingOf(job.stock);
  const end = ro ? max(Rr, 2*Rf-Rr)+leave+1 : Rf+2*cell, ru0 = m.u0-end, ru1 = m.u1+end, fu0 = m.u0-Rf-2*cell, fu1 = m.u1+Rf+2*cell;
  const reach = max(Rr+leave, Rf)+2*cell, vmax = max(swing, m.radius)+Rr;
  let vg = max(vmax, m.radius+Rf)+reach+4*cell*max(1, ceil(step/cell)); if (ro) vg += ro.stepover;
  const g = { cell, u0: min(ru0, fu0)-reach }; g.nu = ceil((max(ru1, fu1)+reach-g.u0)/cell)+1;
  const hv = ceil(vg/cell); g.v0 = -hv*cell; g.nv = 2*hv+1;
  return { g, cell, swing, ru0, ru1, fu0, fu1, vmax };
}
function calculate(job, progress = () => {}) {
  const m = job.model, ro = job.rough && !job.rough.method ? job.rough : null, fi = job.finish && !job.finish.method ? job.finish : null, q = plan(job), { g, cell, swing } = q, wmin = -job.past, leave = ro ? ro.leave : 0;
  const sup = posts(m, job.support);
  const out = { rough: [], finish: [], wmin, cell, swing, top: 0, sup }, n = job.angles.length;
  if (ro || fi) job.angles.forEach((deg, k) => {
    const a = deg*PI/180, rep = (x, y, t) => f => progress((k+x+(y-x)*f)/n, t+' at '+deg+'\u00b0');
    rep(0, 0, 'Measuring the model')(0);
    const H = heightMap(m.p, a, g, sup), tv = stockTop(job.stock, a);
    const top = job.stock.shape === 'square' ? job.stock.size/2*(abs(Math.cos(a))+abs(Math.sin(a))) : swing;
    let rm = null;
    if (ro) {
      rm = tipMap(H, g, ro.tool, leave, { uStart: q.ru0, uEnd: q.ru1, vMax: q.vmax, step: max(1, floor(ro.stepover/cell+1e-6)), skip: max(1, floor(0.4*leave/cell)), wmin }, rep(0.1, fi ? 0.4 : 0.9, 'Roughing'));
      out.rough.push(roughPasses(rm, ro.tool, tv, top, wmin, ro.stepdown, job.clearance, 0.02));
    }
    if (fi) {
      const fm = tipMap(H, g, fi.tool, 0, { uStart: q.fu0, uEnd: q.fu1, vMax: m.radius+fi.tool.radius+cell, step: floor(fi.stepover/cell+0.5), skip: 1, wmin }, rep(ro ? 0.45 : 0.1, 0.95, 'Finishing'));
      out.finish.push(finishPasses(fm, fi.tool, rm, job.rough && !ro ? swing : top, wmin, job.clearance, job.tol || 0.005));
    }
    out.top = max(out.top, top);
  });
  return out;
}

// continuous part: how finely to turn, and one share of the angles (for one processor core)
function polarPlan(job) {
  const q = plan(job), R = max(job.model.radius, 5); let cell = q.cell, N = 8*ceil(min(1440, max(240, 2*PI*R/max(0.3, 3*job.cell)))/8);
  const long = max(q.ru1, q.fu1)-min(q.ru0, q.fu0); while (N*long/cell > 5e6) if (N > 720) N = max(720, 8*ceil(N/10)); else cell *= 1.2;      // keeps memory in check on long parts
  return { ...q, cell, N, stage: s => ({ cell, count: N, past: job.past, sup: posts(job.model, job.support), uStart: s === 'rough' ? q.ru0 : q.fu0, uEnd: s === 'rough' ? q.ru1 : q.fu1 }) };
}
function polarShare(job, stage, from, to, progress) {
  const s = job[stage]; return polarMap(job.model, s.tool, stage === 'rough' ? s.leave : 0, { ...polarPlan(job).stage(stage), rows: [from, to] }, progress);
}
function polarJoin(list) {
  const a = list[0], T = new Float32Array(a.rows*a.cols), miss = new Uint8Array(a.rows*a.cols);
  for (const m of list) { T.set(m.T, m.part[0]*m.cols); miss.set(m.miss, m.part[0]*m.cols); m.T = m.miss = null; }
  return { ...a, T, miss };
}
// adds the continuous stages to a result, from their maps { rough, finish, clean }
function addPolar(r, job, maps) {
  const swing = swingOf(job.stock); r.swing = swing; r.top = max(r.top||0, swing); r.sup = posts(job.model, job.support); r.cell = r.cell||polarPlan(job).cell; if (r.wmin === undefined) r.wmin = -job.past;
  for (const s of ['rough', 'finish', 'clean']) if (maps[s]) {
    const j = job[s], m = maps[s], touch = polarTouch(job.stock, j.tool, m.rows); for (let i = 0; i < m.T.length; i++) if (m.T[i] < r.wmin) r.wmin = m.T[i];
    let entry = null, left = null;
    if (s === 'clean') {
      const f = maps.finish, h = { ...f, T: polarLeft(f, job.finish.tool) }, n = floor(j.tool.radius/m.du), p = profile(j.tool), sh = Math.round((m.u0-f.u0)/m.du); left = new Float32Array(m.T.length);
      for (let a = 0; a < m.rows; a++) for (let c = 0; c < m.cols; c++) { let b = NONE; for (let i = -n; i <= n; i++) { const q = c+i+sh; if (q >= 0 && q < f.cols) b = max(b, h.T[a*f.cols+q]-p(abs(i)*m.du)); } left[a*m.cols+c] = b; }
      entry = polarEntry(h, m, j.tool, job.stock, touch);
    } else if (s === 'finish') entry = maps.rough ? polarEntry(maps.rough, m, j.tool, job.stock, touch) : (a, c) => max(touch[a], m.T[a*m.cols+c]);
    r[s] = polarPasses(m, j.tool, { pattern: j.method, stepover: j.stepover, stepdown: s === 'rough' ? j.stepdown : 0, touch, entry, left, gap: job.clearance, tol: s === 'rough' ? 0.02 : job.tol||0.005 });
  }
  return r;
}
// thin the posts beside the part, turning, so the part can be sawn or twisted off. far end first: the chuck end drives the part
function partPasses(job, sup) {
  const q = job.part, m = job.model, R = q.tool.radius, out = [], swing = swingOf(job.stock);
  for (const end of [1, 0]) { const from = sup[end].radius, to = q.radius; if (!(from > to+0.05)) continue;
    const u = end ? m.u1+R+0.2 : m.u0-R-0.2, n = max(1, ceil((from+1-to)/q.stepdown)), pts = [u, 0, from+1]; for (let k = 1; k <= n; k++) for (let a = 1; a <= 4; a++) pts.push(u, (k-1)*360+a*90, from+1-(from+1-to)*(k-1+a/4)/n);
    for (let a = 1; a <= 4; a++) pts.push(u, n*360+a*90, to); out.push({ clear: min(swing+1, from+3), pts }); }
  return out;
}

// last step, off the page's own thread: join the shares, make the paths, write the G-code
function assemble(job, opt, planar, shares, clean) {
  const r = planar.length ? combine(planar) : { rough: [], finish: [] }, maps = {};
  for (const s of ['rough', 'finish', 'clean']) if (shares[s]) maps[s] = polarJoin(shares[s]);
  if (maps.rough || maps.finish) addPolar(r, job, maps);
  if (clean && clean.length) r.clean = clean;
  return program(job, opt, null, r);
}
// what continuous finishing left, as a mesh for clean-up from the sides
function leftMesh(job, share) { const m = polarJoin(share); return polarMesh(m, polarLeft(m, job.finish.tool)); }

// put the results of single-side calculations back together
function combine(list) {
  const r = { ...list[0], rough: list.flatMap(q => q.rough), finish: list.flatMap(q => q.finish) };
  r.top = max(...list.map(q => q.top)); return r;
}

// ---- simulation: height map of what is left, for one side. G = { NU, NV, cell, vext }
class Carver {
  constructor(G, H) {
    this.G = G; this.H = H; this.tu = ceil(G.NU/16); this.tv = ceil(G.NV/16);
    this.top = new Float32Array(this.tu*this.tv).fill(1e9); this.age = new Uint16Array(this.tu*this.tv).fill(400); this.tabs = new Map();
  }
  table(t) {
    let q = this.tabs.get(t); if (q) return q;
    const N = 4096, p = profile(t), h = new Float32Array(N+2); for (let i = 0; i <= N+1; i++) h[i] = p(min(t.radius, i*t.radius/N));
    this.tabs.set(t, q = { h, s: N/t.radius }); return q;
  }
  tileTop(k) {                                   // upper bound of the material in a 16 x 16 block
    if (this.age[k] < 400) return this.top[k];
    const { NU, NV } = this.G, x = k%this.tu*16, y = floor(k/this.tu)*16, x1 = min(NU, x+16), y1 = min(NV, y+16); let m = -1e9;
    for (let j = y; j < y1; j++) for (let i = x; i < x1; i++) { const h = this.H[j*NU+i]; if (h > m) m = h; }
    this.age[k] = 0; return this.top[k] = m;
  }
  // move stored at m[o..]: rapid flag, from u v w, to u v w; cut the part from fraction f0 to f1
  cut(t, m, o, f0, f1) {
    const { NU, NV, cell, vext } = this.G, H = this.H, tb = this.table(t), tab = tb.h, sc = tb.s*cell, R = t.radius, tu = this.tu;
    const du = m[o+4]-m[o+1], dv = m[o+5]-m[o+2], dw = m[o+6]-m[o+3], n = max(1, ceil(max(abs(du), abs(dv))*(f1-f0)/cell));
    for (let q = 0; q <= n; q++) {
      const f = f0+(f1-f0)*q/n, cu = (m[o+1]+du*f)/cell, cv = (m[o+2]+dv*f+vext)/cell, w = m[o+3]+dw*f; let r = R/cell;
      const a0 = max(0, floor((cu-r)/16)), a1 = min(tu-1, floor((cu+r)/16)), b0 = max(0, floor((cv-r)/16)), b1 = min(this.tv-1, floor((cv+r)/16)); let mx = -1e9;
      for (let b = b0; b <= b1; b++) for (let a = a0; a <= a1; a++) { const k = b*tu+a, h = this.tileTop(k); this.age[k]++; if (h > mx) mx = h; }
      const room = mx-w; if (room <= 0) continue;
      if (room < tab[4096]) { let lo = 0, hi = 4096; while (hi-lo > 1) { const c = (lo+hi)>>1; if (tab[c] < room) lo = c; else hi = c; } r = min(r, hi/sc); }
      const j0 = max(0, ceil(cv-r)), j1 = min(NV-1, floor(cv+r)), r2 = r*r;
      for (let j = j0; j <= j1; j++) {
        const y = j-cv, y2 = y*y, hw = sqrt(max(0, r2-y2)), i0 = max(0, ceil(cu-hw)), i1 = min(NU-1, floor(cu+hw));
        for (let i = i0, k = j*NU+i0; i <= i1; i++, k++) { const x = i-cu, h = w+tab[(sqrt(x*x+y2)*sc+0.5)|0]; if (h < H[k]) H[k] = h; }
      }
    }
  }
  // would the tool touch material when it arrives at the end of this rapid?
  hits(t, m, o, stock, base) {
    const { NU, NV, cell, vext } = this.G, p = this.table(t), r = t.radius/cell, cu = m[o+4]/cell, cv = (m[o+5]+vext)/cell, w = m[o+6]+0.4;
    for (let j = max(0, ceil(cv-r)); j <= min(NV-1, floor(cv+r)); j++) { const y = j-cv, hw = sqrt(max(0, r*r-y*y));
      for (let i = max(0, ceil(cu-hw)); i <= min(NU-1, floor(cu+hw)); i++) if (min(this.H[j*NU+i], stock[j], base ? base[j*NU+i]+0.3 : 1e9) > w+p.h[(sqrt((i-cu)**2+y*y)*p.s*cell+0.5)|0]) return true; }
    return false;
  }
}
// the same for continuous rotation: lowest cut straight above the axis, for every angle and position. G = { NU, cell, rows }
class PolarCarver {
  constructor(G, H, win) { this.G = G; this.H = H; this.win = win; this.tabs = new Map(); }
  cut(t, m, o, f0, f1) {
    const { NU, cell, rows } = this.G, H = this.H, tb = Carver.prototype.table.call(this, t), tab = tb.h, sc = tb.s, R = t.radius, d1 = 2*PI/rows;
    const du = m[o+4]-m[o+1], dw = m[o+6]-m[o+3], a0 = m[o+9]/360*rows, da = (m[o+10]-m[o+9])/360*rows, step = max(cell, min(0.5, 0.15*(t.corner||R))), n = max(1, ceil(max(abs(du)/step, abs(da))*(f1-f0)));
    for (let q = 0; q <= n; q++) {
      const f = f0+(f1-f0)*q/n, u = m[o+1]+du*f, w = m[o+3]+dw*f, ar = a0+da*f, rc = Math.round(ar), i0 = max(0, ceil((u-R)/cell)), i1 = min(NU-1, floor((u+R)/cell));
      const side = w > 0.5 ? min(rows>>2, ceil(this.win/(w*d1))) : 0;
      for (let k = 0; k <= side; k++) {                                  // both neighbours at once: they are mirror images
        const r1 = ((rc+k)%rows+rows)%rows*NU, r2 = ((rc-k)%rows+rows)%rows*NU, b = k*d1, sb = Math.sin(b), cb = Math.cos(b);
        if (k && w*sb > R) break;
        for (let i = i0; i <= i1; i++) {
          const x = i*cell-u; let r = w+tab[(abs(x)*sc+0.5)|0];
          if (k) { let y = r*sb, d = sqrt(x*x+y*y); if (d > R) continue; r = (w+tab[(d*sc+0.5)|0])/cb; y = r*sb; d = sqrt(x*x+y*y); if (d > R) continue; r = (w+tab[(d*sc+0.5)|0])/cb; }
          if (r < H[r1+i]) H[r1+i] = r; if (r < H[r2+i]) H[r2+i] = r;
        }
      }
    }
  }
  // is there still material at distance r from the axis, at this angle (in rows) and position?
  solid(r, row, i) {
    const { NU, rows } = this.G;
    for (const l of this.layers) { const R = l.tool.radius, reach = r > R ? Math.asin(R/r) : PI/2, n = max(1, ceil(reach/(2*PI/rows))), tb = Carver.prototype.table.call(this, l.tool), st = max(1, n>>4);
      for (let k = -n; k <= n; k += st) { const b = 2*PI*k/rows, y = r*abs(Math.sin(b)); if (y > R) continue; if (r*Math.cos(b) > l.H[((Math.round(row)+k)%rows+rows)%rows*NU+i]+tb.h[(y*tb.s+0.5)|0]-0.15) return false; } }
    return true;
  }
  hits(t, m, o, stock) {
    const { NU, cell, rows } = this.G, p = Carver.prototype.table.call(this, t), R = t.radius-0.3, u = m[o+4], w = m[o+6]+0.4, rc = Math.round(m[o+10]/360*rows);
    for (let k = -(rows>>2); k <= rows>>2; k += 2) { const b = 2*PI*k/rows, sb = abs(Math.sin(b)), cb = Math.cos(b), row = ((rc+k)%rows+rows)%rows;
      for (let i = max(0, ceil((u-R)/cell)); i <= min(NU-1, floor((u+R)/cell)); i++) {
        let r = stock[row]; for (const l of this.layers) r = min(r, l.H[row*NU+i]); if (r <= 0) continue;
        const y = r*sb, d = sqrt((i*cell-u)**2+y*y); if (y > R || d > R) { if (sb*w/max(cb, 1e-3) > R) continue; r = min(r, sqrt(max(0, R*R-(i*cell-u)**2))/max(sb, 1e-6)); }
        const low = (w+p.h[(min(t.radius, sqrt((i*cell-u)**2+(r*sb)**2))*p.s+0.5)|0])/max(cb, 1e-3); if (r <= low) continue;
        for (let q = 0; q <= 3; q++) if (this.solid(low+(r-low)*(0.02+0.96*q/3), row, i)) return true;
      } }
    return false;
  }
}
// continuous passes, roughing then finishing, on the same piece. sets: [{ tool, win, ops }]
function carveRound(G, stock, sets, every, swing, progress) {
  const layers = [], out = []; let hits = 0, done = 0; const all = sets.reduce((n, q) => n+q.ops.reduce((a, o) => a+o.mv.length, 0), 0);
  for (const q of sets) {
    const H = new Float32Array(G.NU*G.rows).fill(1000), c = new PolarCarver(G, H, q.win), part = []; layers.push({ H, tool: q.tool }); c.layers = layers;
    for (const o of q.ops) { const m = o.mv, snaps = []; let next = every*11;
      for (let i = 0; i < m.length; i += 11, done += 11) {
        if (i === next && i < m.length) { snaps.push([i, H.slice()]); next += every*11; }
        if (m[i] === 0) { if (m[i+6] < swing && m[i+6] < m[i+3]-1e-6 && c.hits(o.tool, m, i, stock)) hits++; } else c.cut(o.tool, m, i, 0, 1);
        if (progress && (i/11 & 255) === 0) progress(done/all);
      }
      snaps.push([m.length, H.slice()]); part.push(snaps); }
    out.push(part);
  }
  return { sets: out, hits, snaps: out.flat() };
}
// carve all operations of one side; returns snapshots along the way (every `every` moves) and the number of bad rapids
function carveSide(G, stock, ops, every, swing, after, progress) {
  // after = { rows, H }: what continuous passes left before the late (clean-up) operations
  let base = null; if (after) { const L = after.H.slice(); for (let k = 0; k < after.rows; k++) for (let i = 0; i < G.NU; i++) L[k*G.NU+i] = min(L[k*G.NU+i], after.stock[k]); base = heightMap(polarMesh({ rows: after.rows, cols: G.NU, du: G.cell, u0: 0 }, L), after.th, { cell: G.cell, u0: 0, v0: -G.vext, nu: G.NU, nv: G.NV });
    // the mesh blurs steps along the part by up to half a millimetre: take that off again
    const n = max(1, ceil(0.5/G.cell)), e = new Float32Array(base.length); for (let j = 0; j < G.NV; j++) for (let i = 0; i < G.NU; i++) { let m = 1e9; for (let q = max(0, i-n); q <= min(G.NU-1, i+n); q++) m = min(m, base[j*G.NU+q]); e[j*G.NU+i] = m; } base = e; }
  const H = new Float32Array(G.NU*G.NV).fill(1000), c = new Carver(G, H); let hits = 0, done = 0; const all = ops.reduce((n, o) => n+o.mv.length, 0), out = [];
  for (const o of ops) {
    const m = o.mv, snaps = []; let next = every*11;
    for (let q = 0; q < m.length; q += 11, done += 11) {
      if (q === next && q < m.length) { snaps.push([q, H.slice()]); next += every*11; }
      if (m[q] === 0) { if (m[q+6] < swing && c.hits(o.tool, m, q, stock, o.late ? base : null)) hits++; } else c.cut(o.tool, m, q, 0, 1);
      if (progress && (q/11 & 255) === 0) progress(done/all);
    }
    snaps.push([m.length, H.slice()]); out.push(snaps);
  }
  return { snaps: out, hits };
}

// ops: [{name, tool, angle, polar, passes, feed, plunge, rpm}]. Always mm.
function writeGCode(ops, o) {
  const L = [], put = s => L.push(s), zero = '0.000';
  const num = x => { const s = x.toFixed(3); return s === '-0.000' ? zero : s; }, clean = s => String(s).replace(/[^\w\s.\-+/=,]/g, ' ');
  const st = { minutes: 0, xmin: 1/0, xmax: -1/0, ymin: 1/0, ymax: -1/0, zmin: 1/0, zmax: -1/0, turns: 0 }, amax = o.amax||4000;
  const sign = (o.along === 'Y' ? -1 : 1)*(o.reverse ? -1 : 1);
  let cx, cy, cz, cf, ca, pw, tool = null, angle = null, spin = false, at = 0, inv = false;      // at = where A is now, in part degrees
  const note = (X, Y, Z) => { st.xmin = min(st.xmin, X); st.xmax = max(st.xmax, X); st.ymin = min(st.ymin, Y); st.ymax = max(st.ymax, Y); st.zmin = min(st.zmin, Z); st.zmax = max(st.zmax, Z); };
  const word = (code, u, v, w, f, a) => {
    const X = o.along === 'Y' ? -v : u, Y = o.along === 'Y' ? u : v, x = num(X), y = num(Y), z = num(w+o.zero); note(X, Y, w+o.zero);
    let s = code; if (x !== cx) { s += 'X'+x; cx = x; } if (y !== cy) { s += 'Y'+y; cy = y; } if (z !== cz) { s += 'Z'+z; cz = z; }
    if (a !== undefined) { const t = num(a*sign); if (t !== ca) { s += o.letter+t; ca = t; } }
    if (s === code) return;
    if (f) { const q = inv ? f.toFixed(3) : f.toFixed(1); if (inv || q !== cf) { s += 'F'+q; cf = q; } }
    put(s);
  };
  const safe = () => { cz = num(o.safe+o.zero); put('G0Z'+cz); note(0, 0, o.safe+o.zero); pw = o.safe; };
  const mode = x => { if (x !== inv) { put(x ? 'G93' : 'G94'); inv = x; cf = undefined; } };
  // same direction as a, but the number of turns that is nearest to where the rotary already is
  const spins = ops.some(p => p.polar), near = a => spins ? a+360*Math.round((at-a)/360) : a;
  const turnTo = a => { const t = num(a*sign); if (t !== ca) { put('G0'+o.letter+t); ca = t; st.minutes += abs(a-at)/amax; } at = a; };
  // forget whole turns: the rotary stays exactly where it is, only the number becomes 0 again
  const unwind = () => { if (!spins) return turnTo(0); const a = 360*Math.round(at/360); turnTo(a); if (a !== 0) { put('G10 L20 P0 '+o.letter+'0'); at = 0; ca = zero; } };
  for (const c of o.comment||[]) put('('+clean(c)+')');
  put('G17'); put('G21'); put('G90'); put('G94');
  for (const op of ops) {
    if (!op.passes.length) continue;
    if (tool !== op.tool) {
      if (tool) safe();
      put('M5'); if (tool && o.coolant) put('M9');
      if (tool && spins) { mode(false); unwind(); }
      put('(Tool '+op.tool.number+' '+clean(op.tool.name)+')'); if (o.change) put('M6 T'+op.tool.number+';'+clean(op.tool.name));
      put('G90'); cx = cy = cz = cf = ca = undefined; safe(); tool = op.tool; angle = null; spin = false;
    }
    put('('+clean(op.name)+')');
    const base = op.polar ? near(op.passes[0].pts[1])-op.passes[0].pts[1] : 0;
    if (angle !== op.angle || op.polar) { safe(); turnTo(op.polar ? base+op.passes[0].pts[1] : near(op.angle)); angle = op.polar ? null : op.angle; st.minutes += 0.03; }
    if (!spin) { if (o.coolant) put('M8'); put('S'+Math.round(op.rpm)+'M3'); spin = true; }
    mode(!!op.polar);
    if (op.polar) {
      const share = 1/60000;
      for (const { clear: c0, pts: p } of op.passes) {
        let u = p[0], a = p[1]+base, w = p[2]; a = p[1]+360*Math.round((at-p[1])/360); const off = a-p[1];
        if (abs(a-at) > 1e-9) turnTo(a); word('G0', u, 0, pw); const c = min(c0, o.safe); word('G0', u, 0, c);
        let t = max(share, (c-w)/op.plunge); word('G1', u, 0, w, 1/t); st.minutes += t+0.015;
        for (let i = 3; i < p.length; i += 3) {
          const u2 = p[i], a2 = p[i+1]+off, w2 = p[i+2], da = abs(a2-a), r = (abs(w)+abs(w2))/2, d = sqrt((u2-u)**2+(w2-w)**2+(r*da*PI/180)**2);
          if (d > 1e-9 || da > 1e-9) { t = max(share, d/op.feed, da/amax, w2 < w ? (w-w2)/op.plunge : 0); word('G1', u2, 0, w2, 1/t, a2); st.minutes += t; st.turns = max(st.turns, abs(a2)/360); }
          u = u2; a = a2; w = w2;
        }
        at = a; pw = w; safe();
      }
      continue;
    }
    for (const { clear: c0, pts: p } of op.passes) {
      let u = p[0], v = p[1], w = p[2]; word('G0', u, v, pw); const c = min(c0, o.safe); word('G0', u, v, c); word('G1', u, v, w, op.plunge);
      st.minutes += (c-w)/op.plunge + 0.015;
      for (let i = 3; i < p.length; i += 3) {
        const a = p[i], b = p[i+1], z = p[i+2], d = sqrt((a-u)**2+(b-v)**2+(z-w)**2);
        if (d > 1e-9) {
          let f = op.feed; if (z < w) f = min(f, op.plunge*d/(w-z));     // never dive faster than the plunge rate
          f = min(op.feed, max(1, floor(f/10)*10)); word('G1', a, b, z, f); st.minutes += d/f;
        }
        u = a; v = b; w = z;
      }
      pw = w; safe();
    }
  }
  safe(); put('M5'); if (o.coolant) put('M9'); mode(false); unwind(); put('G0X'+zero+'Y'+zero); put('M2');
  return { text: L.join('\r\n')+'\r\n', stats: st };
}

// Whole program from settings. Returns { files:[{key,text,tools}], stats, edges, result, contact }
function program(job, o, progress, done) {
  let r = done; const ops = [];
  if (!r) { r = calculate(job, progress); const maps = {}; for (const s of ['rough','finish','clean']) if (job[s] && job[s].method) maps[s] = polarShare(job, s, 0, polarPlan(job).N); const mesh = job.clean && !job.clean.method && maps.finish ? polarMesh(maps.finish, polarLeft(maps.finish, job.finish.tool)) : null; addPolar(r, job, maps); if (job.clean && !job.clean.method) r.clean = job.angles.map(a => cleanSide(job, a, { mesh })); }
  for (const [stage, s, list] of [['Rough', job.rough, r.rough], ['Finish', job.finish, r.finish], ['Clean', job.clean, r.clean||[]]]) if (s) {
    const base = { stage, tool: s.tool, feed: s.tool.feed, plunge: s.tool.plunge, rpm: s.tool.rpm };
    if (s.method) ops.push({ ...base, name: stage+' continuous, '+(s.method === 'lines' ? 'lines along the part' : 'spiral'), polar: true, angle: 0, passes: list });
    else job.angles.forEach((a, i) => ops.push({ ...base, name: stage+' side '+(i+1)+' at '+a+' deg', angle: a, passes: list[i] }));
  }
  if (job.part) ops.push({ stage: 'Part', tool: job.part.tool, feed: job.part.tool.feed, plunge: job.part.tool.plunge, rpm: job.part.tool.rpm, name: 'Part continuous, thinning the posts', polar: true, angle: 0, passes: partPasses(job, posts(job.model, job.support)) });
  // the same cutter in two stages needs no tool change
  const first = {}, same = (a, b) => a.number === b.number && a.radius === b.radius && a.corner === b.corner && abs((a.taper||0)-(b.taper||0)) < 1e-6;
  for (const p of ops) { const f = first[p.tool.number]; if (f && same(f, p.tool)) p.tool = f; else if (!f) first[p.tool.number] = p.tool; }
  const groups = new Map();
  for (const p of ops) {
    let key = ''; if (o.split >= 2) key = '_T'+p.tool.number+'_'+p.stage; if (o.split === 3 && !p.polar) key += '_'+String(Math.round(p.angle)).padStart(3, '0');
    groups.has(key) ? groups.get(key).push(p) : groups.set(key, [p]);
  }
  let e0 = 1/0, e1 = -1/0, stats = null; const files = [];
  for (const p of ops) for (const q of p.passes) for (let i = 0; i < q.pts.length; i += 3) { e0 = min(e0, q.pts[i]-p.tool.radius); e1 = max(e1, q.pts[i]+p.tool.radius); }
  if (o.inch) throw Error('G-code is always written in mm: in inch programs many controllers turn the rotary by the wrong amount.');
  if (e0 > e1) throw Error('There is nothing to cut with these settings.');
  const gopt = { ...o, safe: r.swing+o.safeGap, change: o.split === 1 || o.changer };
  for (const [key, list] of groups) {
    const g = writeGCode(list, gopt); files.push({ key, text: g.text, tools: [...new Set(list.map(p => p.tool))] });
    if (!stats) stats = g.stats; else { for (const f of ['xmin','ymin','zmin']) stats[f] = min(stats[f], g.stats[f]); for (const f of ['xmax','ymax','zmax']) stats[f] = max(stats[f], g.stats[f]); stats.minutes += g.stats.minutes; }
  }
  // best grip found anywhere along the stretch where post and model overlap
  // tool holder against the stock, chuck and tailstock: simple cylinders, a little pessimistic
  const near = { stock: 0, chuck: 1/0, tail: 1/0, need: {} }, mc = job.machine;
  if (mc) for (const p of ops) { const st = p.tool.stickout||0, hr = mc.holder/2; for (const q of p.passes) for (let i = 0; i < q.pts.length; i += 3) { const u = q.pts[i], w = q.pts[i+2], v = p.polar ? 0 : q.pts[i+1];
    const at = max(0, abs(v)-hr), high = at < r.swing ? sqrt(r.swing*r.swing-at*at) : NONE, k = p.tool.number, needs = high-w+1; if (st && needs > st) near.need[k] = max(near.need[k]||0, needs); near.stock = max(near.stock, needs);
    const low = st ? w+st : 1/0, cr = max(0, abs(v)-(low < mc.chuck/2 ? hr : p.tool.radius));
    if (min(w, low) < sqrt(max(0, mc.chuck*mc.chuck/4-cr*cr))) near.chuck = min(near.chuck, u+mc.gap-(low < mc.chuck/2 ? max(hr, p.tool.radius) : p.tool.radius));
    if (min(w, low) < mc.tail/2) near.tail = min(near.tail, job.stock.length-u-(low < mc.tail/2 ? max(hr, p.tool.radius) : p.tool.radius)); } }
  const contact = r.sup.map((q, end) => q.radius > 0 ? max(...[0.1, 0.4, 0.7, 1].map(f => supportContact(job.model.p, end ? job.model.u1-f*q.depth : job.model.u0+f*q.depth, q.radius))) : 1);
  return { files, stats, edges: [e0, e1], top: r.top, wmin: r.wmin, contact, near, swing: r.swing, cell: r.cell, win: { Clean: job.clean && job.clean.method === 'lines' ? 0.6*job.clean.stepover : 0.3, Part: 0.3, Rough: job.rough && job.rough.method === 'lines' ? 0.6*job.rough.stepover : 0.3, Finish: job.finish && job.finish.method === 'lines' ? 0.6*job.finish.stepover : 0.3 } };
}
// ---------------------------------------------------------------- drawn shapes
// d: { length, pts: [{ x 0..1, r mm, sharp }], cuts: [{ from, to, kind, n, depth, twist, ease }] }
function outline(d) {
  const P = d.pts.map((p, i) => ({ ...p })).sort((a, b) => a.x-b.x), L = d.length; for (let i = 1; i < P.length; i++) if (P[i].x <= P[i-1].x) P[i].x = P[i-1].x+1e-4;
  const n = P.length, h = [], s = [], t = new Array(n).fill(0); for (let i = 0; i+1 < n; i++) { h.push(P[i+1].x-P[i].x); s.push((P[i+1].r-P[i].r)/h[i]); }
  for (let i = 1; i+1 < n; i++) t[i] = P[i].sharp || s[i-1]*s[i] <= 0 ? 0 : (() => { const a = 2*h[i]+h[i-1], b = h[i]+2*h[i-1]; return (a+b)/(a/s[i-1]+b/s[i]); })();      // never overshoots between points
  return x => { let i = 0; while (i+2 < n && x > P[i+1].x) i++; const q = min(1, max(0, (x-P[i].x)/h[i])), straight = P[i].sharp && P[i+1].sharp; if (straight) return P[i].r+(P[i+1].r-P[i].r)*q;
    const a = i === 0 || P[i].sharp ? s[i]*(P[i].sharp ? 1 : 0.6) : t[i], b = i+2 === n || P[i+1].sharp ? s[i]*(P[i+1].sharp ? 1 : 0.6) : t[i+1], q2 = q*q, q3 = q2*q;
    return max(0.2, P[i].r*(2*q3-3*q2+1)+a*h[i]*(q3-2*q2+q)+P[i+1].r*(3*q2-2*q3)+b*h[i]*(q3-q2)); };
}
function section(c, R, f, x) {
  const s = (x-c.from)/max(1e-6, c.to-c.from); if (s < 0 || s > 1) return R; const n = max(1, Math.round(c.n||4)), a = f-2*PI*(c.twist||0)*s, k = c.depth; let r = R;
  if (c.kind === 'flat') { const w = 2*PI/n, b = ((a+w/2)%w+w)%w-w/2; r = min(R/Math.cos(b), R*(1+(1/Math.cos(w/2)-1)*(1-0.12))); }
  else if (c.kind === 'oval') { const y = R*(1-k); r = 1/sqrt((Math.cos(a)/R)**2+(Math.sin(a)/y)**2); }
  else if (c.kind === 'flute') { const w = 2*PI/n, b = abs(((a+w/2)%w+w)%w-w/2)/(w/2)/0.78; r = b < 1 ? R*(1-k*sqrt(1-b*b)) : R; }
  else if (c.kind === 'reed') r = R*(1-k+k*abs(Math.cos(n*a/2)));
  else r = R*(1-k*(0.5-0.5*Math.cos(n*a)));
  const e = max(0.002, c.ease||0), q = min(1, min(s, 1-s)*(c.to-c.from)/e), w = c.kind === 'flute' ? sqrt(max(0, 1-(1-q)**2)) : q*q*(3-2*q); return R+(r-R)*w;
}
function shapeMesh(d) {
  const f = outline(d), L = d.length, xs = new Set(), cuts = d.cuts||[], N = min(700, max(200, Math.round(L/1.2))), A = cuts.length ? 288 : 144;
  for (let i = 0; i <= N; i++) xs.add(i/N); for (const p of d.pts) { xs.add(p.x); xs.add(min(1, p.x+1e-4)); } for (const c of cuts) for (const x of [c.from, c.to]) { xs.add(x); xs.add(min(1, x+1e-4)); xs.add(max(0, x-1e-4)); }
  const X = [...xs].filter(x => x >= 0 && x <= 1).sort((a, b) => a-b), G = X.map(x => { const R = f(x), row = new Float32Array(A*2); for (let k = 0; k < A; k++) { const a = 2*PI*k/A; let r = R; for (const c of cuts) if (x >= c.from && x <= c.to) { r = section(c, R, a, x); } row[2*k] = r*Math.sin(a); row[2*k+1] = r*Math.cos(a); } return row; });
  const t = new Float32Array(((X.length-1)*2+2)*A*9); let q = 0; const v = (i, k) => { t[q++] = X[i]*L; t[q++] = G[i][2*(k%A)]; t[q++] = G[i][2*(k%A)+1]; }, mid = x => { t[q++] = x; t[q++] = 0; t[q++] = 0; };
  for (let i = 0; i+1 < X.length; i++) for (let k = 0; k < A; k++) { v(i, k); v(i+1, k+1); v(i, k+1); v(i, k); v(i+1, k); v(i+1, k+1); }
  for (let k = 0; k < A; k++) { mid(0); v(0, k); v(0, k+1); mid(L); v(X.length-1, k+1); v(X.length-1, k); }
  return t;
}
return { polarMesh, cleanSide, leftMesh, partPasses, outline, shapeMesh, carveRound, assemble, PolarCarver, polarMap, polarPlan, polarShare, polarJoin, addPolar, combine, Carver, carveSide, calculate, posts, readSTL, bounds, placeModel, heightMap, plan, program, profile, swingOf, stockTop, supportContact, NONE };
})();
if (typeof module !== 'undefined') module.exports = CORE;
