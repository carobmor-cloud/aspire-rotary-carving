// ------------------------------------------------------------------- ready-made shapes
// name, length mm, largest diameter mm, outline [position 0..1, radius relative to the largest, 1 = sharp corner], cuts [from, to, kind, count, depth, twist, ease]
const SHAPES = [
  ['Dowel', 300, 25, [[0,1,1],[1,1,1]]],
  ['Tapered leg', 450, 45, [[0,1,1],[1,.55,1]]],
  ['Rolling pin', 420, 55, [[0,.3,1],[.02,.42],[.09,.5],[.155,.32],[.17,.32,1],[.171,.94,1],[.185,1,1],[.815,1,1],[.829,.94,1],[.83,.32,1],[.845,.32],[.91,.5],[.98,.42],[1,.3,1]]],
  ['French rolling pin', 480, 45, [[0,.42,1],[.02,.55],[.2,.84],[.38,1],[.62,1],[.8,.84],[.98,.55],[1,.42,1]]],
  ['Baseball bat', 760, 64, [[0,.62,1],[.01,.76],[.022,.76],[.036,.4],[.1,.375],[.3,.42],[.5,.62],[.68,.93],[.8,1],[.96,.98],[.99,.88],[1,.7,1]]],
  ['Mallet', 300, 75, [[0,.32,1],[.02,.38],[.12,.42],[.3,.34],[.46,.4,1],[.47,.86,1],[.49,.93],[.75,1],[.97,.95],[1,.86,1]]],
  ['Drumstick', 406, 15, [[0,.7,1],[.012,.97],[.05,1,1],[.72,1,1],[.93,.42],[.945,.4],[.972,.68],[.993,.5],[1,.25,1]]],
  ['Baluster', 700, 45, [[0,1,1],[.16,1,1],[.165,.62,1],[.185,.86],[.205,.6],[.25,.72],[.4,1],[.5,.62],[.6,.5],[.79,.62],[.8,.86],[.82,.6],[.835,.62,1],[.84,1,1],[1,1,1]]],
  ['Table leg', 700, 60, [[0,1,1],[.17,1,1],[.175,.7,1],[.2,.86],[.225,.62],[.29,.9],[.36,.98],[.5,.8],[.8,.48],[.83,.44],[.85,.66],[.875,.46],[.93,.72],[.985,.55],[1,.45,1]]],
  ['Square-top leg', 700, 60, [[0,.7,1],[.2,.7,1],[.205,.62,1],[.23,.86],[.26,.62],[.36,.9],[.5,.8],[.82,.46],[.85,.7],[.88,.46],[.94,.66],[1,.44,1]], [[0,.2,'flat',4,0,0,0]]],
  ['Barley twist', 600, 50, [[0,1,1],[.12,1,1],[.13,.75,1],[.15,.92],[.17,.75,1],[.18,.95,1],[.82,.95,1],[.83,.75,1],[.85,.92],[.87,.75,1],[.88,1,1],[1,1,1]], [[.18,.82,'wave',2,.38,4,.03]]],
  ['Rope column', 600, 50, [[0,1,1],[.08,1,1],[.085,.92,1],[.915,.92,1],[.92,1,1],[1,1,1]], [[.09,.91,'wave',4,.22,2.5,.04]]],
  ['Fluted column', 600, 60, [[0,1,1],[.05,1,1],[.055,.78,1],[.08,.92],[.1,.8,1],[.11,.82,1],[.89,.72,1],[.9,.7,1],[.92,.86],[.945,.7,1],[.95,.95,1],[1,.95,1]], [[.13,.87,'flute',12,.13,0,.02]]],
  ['Reeded post', 500, 50, [[0,1,1],[.1,1,1],[.11,.84,1],[.89,.84,1],[.9,1,1],[1,1,1]], [[.12,.88,'reed',10,.12,0,.03]]],
  ['Twisted hexagon', 400, 45, [[0,.87,1],[1,.87,1]], [[0,1,'flat',6,0,.5,0]]],
  ['Octagon post', 500, 50, [[0,.92,1],[1,.92,1]], [[0,1,'flat',8,0,0,0]]],
  ['Oval tool handle', 360, 38, [[0,.8,1],[.02,.94],[.08,1],[.2,.78],[.5,.84],[.8,.72],[.97,.76],[1,.72,1]], [[.02,.98,'oval',1,.3,0,.04]]],
  ['File handle', 120, 32, [[0,.7,1],[.05,.9],[.28,1],[.6,.72],[.8,.62],[.86,.68],[.9,.62,1],[1,.6,1]]],
  ['Screwdriver handle', 110, 34, [[0,.65,1],[.05,.88],[.2,1],[.7,.96],[.84,.62],[.95,.7],[1,.62,1]], [[.12,.74,'flute',6,.14,0,.06]]],
  ['Candlestick', 220, 80, [[0,1,1],[.05,1],[.09,.82],[.14,.4],[.2,.28],[.32,.42],[.42,.26],[.6,.22],[.7,.3],[.74,.24],[.86,.5],[.92,.52],[1,.46,1]]],
  ['Vase', 240, 100, [[0,.5,1],[.03,.52],[.2,.82],[.4,1],[.6,.86],[.8,.46],[.88,.42],[1,.62,1]]],
  ['Finial', 130, 50, [[0,.7,1],[.08,.72,1],[.1,.45,1],[.16,.4],[.24,.7],[.3,.42],[.5,1],[.68,.72],[.84,.24],[.92,.14],[1,.05,1]]],
  ['Pawn', 80, 34, [[0,1,1],[.08,1],[.16,.84],[.22,.86],[.3,.5],[.5,.33],[.6,.33],[.64,.62],[.68,.36],[.72,.46],[.85,.6],[.95,.42],[1,.12,1]]],
  ['Bishop', 110, 36, [[0,1,1],[.06,1],[.13,.82],[.18,.84],[.25,.48],[.45,.3],[.58,.3],[.61,.6],[.64,.34],[.67,.34],[.76,.56],[.88,.36],[.92,.14],[.96,.2],[1,.06,1]]],
  ['Wand', 330, 18, [[0,.6,1],[.02,.9],[.05,.6],[.09,.85],[.2,1],[.27,.7],[.29,.95],[.31,.62],[.6,.45],[1,.2,1]], [[.06,.26,'wave',3,.18,1.5,.03]]],
  ['Honey dipper', 160, 32, [[0,.28,1],[.03,.36],[.4,.24],[.62,.22,1],[.64,.7,1],[.68,.86,1],[.69,.42,1],[.72,.42,1],[.73,.98,1],[.77,1,1],[.78,.42,1],[.81,.42,1],[.82,1,1],[.86,.98,1],[.87,.42,1],[.9,.42,1],[.91,.86,1],[.96,.66,1],[1,.3,1]]],
  ['Ornament', 110, 60, [[0,.08,1],[.1,.14],[.18,.3],[.4,1],[.6,.86],[.74,.3],[.8,.36],[.86,.16],[1,.06,1]], [[.24,.7,'reed',12,.08,.15,.06]]],
  ['Egg', 70, 48, [[0,.08,1],[.04,.38],[.2,.82],[.42,1],[.65,.88],[.88,.5],[.97,.26],[1,.06,1]]],
];
const shapeOf = q => ({ name: q[0], length: q[1], pts: q[3].map(p => ({ x: p[0], r: p[1]*q[2]/2, sharp: !!p[2] })), cuts: (q[4]||[]).map(c => ({ from: c[0], to: c[1], kind: c[2], n: c[3], depth: c[4], twist: c[5], ease: c[6] })) });
const shapeD = () => 2*Math.max(...shape.pts.map(p => p.r));
function thumb(d) {
  const f = CORE.outline(d), W = 200, H = 76, m = Math.max(...d.pts.map(p => p.r)), k = Math.min((W-10)/d.length, (H-10)/(2*m)*1), kx = (W-10)/d.length, ky = Math.min((H-8)/(2*m), kx*2.4), a = [], b = [];
  for (let i = 0; i <= 120; i++) { const x = i/120, y = f(x)*ky; a.push((5+x*(W-10)).toFixed(1)+','+(H/2-y).toFixed(1)); b.unshift((5+x*(W-10)).toFixed(1)+','+(H/2+y).toFixed(1)); }
  let lines = ''; for (const c of d.cuts) for (let i = 0; i < Math.max(2, c.n); i++) { let on = ''; for (let q = 0; q <= 80; q++) { const s = q/80, x = c.from+(c.to-c.from)*s, t = 2*Math.PI*((i+.5)/Math.max(2, c.n)+(c.twist||0)*s); const X = (5+x*(W-10)).toFixed(1), Y = (H/2+f(x)*ky*Math.sin(t)).toFixed(1); on += Math.cos(t) > 0 ? (on.endsWith('|') || !on ? 'M' : 'L')+X+' '+Y : '|'; } lines += '<path d="'+on.replace(/\|+/g, ' ').replace(/ L/g, ' M')+'" fill="none" stroke="#9a6231" stroke-width="1.4"/>'; }
  return '<svg viewBox="0 0 '+W+' '+H+'" aria-hidden="true"><polygon points="'+a.concat(b).join(' ')+'" fill="#dca667" stroke="#9a6231" stroke-width="1.4" stroke-linejoin="round"/>'+lines+'</svg>';
}
function useShape(d, keepStock) {
  loadId++; stopJob(); shape = d; stlName = d.name; rawSTL = null; undo.length = 0; pick = -1; for (const q of ['roll','dv','dw']) put(q, 0); put('on', 'o'); put('axis', '0'); put('stlu', '1'); put('scale', 100); put('flip', false);
  $('fname').textContent = 'Shape: '+d.name; $('calc').disabled = $('psave').disabled = false; shapeForm(); remesh(); if (keepStock) changed(); else fit(); $('prof').hidden = false; drawProfile();
}
function remesh() { tris = CORE.shapeMesh(shape); }
let meshTimer; function shapeChanged(form) { if (form) shapeForm(); else { put('shl', shape.length); put('shd', shapeD()); } drawProfile(); clearTimeout(meshTimer); meshTimer = setTimeout(() => { if (shape) { remesh(); changed(); } }, 90); }
const CUTS = { flat: 'Flat sides', oval: 'Oval', flute: 'Flutes', reed: 'Reeds', wave: 'Waves or rope' };
function shapeForm() {
  put('shl', shape.length); put('shd', shapeD());
  $('cuts').replaceChildren(...shape.cuts.map((c, i) => { const e = document.createElement('div'); e.className = 'cut';
    const num = (k, t, v, u) => '<div class="f"><span>'+t+'</span><input type="number" step="any" data-k="'+k+'" value="'+v+'"><span class="u">'+u+'</span></div>';
    e.innerHTML = '<div class="f"><select data-k="kind">'+Object.entries(CUTS).map(([v, t]) => '<option value="'+v+'"'+(v === c.kind ? ' selected' : '')+'>'+t+'</option>').join('')+'</select><button class="sm" data-x>Remove</button></div>'+num('from', 'From', +(c.from*100).toFixed(1), '%')+num('to', 'To', +(c.to*100).toFixed(1), '%')+(c.kind === 'oval' ? '' : num('n', c.kind === 'flat' ? 'Sides' : 'How many', c.n, ''))+(c.kind === 'flat' ? '' : num('depth', c.kind === 'oval' ? 'Narrower by' : 'Depth', +(c.depth*100).toFixed(1), '%'))+num('twist', 'Twist', c.twist, 'turns')+num('ease', 'Ease in over', +(c.ease*100).toFixed(1), '%');
    e.addEventListener('change', q => { q.stopPropagation(); const k = q.target.dataset.k, v = q.target.value; if (k !== 'kind' && !isFinite(+v)) return; mark();
      if (k === 'kind') { c.kind = v; c.n = v === 'flat' ? 6 : v === 'wave' ? 3 : 8; c.depth = v === 'oval' ? 0.3 : v === 'flat' ? 0 : 0.15; } else if (k === 'n') c.n = Math.max(v === 'flat' ? 3 : 1, Math.min(48, Math.round(+v))); else if (k === 'twist') c.twist = Math.max(-40, Math.min(40, +v)); else c[k] = Math.max(0, Math.min(k === 'depth' ? 0.8 : 1, +v/100));
      if (c.kind === 'flat') c.n = Math.max(3, c.n); if (c.to <= c.from) c.to = Math.min(1, c.from+0.02); if (c.to <= c.from) c.from = c.to-0.02; shapeChanged(true); });
    e.querySelector('[data-x]').onclick = () => { mark(); shape.cuts.splice(i, 1); shapeChanged(true); }; return e; }));
}
// ---- outline editor
const undo = []; let pick = -1, grab = null, rawSTL = null; const pc = $('pc'), px = pc.getContext('2d');
const mark = () => { undo.push(JSON.stringify(shape)); if (undo.length > 100) undo.shift(); };
function frameP() { const W = pc.clientWidth, H = pc.clientHeight, m = 1.12*Math.max(shapeD()/2, get('ssize')/2 || 0), kx = (W-60)/shape.length, ky = Math.min((H-20)/(2*m), kx*6); return { W, H, X: x => 30+x*shape.length*kx, Y: r => H/2-r*ky, x: v => (v-30)/kx/shape.length, r: v => (H/2-v)/ky }; }
function drawProfile() {
  if (!shape || $('prof').hidden) return; const d = window.devicePixelRatio||1, g = frameP(), f = CORE.outline(shape); if (!(g.W > 0)) return; pc.width = g.W*d; pc.height = g.H*d; px.scale(d, d);
  const st = get('ssize')/2; px.setLineDash([5, 4]); px.strokeStyle = '#8aa0b5'; px.strokeRect(g.X(0)-14, g.Y(st), g.X(1)-g.X(0)+28, g.Y(-st)-g.Y(st)); px.beginPath(); px.moveTo(6, g.H/2); px.lineTo(g.W-6, g.H/2); px.stroke(); px.setLineDash([]);
  px.beginPath(); const N = 400; for (let i = 0; i <= N; i++) px.lineTo(g.X(i/N), g.Y(f(i/N))); for (let i = N; i >= 0; i--) px.lineTo(g.X(i/N), g.Y(-f(i/N))); px.closePath(); px.fillStyle = '#e6b67c'; px.fill(); px.strokeStyle = '#8f5420'; px.lineWidth = 1.5; px.stroke();
  for (const c of shape.cuts) { px.fillStyle = 'rgba(143,84,32,.13)'; px.fillRect(g.X(c.from), g.Y(f((c.from+c.to)/2)), g.X(c.to)-g.X(c.from), 2*(g.H/2-g.Y(f((c.from+c.to)/2)))); }
  shape.pts.forEach((p, i) => { px.beginPath(); if (p.sharp) px.rect(g.X(p.x)-5, g.Y(p.r)-5, 10, 10); else px.arc(g.X(p.x), g.Y(p.r), 5.5, 0, 7); px.fillStyle = i === pick ? '#ff8a1f' : '#fff'; px.fill(); px.strokeStyle = '#23405e'; px.lineWidth = 2; px.stroke(); });
  const p = shape.pts[pick]; $('pf').hidden = !p; $('ptxt').hidden = !!p; if (p) { $('px').value = show(p.x*shape.length); $('pd').value = show(2*p.r); $('px').disabled = $('pdel').disabled = pick === 0 || pick === shape.pts.length-1; $('psharp').textContent = p.sharp ? 'Make smooth' : 'Make sharp'; } $('pundo').disabled = !undo.length;
}
const hitP = e => { const b = pc.getBoundingClientRect(), g = frameP(), x = e.clientX-b.left, y = e.clientY-b.top; let k = -1, m = 15; shape.pts.forEach((p, i) => { const d = Math.hypot(g.X(p.x)-x, g.Y(p.r)-y); if (d < m) { m = d; k = i; } }); return { k, x: g.x(x), r: Math.abs(g.r(y)) }; };
const moveP = (i, x, r) => { const p = shape.pts, a = p[i], n = p.length-1; if (i > 0 && i < n) a.x = Math.max(p[i-1].x+0.0015, Math.min(p[i+1].x-0.0015, x)); a.r = Math.max(0.5, Math.min(240, r)); };
pc.onpointerdown = e => { const h = hitP(e); pick = h.k; if (h.k >= 0) { grab = { i: h.k, was: JSON.stringify(shape), moved: false }; pc.setPointerCapture(e.pointerId); } drawProfile(); };
pc.onpointermove = e => { const h = hitP(e); if (!grab) { pc.style.cursor = h.k >= 0 ? 'grab' : 'default'; return; } if (!grab.moved) { grab.moved = true; undo.push(grab.was); } const s = unit === 'inch' ? IN/32 : 0.5; moveP(grab.i, h.x, Math.round(h.r/s)*s); shapeChanged(); };
pc.onpointerup = () => { grab = null; };
pc.ondblclick = e => { const h = hitP(e); mark(); if (h.k >= 0) { shape.pts[h.k].sharp = !shape.pts[h.k].sharp; pick = h.k; } else if (h.x > 0.002 && h.x < 0.998) { const r = CORE.outline(shape)(h.x), i = shape.pts.findIndex(p => p.x > h.x); shape.pts.splice(i, 0, { x: h.x, r, sharp: false }); pick = i; } else undo.pop(); shapeChanged(); };
const sizeP = () => { const x = +$('px').value*k()/shape.length, r = +$('pd').value*k()/2; if (pick < 0 || !isFinite(x) || !(r > 0)) return; mark(); moveP(pick, x, r); shapeChanged(); }; $('px').onchange = $('pd').onchange = sizeP;
$('psharp').onclick = () => { mark(); shape.pts[pick].sharp = !shape.pts[pick].sharp; shapeChanged(); };
$('pdel').onclick = () => { if (shape.pts.length < 3) return; mark(); shape.pts.splice(pick, 1); pick = -1; shapeChanged(); };
$('pundo').onclick = () => { if (!undo.length) return; shape = JSON.parse(undo.pop()); pick = -1; shapeChanged(true); };
$('shl').addEventListener('change', () => { const v = get('shl'); if (v >= 5 && v <= 3000) { mark(); shape.length = v; remesh(); fit(); drawProfile(); } else put('shl', shape.length); });
$('shd').addEventListener('change', () => { const v = get('shd'); if (v >= 1 && v <= 480) { mark(); const q = v/shapeD(); shape.pts.forEach(p => p.r *= q); remesh(); fit(); drawProfile(); } else put('shd', shapeD()); });
$('addcut').onclick = () => { mark(); shape.cuts.push({ from: 0.3, to: 0.7, kind: 'flute', n: 8, depth: 0.15, twist: 0, ease: 0.03 }); shapeChanged(true); };
$('shflip').onclick = () => { mark(); shape.pts = shape.pts.map(p => ({ ...p, x: 1-p.x })).reverse(); shape.cuts = shape.cuts.map(c => ({ ...c, from: 1-c.to, to: 1-c.from })); pick = -1; shapeChanged(true); };
// ---- gallery
$('shapes').onclick = () => { if (!$('cards').children.length) $('cards').replaceChildren(...SHAPES.map(q => { const d = shapeOf(q), b = document.createElement('button'); b.innerHTML = thumb(d)+'<b></b><br><small></small>'; b.querySelector('b').textContent = q[0]; b.dataset.name = q[0]; b.onclick = () => { $('gal').hidden = true; useShape(shapeOf(q)); }; return b; }));
  [...$('cards').children].forEach((b, i) => b.querySelector('small').textContent = len(SHAPES[i][1])+' long, '+len(SHAPES[i][2])+' across'); $('gal').hidden = false; $('galx').focus(); };
$('galx').onclick = () => { $('gal').hidden = true; }; $('gal').onclick = e => { if (e.target === $('gal')) $('gal').hidden = true; }; addEventListener('keydown', e => { if (e.key === 'Escape') $('gal').hidden = true; });
// ---- project files
const b64 = b => { const u = new Uint8Array(b); let s = ''; for (let i = 0; i < u.length; i += 24573) s += btoa(String.fromCharCode.apply(null, u.subarray(i, i+24573))); return s; };
$('popen').onclick = () => $('file').click();
$('psave').onclick = async () => {
  try { const o = { app: 'rotary-carving', version: 1, name: stlName, unit, settings: {} }; for (const i of IDS) { const v = get(i); o.settings[i] = typeof v === 'number' && !isFinite(v) ? null : v; } if (shape) o.shape = shape; else o.stl = b64(rawSTL);
    await saveFile(stlName.replace(/[^\w.\- ]/g, '_')+'.rotary', new Blob([JSON.stringify(o)], { type: 'application/json' }), 'Rotary Carving project', ['.rotary']); } catch (e) { if (e.name !== 'AbortError') complain(Error('The project could not be saved: '+e.message)); }
};
async function openProject(file) {
  const id = ++loadId; stopJob(); complain(); say('Opening '+file.name+'...');
  try { const o = JSON.parse(await file.text()); if (id !== loadId) return; if (o.app !== 'rotary-carving' || !(o.shape || o.stl)) throw Error('this is not a Rotary Carving project');
    if (o.shape) { if (!Array.isArray(o.shape.pts) || o.shape.pts.length < 2 || !(o.shape.length > 0)) throw Error('the shape in it is damaged'); useShape({ cuts: [], ...o.shape }, true); }
    else { const s = atob(o.stl), u = new Uint8Array(s.length); for (let i = 0; i < u.length; i++) u[i] = s.charCodeAt(i); takeSTL(u.buffer, String(o.name || 'part')); }
    setUnit(o.unit === 'inch' ? 'inch' : 'mm'); for (const i of IDS) if (o.settings[i] !== undefined) { if (o.settings[i] === null) $(i).value = ''; else put(i, o.settings[i]); } changed(); drawProfile(); }
  catch (e) { say(''); complain(Error('The project could not be opened: '+e.message)); }
}
