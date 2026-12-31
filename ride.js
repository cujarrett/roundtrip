import { CAPTURED, HOPS, SITE, URL as TARGET } from './hops.js';

// One flat drawing holds everything: your screen, Cloudflare, the rack, the node, the pods and the code.
// The camera is the only thing that moves. Each part sits inside the one before it.

// The whole ride keeps time at 122 beats a minute, the pace of the cat's nod in its own video.
// Trips and stops last whole beats, so every landing hits a beat.
const BEAT = 60 / 122;

// Three depths of violet, white lines, and lime for the request and where it is now.
const C = { field: '#4b22ff', deep: '#3614cc', darkest: '#17075c', ink: '#ffffff', soft: '#c3b8ff', sub: '#ddd6ff', lime: '#8fff00' };
const SANS = 'system-ui, sans-serif', MONO = 'ui-monospace, Menlo, monospace';
const $ = (id) => document.getElementById(id);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mix = (a, b, p) => a + (b - a) * p;
const ease = (p) => p * p * p * (p * (p * 6 - 15) + 10);
const step = (a, b, v) => { const p = clamp((v - a) / (b - a)); return p * p * (3 - 2 * p); };
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ctx = $('c').getContext('2d', { alpha: false });

// row: the route reads left to right. Otherwise the rack sits under your screen and Cloudflare.
// wide: there is room for one bar of words across the top. Half a big screen has that and still stacks the route.
let W, H, dpr, row, wide, ui = 1, far = 1, inset = { top: 0, bottom: 0 };
let spots, stops = [], T, tOut, t = 0, cur = 0, shown = '', result = null;
let playing = false, started = false, ended = false, drawerOpen = false, rush = null, jump = null, last = 0;
// zoom: 0 is the stop's own view and 1 is the whole route.
let zoom = 0, zoomTo = 0, zoomAt = '';

// ---- Where things are ----


// A spot is a place with its own ruler: x, y is its corner in the drawing and s is its scale.
const inside = (g, x, y, s) => ({ x: g.x + x * g.s, y: g.y + y * g.s, s: g.s * s });
const pt = (g, x, y) => [g.x + x * g.s, g.y + y * g.s];
const box = (g, x, y, w, h) => ({ x: g.x + x * g.s, y: g.y + y * g.s, w: w * g.s, h: h * g.s });

// The pod network is one clear tube through every machine, between their names and their pods.
const LANE = 6.84;
// Each machine is a grid of pods: its name, then its columns and rows.
const VMS = [['control-plane-1', 4, 3], ['worker-1', 10, 9], ['worker-2', 10, 9], ['worker-3', 10, 9]];
// The live number of pods on a machine, or nothing until the answer is in.
const podsOn = (name) => stats?.perNode.find((n) => n.name.endsWith(`prod-a-${name}`))?.pods;
const BIG = { 'worker-1': ['dns', 'traefik'], 'worker-2': ['cloudflared'], 'worker-3': ['spa', 'api'], 'control-plane-1': [] };
// Seconds the camera takes to pull all the way back out.
const BACK = 6 * BEAT;
const phone = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;

function place() {
  const g = {};
  g.you = row ? { x: phone ? 30 : 0, y: phone ? 40 : 120, s: 2.7 } : phone ? { x: -46, y: 0, s: 2.7 } : { x: 12, y: 40, s: 2.2 };
  g.edge = row ? { x: 500, y: 90, s: 3 } : { x: 320, y: 0, s: 3 };
  g.rack = row ? { x: 900, y: 60, s: 1.15 } : { x: 9, y: 350, s: 1.15 };
  g.node = inside(g.rack, 53.7, 128.3, 1);
  VMS.forEach(([name, cols, rows], i) => {
    const vm = (g[name] = inside(g.node, 4 + i * 48, 2, 0.44));
    const big = BIG[name], cw = 96 / cols, ch = 83 / rows;
    big.forEach((id, n) => { g[id] = inside(vm, 2 + n * 4 * cw + 0.5, 15.5, (4 * cw - 1) / 100); g[id].h = (100 * (4 * ch - 1)) / (4 * cw - 1); });
    vm.tiles = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      if (r < 4 && c < big.length * 4) continue;
      vm.tiles.push([2 + c * cw + 0.3, 15.5 + r * ch + 0.3, cw - 0.6, ch - 0.6]);
    }
  });
  spots = g;
}

// ---- The stops ----

// go is the trip there and hold is the stay, both in beats.
// Where the camera makes a big move, the words are one short line, so there is time to read them.
// From cloudflared on, eight beats a stop puts every landing on the first beat of a bar.

// Every line is straight runs joined by true quarter circles, like bent tube.
function track(points, r) {
  const out = [points[0]], last = points.length - 1;
  for (let i = 1; i < last; i++) {
    const [a, b, c] = [points[i - 1], points[i], points[i + 1]];
    const la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]);
    // Two bends on one run share it, so each takes at most half.
    const d = Math.min(r, i === 1 ? la : la / 2, i === last - 1 ? lc : lc / 2);
    const u = [(a[0] - b[0]) / la, (a[1] - b[1]) / la], v = [(c[0] - b[0]) / lc, (c[1] - b[1]) / lc];
    for (let n = 0; n <= 32; n++) {
      const q = (n / 32) * (Math.PI / 2), m = d * (1 - Math.sin(q)), k = d * (1 - Math.cos(q));
      out.push([b[0] + u[0] * m + v[0] * k, b[1] + u[1] * m + v[1] * k]);
    }
  }
  return [...out, points[last]];
}
// A jump from one pod to the next: up, across and down.
const hop = (a, b, lift, r) => track([a, [a[0], lift], [b[0], lift], b], r);

function plan() {
  // Lines land right of center, clear of each machine's name.
  const g = spots, top = (id) => pt(g[id], 80, -1), lane = pt(g.node, 0, LANE)[1], bend = 7 * g.spa.s;
  const device = pt(g.you, ...(phone ? [69.5, 68.5] : [51.8, 47])), floor = pt(g.you, 0, phone ? 74 : 61.5)[1];
  const dip = row ? 340 : phone ? 214 : 252, turn = row ? 50 : phone ? 30 : 25;
  const door = pt(g.edge, 0, 40), jack = pt(g.rack, 460.8, 30.6);
  // The request rides two cords in the rack: the one from outside, then node 1's. Then it comes out at node 1.
  // Between them it is inside a box, so gaps lists the steps where it stays out of sight.
  // The last stretch is behind the panel, so it is a dashed line for the direction and not a cable.
  const down = (top('cloudflared')[0] - g.rack.x) / g.rack.s, flow = track([CORD[0][0], [256.5, CORD[0][0][1]], [256.5, 116], [down, 116], [down, 128.3]], 5);
  const runs = [[[460.8, 30.6]], CORD[4], CORD[0].toReversed(), flow].map((run) => run.map((p) => pt(g.rack, ...p))), wired = runs.flat();
  const gaps = runs.slice(0, -1).map(((n) => (run) => (n += run.length))(0));
  // A pod with some of its neighbors showing. Phones stay closer so the words stay readable.
  const near = (id) => (wide ? (phone ? box(g[id], -40, -42, 180, 146) : box(g[id], -50, -42, 200, 170)) : box(g[id], -24, -14, 148, 124));
  // The request is seen crossing from machine to machine, so this stop is the gap between two of them.
  const gap = [pt(g.node, 98, 0)[0], lane];
  // The cable goes in behind the top of the rack. The request is out of sight from there to the first cord.
  const roof = [jack[0], g.rack.y], street = track([door, ...(row ? [[850, door[1]], [850, 0], [jack[0], 0]] : [[380, door[1]], [380, 292], [jack[0], 292]]), roof], 50);
  const list = [
    { rect: phone ? box(g.you, 8, -4, 84, 118) : box(g.you, -8, -6, 116, 84), go: 2, hold: 0, late: 2, crumb: ['Your screen'], hops: [0],
      path: [device, device],
      head: "Encrypted before it leaves.", say: "" },
    { rect: box(g.edge, -5, -5, 110, 88), go: 3, hold: 6, crumb: ['Internet', 'Cloudflare'], hops: [1],
      path: track([device, [device[0], floor], [dip, floor], [dip, floor + 2 * turn], [dip + 2 * turn, floor + 2 * turn], [dip + 2 * turn, door[1]], door], turn),
      head: "Cloudflare checks it first.", say: "Attacks and bots stop here." },
    { rect: box(g.rack, -10, -10, 544, 332), go: 5, hold: 0, late: 1, through: true, crumb: ['Homelab'], hops: [2],
      path: [...street, jack], gaps: [street.length],
      head: "A tunnel, so no open ports.", say: "" },
    { rect: box(g.rack, -10, -10, 544, 332), go: 4, hold: 0, late: 3, crumb: ['Homelab', 'Node 1'], hops: [],
      path: wired, gaps, dashed: gaps.at(-1),
      head: "My homelab.", say: stats ? `Kubernetes runs ${VMS.reduce((n, [vm]) => n + (podsOn(vm) ?? 0), 0)} pods.` : 'It runs Kubernetes.' },
    { rect: near('cloudflared'), go: 4, hold: 4, crumb: ['Node 1', 'worker-2', 'cloudflared'], hops: [3],
      path: [wired.at(-1), top('cloudflared')],
      head: "The tunnel ends in a pod.", say: "It needs Traefik, so it asks DNS." },
    { rect: near('dns'), go: 4, hold: 4, crumb: ['Node 1', 'worker-1', 'CoreDNS'], hops: [4, 5],
      path: hop(top('cloudflared'), top('dns'), lane, bend),
      head: "DNS finds the Service.", say: "Pods come and go. A Service keeps one address." },
    { rect: box(g.node, 68, -5, 60, 34), go: 6, hold: 4, crumb: ['Node 1', 'worker-2 to worker-1', 'Pod network'], hops: [5],
      path: [...hop(top('dns'), top('cloudflared'), lane, bend), ...track([top('cloudflared'), [top('cloudflared')[0], lane], gap], bend)],
      head: "The pod network links machines.", say: "Cilium, my CNI plugin, carries it to worker-1." },
    { rect: near('traefik'), go: 4, hold: 4, crumb: ['Node 1', 'worker-1', 'Traefik'], hops: [6, 7],
      path: track([gap, [top('traefik')[0], lane], top('traefik')], bend),
      head: "Traefik picks the site.", say: "The control plane gave it the HTTPRoute ahead of time." },
    { rect: near('spa'), go: 4, hold: 4, crumb: ['Node 1', 'worker-3', 'roundtrip'], hops: [8],
      path: hop(top('traefik'), top('spa'), lane, bend),
      head: "This pod served your page.", say: "Now it asks homelab-stats for live numbers." },
    { rect: wide ? (phone ? box(g.spa, -10, -42, 221, 146) : box(g.spa, -30, -42, 261, 170)) : box(g.spa, -2, -22, 205, 124), go: 4, hold: 6, crumb: ['Node 1', 'worker-3', 'homelab-stats'], hops: [9, 10, 11],
      path: hop(top('spa'), pt(g.api, 64, -1), lane, bend),
      head: "Istio checks both IDs.", say: "Then my Go app answers." },
  ];
  let at = 0;
  stops = list.map((s) => { const d = at, go = s.go * BEAT, a = d + go; at = a + s.hold * BEAT; return { ...s, go, depart: d, arrive: a, leave: at, len: lengths(s.path, s.gaps) }; });
  tOut = at;
  T = tOut + BACK + 2 * BEAT;
}
// A gap counts as a short step however far apart its ends are.
function lengths(p, gaps = []) {
  const l = [0];
  for (let i = 1; i < p.length; i++) l.push(l[i - 1] + (gaps.includes(i) ? 24 : Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])));
  return l;
}
function along(s, p) {
  boxed = false;
  const total = s.len.at(-1);
  if (!total) return s.path[0];
  const d = clamp(p) * total;
  let i = 1;
  while (i < s.len.length - 1 && s.len[i] < d) i++;
  boxed = !!s.gaps?.includes(i) && d < s.len[i];
  const f = (d - s.len[i - 1]) / (s.len[i] - s.len[i - 1] || 1);
  return [mix(s.path[i - 1][0], s.path[i][0], f), mix(s.path[i - 1][1], s.path[i][1], f)];
}

// How far along its path the request is, from 0 to 1. It starts and lands softly.
// through: it rolls into the next leg at full speed, so the rack has no stop at the patch panel.
function pace(i, time) {
  const s = stops[i], before = stops[i - 1], x = clamp((time - s.depart) / s.go);
  if (s.through) return x * x * (2 - x);
  if (!before?.through) return ease(x);
  const b = Math.min(3, (before.len.at(-1) / before.go) * (s.go / s.len.at(-1)));
  return x * (b + x * (3 - 2 * b + x * (b - 2)));
}

// ---- Camera ----

// Each view fits a box into the part of the screen the words leave free.
function free() {
  if (wide) {
    const top = panel() + 32 * ui, w = W - 48, h = H - top - 16;
    // On a big screen the picture stops growing and sits in the middle.
    const fw = Math.min(w, 1100 * ui), fh = Math.min(h, 800 * ui);
    return { x: (W - fw) / 2, y: top + (h - fh) / 2, w: fw, h: fh };
  }
  return { x: 12, y: inset.top + 84, w: W - 24, h: H - 236 - inset.bottom - inset.top - 112 };
}
// The whole route, under the title at the start and the end.
const all = () => (row ? { x: -20, y: -10, w: 1532, h: 430 } : { x: -8, y: -12, w: 636, h: 722 });
// Where the three lines of the title end on a narrow screen.
const titleEnd = () => 48 + 3 * clamp(0.096 * W, 34, 72);
const openView = () => view(all(), wide ? { x: (W - reach()) / 2, y: H * lid(), w: reach(), h: H * (1 - lid()) - 46 } : { x: 10, y: inset.top + titleEnd(), w: W - 20, h: H - inset.top - inset.bottom - titleEnd() - 184 });
const zoomedOut = () => view(all(), wide ? { ...free(), x: (W - reach()) / 2, w: reach() } : free());
// How wide the whole route may get. It matches the bar of words.
const reach = () => Math.min(W - 48, 1480 * ui);
// The height of the bar of words on a wide screen.
const panel = () => (H < 480 ? 96 : 138) * ui;
// The share of a wide screen the title gets.
const lid = () => (!row ? 0.27 : H < 480 ? 0.54 : H < 760 ? 0.48 : 0.42);
function view(r, f) {
  const s = Math.min(f.w / r.w, f.h / r.h);
  return { x: r.x + r.w / 2, y: r.y + r.h / 2, w: 1000 / s, fx: f.x + f.w / 2, fy: f.y + f.h / 2 };
}
// The smooth zoom from van Wijk and Nuij: it pulls out, crosses and drops in at an even speed.
function flight(a, b, p) {
  const rho = 1.25, r2 = rho * rho, dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy, d = Math.sqrt(d2);
  const line = { fx: mix(a.fx, b.fx, p), fy: mix(a.fy, b.fy, p) };
  if (d < 1e-6 * Math.min(a.w, b.w)) return { ...line, x: b.x, y: b.y, w: a.w * (b.w / a.w) ** p };
  const b0 = (b.w * b.w - a.w * a.w + r2 * r2 * d2) / (2 * a.w * r2 * d), b1 = (b.w * b.w - a.w * a.w - r2 * r2 * d2) / (2 * b.w * r2 * d);
  const r0 = -Math.asinh(b0), r1 = -Math.asinh(b1), S = (r1 - r0) / rho, s = p * S;
  const u = (a.w / (r2 * d)) * (Math.cosh(r0) * Math.tanh(rho * s + r0) - Math.sinh(r0));
  return { ...line, x: a.x + u * dx, y: a.y + u * dy, w: (a.w * Math.cosh(r0)) / Math.cosh(rho * s + r0) };
}
const stopAt = (time) => { let i = 0; while (i < stops.length - 1 && time >= stops[i + 1].depart) i++; return i; };
const viewOf = (i) => (i < 0 ? openView() : view(stops[i].rect, free()));

function cameraAt(time) {
  if (!started) return openView();
  if (time >= tOut) {
    // A narrow screen shows the way back above its card, then settles into the end page as the card fades.
    const above = !wide, home = ease(clamp((time - tOut) / BACK));
    if (above && time > tOut + BACK) return flight(zoomedOut(), openView(), ease(clamp((time - tOut - BACK) / (T - tOut - BACK))));
    return flight(viewOf(stops.length - 1), above ? zoomedOut() : openView(), home);
  }
  const i = stopAt(time), s = stops[i];
  // The camera stands still at a stop, so the words stay sharp.
  if (time >= s.arrive) return viewOf(i);
  return flight(viewOf(i - 1), viewOf(i), ease((time - s.depart) / s.go));
}
// How far the request is into a cable on the way back, and whether it is inside a box, out of sight.
let cabled = 0, boxed = false;
function requestAt(time) {
  cabled = 0;
  if (!started) return stops[0].path[0];
  if (time < tOut) {
    const i = stopAt(time);
    return along(stops[i], pace(i, time));
  }
  // On the way back the request climbs the same path at the pace the view opens up.
  const p = clamp((time - tOut) / BACK), w = cameraAt(Math.min(time, tOut + BACK)).w;
  let hi = viewOf(stops.length - 1).w;
  for (let i = stops.length - 1; i > 3; i--) {
    const up = Math.max(hi * 1.3, viewOf(i - 1).w);
    if (w < up) return along(stops[i], 1 - clamp(Math.log(w / hi) / Math.log(up / hi)));
    hi = up;
  }
  const q = ease(clamp((time - tOut - pullStart(hi)) / (T - 0.3 - tOut - pullStart(hi)))) * 3;
  cabled = step(0, 0.2, q);
  const back = Math.min(2, Math.floor(q));
  return along(stops[3 - back], 1 - (q - back));
}
// The second of the return when the rack is back in full view.
const pulls = new Map();
function pullStart(w) {
  const key = `${W}x${H}`;
  if (!pulls.has(key)) { let s = 0; while (s < BACK && cameraAt(tOut + s).w < w) s += 0.05; pulls.set(key, s); }
  return pulls.get(key);
}

// ---- Drawing ----

// trip is the camera before any zooming out.
let cam, trip, scale, bar = -999;
const toScreen = (x, y) => [cam.fx + (x - cam.x) * scale, cam.fy + (y - cam.y) * scale];
// Works from the corner of each part, so numbers stay small and text stays still at deep zoom.
function at(g, draw) {
  const [x, y] = toScreen(g.x, g.y), k = scale * g.s;
  ctx.save();
  ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * x, dpr * y);
  draw(k);
  ctx.restore();
}
function seen(b) {
  const [x, y] = toScreen(b.x, b.y);
  return x < W && y < H && x + b.w * scale > 0 && y + b.h * scale > 0;
}
// A flat shape. px is the outline in screen pixels, so lines stay crisp at every zoom.
function shape(x, y, w, h, { fill, line, px = 1.5, k = 1, r = 0, alpha = 1 } = {}) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (line) { const a = ctx.globalAlpha; ctx.globalAlpha = a * alpha; ctx.strokeStyle = line; ctx.lineWidth = (px * far) / k; ctx.stroke(); ctx.globalAlpha = a; }
}
function strokes(path, px, k, alpha = 1, color = C.ink) {
  const a = ctx.globalAlpha; ctx.globalAlpha = a * alpha; ctx.strokeStyle = color; ctx.lineWidth = (px * far) / k; ctx.stroke(path); ctx.globalAlpha = a;
}
const widths = new Map();
// Draws at 100px and scales down, so tiny sizes keep their shape. Shrinks to fit when asked.
function text(str, x, y, size, color, { font = SANS, weight = 700, fit = 0, align = 'left', k = 99 } = {}) {
  const face = `${weight} 100px ${font}`, key = face + str;
  ctx.font = face;
  if (!widths.has(key)) widths.set(key, ctx.measureText(str).width);
  const s = Math.min(size, fit ? (100 * fit) / widths.get(key) : size), px = s * k;
  if (px < 2.5) return;
  ctx.save();
  ctx.globalAlpha *= clamp((px - 2.5) / 3);
  ctx.translate(x, y); ctx.scale(s / 100, s / 100);
  // Words fade out before they slide under the top bar, so none show cut in half.
  const m = ctx.getTransform();
  ctx.globalAlpha *= step(bar, bar + 10, (m.f - 72 * m.d) / dpr);
  ctx.fillStyle = color; ctx.textAlign = align; ctx.fillText(str, 0, 0);
  ctx.restore();
}
// Blends two hex colors.
const blend = (a, b, p) => `rgb(${[1, 3, 5].map((i) => Math.round(mix(parseInt(a.slice(i, i + 2), 16), parseInt(b.slice(i, i + 2), 16), p))).join()})`;
// Grows from nothing to full size with one soft bounce. x is in beats.
const spring = (x) => (x <= 0 ? 0 : calm ? 1 : 1 - Math.exp(-5 * x) * Math.cos(7 * x));
// The cat keeps one clock from the first page to the last, so its head never skips a beat.
// While the trip runs, that clock slides into step with it. While the trip is paused, the head comes to rest.
const FACE = 144, FACES = 7;
const cat = Object.assign(new Image(), { src: 'cat.png' });
let pulse = 0, nod = 0;
function moveCat(dt) {
  const riding = started && !ended, going = riding && playing && !drawerOpen && !rush && !jump;
  pulse += dt / BEAT;
  if (going) { const off = t / BEAT - pulse; pulse += (off - Math.round(off)) * (1 - Math.exp(-dt * 3)); }
  nod += ((!calm && (!riding || going || rush || jump) ? 1 : 0) - nod) * (1 - Math.exp(-dt * 5));
  // The clip's head goes down over seven frames. Playing them down and back up makes a loop with no seam.
  // Two neighbors are mixed, so the head moves smoothly between frames.
  const pen = $('cat').getContext('2d'), f = nod * (0.5 + 0.5 * Math.cos(2 * Math.PI * pulse)) * (FACES - 1), a = Math.min(FACES - 2, Math.floor(f));
  if (!cat.naturalWidth) return;
  pen.clearRect(0, 0, FACE, FACE);
  pen.globalCompositeOperation = 'lighter';
  for (const [n, part] of [[a, 1 - f + a], [a + 1, f - a]]) { pen.globalAlpha = part; pen.drawImage(cat, n * FACE, 0, FACE, FACE, 0, 0, FACE, FACE); }
}
// Each stop pops in one new thing on each beat. n counts the beats from the landing.
const hit = (i, n) => (started ? spring((t - stops[i].arrive) / BEAT - n + 0.1) : 0);
// Draws something at its growing size, around its own center.
function grow(size, x, y, draw) {
  if (!size) return;
  ctx.save(); ctx.translate(x, y); ctx.scale(size, size); ctx.translate(-x, -y); draw(); ctx.restore();
}
// A small bounce as the request lands.
const pop = (i) => { const x = started && !calm && t < tOut ? t - stops[i].arrive : -1; return (x > 0 && x < 1.2 ? 1 + 0.035 * Math.exp(-4 * x) * Math.sin(16 * x) : 1); };
// How lit a stop is: 1 while the request is there, 0 before and after.
const lit = (i) => (!started || t >= tOut ? 0 : step(stops[i].arrive - 0.5, stops[i].arrive, t) * (1 - step(stops[i].leave, stops[i].leave + 0.5, t)));

// Lines keep the same thickness on screen at every zoom.
function line(points, color, px, alpha = 1, dash = []) {
  if (points.length < 2) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.beginPath();
  points.forEach((p, i) => { const [x, y] = toScreen(...p).map((v) => clamp(v, -9000, 9000)); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
  ctx.globalAlpha = alpha; ctx.lineWidth = px * far; ctx.strokeStyle = color; ctx.lineJoin = ctx.lineCap = 'round'; ctx.setLineDash(dash); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
}
// Outside, the clear cable is always there and fills with lime behind the request.
// Inside the rack only the current hop shows, and it fades as the next one starts.
function leg(i) {
  const s = stops[i], indoors = i > 2, px = i > 3 ? 5.5 : bore() - 2.6;
  if (!indoors) tube(s.path);
  if (!started || t <= s.depart) return;
  const seenFor = indoors ? 1 - step(Math.max(s.arrive, s.leave - 0.4), s.leave + 0.3, t) : 1;
  if (!seenFor) return;
  const p = pace(i, t), d = p * s.len.at(-1);
  let from = 0;
  for (const end of [...(s.gaps ?? []), s.path.length]) {
    if (s.len[from] < d) line([...s.path.slice(from, end).filter((_, n) => s.len[from + n] < d), ...(end < s.path.length && d >= s.len[end - 1] ? [] : [along(s, p)])], C.lime, ...(from === s.dashed ? [px * 0.55, seenFor, [px * 0.9, px * 1.5].map((v) => v * far)] : [px, seenFor]));
    from = end;
  }
}

// The stop you are at goes dark with a lime edge. It stands out without a white glare in a dark room.
const edge = (a) => ({ line: blend(C.ink, C.lime, a), px: 2.5 + 2 * a });
// A note on the start page says whose screen this is.
const SWOOP = phone ? new Path2D('M114 17C113 36 102 46 86 42M94 37L85 41.5L92 49') : new Path2D('M92 -14C106 -13 109 3 97 11M98 3.5L96.5 11.5L104.5 11.5');
function drawNote(k) {
  const a = started ? 1 - step(0, BEAT, t) : 1;
  if (!a) return;
  ctx.save(); ctx.globalAlpha = a;
  if (phone && !wide) { text('You are', 87, 12, 9.5, C.ink, { k, weight: 800 }); text('here', 87, 22.5, 9.5, C.ink, { k, weight: 800 }); }
  else if (phone) text('You are here', 100, 10, 15, C.ink, { k, weight: 800 });
  else text('You are here', 36, -10.5, 8.6, C.ink, { k, weight: 800, fit: 52 });
  if (phone && !wide) ctx.translate(-6, 11);
  ctx.lineCap = ctx.lineJoin = 'round'; strokes(SWOOP, 2.5, k);
  ctx.restore();
}
// The drawn button shows up once the trip starts, so the start page has one button.
// A drawn pointer clicks it on the beat, so nobody thinks they have to press it again.
const ARROW = new Path2D('M0 0V7.4L1.7 5.8L2.9 8.6L4.2 8L3 5.3H5.3Z');
// The drawn button shrinks away as the end page comes up, so that page has one button and one cat too.
const drawn = () => (started ? 1 - step(T - 0.6, T - 0.1, t) : 0);
const press = () => 1 - 0.1 * Math.exp(-(((6 * (t - stops[0].arrive)) / BEAT) ** 2));
function drawPointer(x, y, k) {
  const come = calm ? 1 : ease(clamp(t / (stops[0].arrive - 0.2 * BEAT))), a = step(0, 0.5 * BEAT, t) * (1 - step(stops[0].leave, stops[0].leave + BEAT, t));
  if (!a) return;
  ctx.save(); ctx.globalAlpha = a; ctx.translate(x + 26 * (1 - come), y + 22 * (1 - come)); ctx.scale(press(), press());
  if (phone) shape(-6, -6, 12, 12, { fill: '#ffffffb0', line: C.darkest, k, px: 2, r: 6 });
  else { ctx.lineJoin = 'round'; strokes(ARROW, 6, k); ctx.fillStyle = C.darkest; ctx.fill(ARROW); }
  ctx.restore();
}
function drawYou(k) {
  const o = { k }, rim = edge(lit(0));
  const L = { line: C.ink, k };
  drawNote(k);
  if (phone) {
    shape(19, -1, 62, 114, { ...L, ...rim, fill: C.darkest, r: 10 });
    shape(22.5, 2.5, 55, 107, { ...L, fill: C.deep, px: 1, r: 7, alpha: 0.6 });
    shape(41, 5.5, 18, 5, { fill: C.darkest, r: 2.5 });
    shape(17.6, 24, 1.4, 9, { fill: C.ink }); shape(17.6, 36, 1.4, 9, { fill: C.ink }); shape(81, 30, 1.4, 14, { fill: C.ink });
    shape(27, 14, 46, 7, { fill: C.darkest, r: 3.5 }); text(SITE, 50, 18.8, 3.4, C.ink, { ...o, weight: 600, fit: 40, align: 'center' });
    text('Round Trip', 28, 58 - 15 * drawn(), 9, C.ink, { ...o, weight: 800, fit: 44 });
    if (started) grow(press() * drawn(), 50, 61.5, () => { shape(29.5, 54.5, 41, 14, { fill: C.lime, r: 7 }); text('Send it', 59.4, 64.1, 7.6, C.darkest, { ...o, weight: 800, align: 'right' }); ctx.drawImage($('cat'), 60.2, 57.7, 7.6, 7.6); });
    shape(41, 105, 18, 1.2, { fill: C.ink, r: 0.6 });
    if (started) drawPointer(66, 64.5, k);
    return;
  }
  shape(6, 0, 88, 58, { ...L, ...rim, fill: C.darkest, r: 3 });
  shape(9.5, 3.5, 81, 51, { ...L, fill: C.deep, px: 1, r: 1, alpha: 0.6 });
  shape(-4, 58, 108, 7, { ...L, ...rim, fill: C.darkest, r: 2 }); shape(38, 58, 24, 2.4, { ...L, px: 1, r: 1 });
  shape(9.5, 3.5, 81, 7, { fill: C.darkest }); for (let i = 0; i < 3; i++) shape(12 + i * 3.4, 6, 2, 2, { ...L, px: 1, r: 1 });
  shape(25, 5, 50, 4, { ...L, px: 1, r: 2, alpha: 0.6 }); text(SITE, 50, 7.9, 2.5, C.ink, { ...o, weight: 500, align: 'center' });
  text('Round Trip', 15, 36 - 8 * drawn(), 10.5, C.ink, { ...o, weight: 800, fit: 70 });
  if (!started) return;
  grow(press() * drawn(), 34, 42, () => { shape(15, 36.5, 38, 11, { fill: C.lime, r: 5.5 }); text('Send it', 42.6, 44.4, 7, C.darkest, { ...o, weight: 800, align: 'right' }); ctx.drawImage($('cat'), 43.6, 38.4, 7, 7); });
  drawPointer(49.5, 44.5, k);
}

// site: the airport code of the Cloudflare site that took this request, from the end of its cf-ray header.
// city: what Cloudflare wrote on this request. The page can't read its own request, so homelab-stats reads it back.
let site = '', city = '<your city>';
function drawEdge(k) {
  const o = { k }, a = lit(1), slot = blend(C.darkest, C.deep, a);
  shape(0, 0, 100, 78, { ...edge(a), fill: blend(C.deep, C.darkest, a), k, r: 7 });
  text('Cloudflare', 6, 14, 10, C.ink, { ...o, weight: 800 }); text(site, 94, 14, 5.4, C.sub, { ...o, align: 'right', weight: 600 });
  [['Is it an attack?', 'No'], ['Is it a bot?', 'No']].forEach(([q, ans], i) => {
    const y = 21 + i * 13, size = hit(1, i + 1);
    shape(6, y, 88, 10.6, { fill: slot, r: 3 }); text(q, 10, y + 7, 5, C.ink, { ...o, weight: 600 });
    shape(77, y + 1.8, 14, 7, { line: C.ink, k, px: 1, alpha: 0.5, r: 3.5 });
    grow(size, 84, y + 5.3, () => { shape(77, y + 1.8, 14, 7, { fill: C.lime, r: 3.5 }); text(ans, 84, y + 7, 4.8, C.darkest, { ...o, align: 'center', weight: 800 }); });
  });
  shape(6, 48, 88, 24, { fill: slot, r: 4 }); text('Added to your request', 10, 54.5, 3.9, C.soft, { ...o, weight: 600 });
  ['cf-connecting-ip: <your address>', `cf-ipcity: ${city}`].forEach((l, i) => { grow(hit(1, i + 3), [50, 36][i], 60 + i * 6.6, () => text(l, 10, 61.4 + i * 6.6, 3.9, C.lime, { ...o, font: MONO, weight: 600, fit: 80 })); });
}

// The rack's fine lines. Coordinates come from docs/homelab-2/rack.html in the homelab repo.
const NODES = [[53.7, 128.3], [274.3, 128.3], [53.7, 217.2], [274.3, 217.2]];
const JACKS = [...Array(8).keys()].map((i) => 296.6 + i * 19.5).concat(452.6), PORTS = [...Array(8).keys()].map((i) => 296.4 + i * 17.05).concat(441.6);
const GRAIN = new Path2D(), SCREWS = new Path2D(), PLUGS = new Path2D(), VENTS = new Path2D(), SLASH = new Path2D();
for (let i = 0; i < 5; i++) {
  const o = 3 + i * 3.1, bow = [2, -1.4, 1, -2, 1.5][i];
  GRAIN.addPath(new Path2D(`M22 ${o}C180 ${o + bow} 330 ${o - bow} 502 ${o}M22 ${285.7 + o}C160 ${285.7 + o - bow} 350 ${285.7 + o + bow} 502 ${285.7 + o}M${o} 2C${o + bow} 100 ${o - bow} 210 ${o} 302M${505 + o} 2C${505 + o - bow} 90 ${505 + o + bow} 200 ${505 + o} 302`));
}
for (const x of [28, 497]) for (const y of [26, 101, 115, 189, 204, 278]) SCREWS.addPath(new Path2D(`M${x - 2.8} ${y}a2.8 2.8 0 1 0 5.6 0a2.8 2.8 0 1 0 -5.6 0M${x - 1.4} ${y}h2.8M${x} ${y - 1.4}v2.8`));
JACKS.forEach((x) => PLUGS.addPath(new Path2D(`M${x} 30.6h16.5v21h-16.5zM${x + 3.3} 34.6h9.9v12.5h-9.9z`)));
PORTS.forEach((x) => PLUGS.addPath(new Path2D(`M${x} 83h14v12h-14zM${x + 4.6} 91.6h4.8v2.4h-4.8z`)));
// The patch cords: nodes 1 to 4, then the one that comes in from outside. Each hangs in its own curve.
const CORD = [0, 1, 2, 3, 8].map((i, n) => {
  const a = [JACKS[i] + 8.2, 47], b = [PORTS[i] + 7, 88], bow = [11, 8, 12, 9, 13][n];
  return [...Array(21).keys()].map((q) => { const p = q / 20, m = 1 - p, at = (w, x, y, z) => m ** 3 * w + 3 * m * m * p * x + 3 * m * p * p * y + p ** 3 * z; return [at(a[0], a[0] - bow, b[0] - bow, b[0]), at(a[1], 62, 72, b[1])]; });
});
VENTS.addPath(new Path2D('M6 5 H100 L84 30 H6 Z M118 5 H190 V43 H136 L150 30 H104 Z'));
for (let x = -60; x < 210; x += 3.2) SLASH.addPath(new Path2D(`M${x} 48L${x + 40} 0`));

function drawRack(k) {
  const L = { line: C.ink, k }, fine = clamp((k - 0.35) / 0.6);
  shape(0, 0, 524, 304.7, { ...L, fill: C.deep, px: 2.5, r: 9 });
  if (fine) strokes(GRAIN, 1, k, 0.18 * fine);
  shape(19, 19, 486, 266.7, { ...L, fill: C.darkest, px: 2, r: 4 });
  for (const y of [107.6, 196.6]) shape(19, y, 486, 0.01, L);
  if (fine) strokes(SCREWS, 1, k, 0.6 * fine);
  shape(262, 20, 0.01, 87, { ...L, px: 1, alpha: 0.6 });
  at(inside(spots.rack, 40.7, 24, 1), drawKiosk);
  shape(272.3, 68, 213, 33.6, { ...L, fill: C.field, r: 3 });
  if (fine) { strokes(PLUGS, 1.2, k, 0.85 * fine); }
  if (fine) drawCables(k, fine);
  for (let i = 1; i < 4; i++) at(inside(spots.rack, ...NODES[i], 1), (kn) => face(kn, i));
}

// A clear cable: two thin walls with room for the light inside.
const bore = () => clamp((scale * 6) / far, 4.5, 11);
function tube(points, alpha = 1) {
  line(points, C.ink, bore(), alpha);
  line(points, blend(C.field, C.darkest, 0.45), bore() - 2.6, alpha);
}
function drawCables(k, fine) {
  const onScreen = (points) => points.map((p) => pt(spots.rack, ...p));
  // Two lights over each port, as on a real switch: one steady for a link and one that flickers with traffic.
  // Ports with no cord stay dark. The green is a shade under the button's, so the button and the request stay brightest.
  const glow = '#66b800', off = blend(C.field, C.darkest, 0.35);
  PORTS.forEach((x, i) => {
    const live = i < 4 || i === 8, tick = Math.floor(performance.now() / 240), busy = calm || Math.abs(Math.sin(tick * 12.9898 + i * 78.233) * 43758.5453) % 1 > 0.45;
    shape(x + 0.6, 79, 4.6, 2.6, { fill: live ? glow : off, r: 0.6 });
    shape(x + 8.8, 79, 4.6, 2.6, { fill: live && busy ? glow : off, r: 0.6 });
  });
  // The cords hang in front of the switch, so they cover the lights behind them.
  CORD.forEach((c) => { ctx.save(); tube(onScreen(c), fine); ctx.restore(); });
}

// The clear plugs, with their pins. They sit over the light in the cables.
function drawPlugs(k) {
  const fine = clamp((k - 0.35) / 0.6);
  if (fine) CORD.forEach((c) => {
    ctx.globalAlpha = fine;
    for (const [x, y] of [[c[0][0], c[0][1] - 8], [c.at(-1)[0], c.at(-1)[1] - 4]]) {
      shape(x - 4.2, y, 8.4, 9, { fill: C.soft, line: C.ink, k, px: 1, r: 1.4 });
      for (let i = 0; i < 4; i++) shape(x - 2.9 + i * 1.7, y + 1.2, 0.8, 3.2, { fill: C.darkest });
    }
  });
}

// The screen on the rack plays two of its real Grafana pages, laid out at its real 1280 by 400.
// The numbers are the ones mattjarrett.dev already shows: no visitors, addresses, versions or guest names.
const K = { page: '#1e273d', card: '#141a24', off: '#1b2330', label: '#8a97ab', white: '#f2f2ec', cyan: '#19e0e6', blue: '#4a82ff', pink: '#ff2ec4' };
const PAGE_SECONDS = 12 * BEAT;
// The screen's clock follows the ride, and keeps going on the start and end pages.
let wall = 0;
let stats = null;
// The words at node 1 hold the live count, so the stops are planned again.
function learn(d) { stats = d; plan(); }
fetch(TARGET).then((r) => (r.ok ? r.json() : null)).then((d) => { if (d && !stats) learn(d); }).catch(() => {});
function drawKiosk(k) {
  shape(0, 0, 210, 80, { fill: K.page, line: C.ink, k, px: 2, r: 4 });
  const s = 204 / 1280, clock = calm ? PAGE_SECONDS - 0.01 : wall, page = calm ? 0 : Math.floor(clock / PAGE_SECONDS) % 2;
  ctx.translate(3, 8); ctx.scale(s, s);
  const o = { k: k * s, weight: 500 }, p = ease(clamp((clock % PAGE_SECONDS) / 1.2));
  text('homelab', 20, 34, 26, K.white, o);
  shape(166, 19, 14, 14, { fill: [K.blue, K.pink][page], r: 7 }); text(['Cluster', 'Pods'][page], 193, 34, 26, K.label, o);
  if (stats) [clusterPage, podsPage][page](stats.perNode.filter((n) => n.role !== 'host'), p, o, clock);
}
const machine = (name) => (name.startsWith('fleet-hub') ? 'fleet-hub' : name.includes('control') ? 'control plane' : name.replace(/.*worker-/, 'worker '));
function clusterPage(vms, p, o, clock) {
  const host = stats.perNode.find((n) => n.role === 'host');
  text(`node-1  ·  Proxmox VE${host ? `  ·  ${host.cores} threads` : ''}`, 20, 60, 14, K.label, o);
  if (host?.temperatureC != null) { text('CPU temperature', 1010, 34, 15, K.label, { ...o, align: 'right' }); text(`${Math.round(host.temperatureC)} °C`, 1022, 35, 21, K.white, o); }
  text('VMs', 1200, 34, 15, K.label, { ...o, align: 'right' }); text(String(vms.length), 1212, 35, 21, K.white, o);
  // Node 1, with a dashed arrow running to each machine on it.
  for (let i = 0; i < 3; i++) shape(32, 207 + i * 12, 30, 9, { line: K.blue, k: o.k, px: 1.2, r: 2 });
  text('node-1', 47, 262, 16, K.white, { ...o, align: 'center' });
  vms.forEach((n, i) => {
    const y = 90 + i * 61.5, tip = [130, y + 18], turn = Math.atan2(tip[1] - 224, tip[0] - 72);
    ctx.beginPath(); ctx.moveTo(72, 224); ctx.lineTo(...tip); ctx.setLineDash([8, 6]); ctx.lineDashOffset = -clock * 24;
    ctx.strokeStyle = K.cyan; ctx.lineWidth = 2; ctx.stroke(); ctx.setLineDash([]);
    ctx.save(); ctx.translate(...tip); ctx.rotate(turn); ctx.beginPath(); ctx.moveTo(4, 0); ctx.lineTo(-14, -8); ctx.lineTo(-14, 8); ctx.fillStyle = K.cyan; ctx.fill(); ctx.restore();
    text(machine(n.name), 143, y + 11, 20, K.white, o); text(`${n.pods} pods`, 143, y + 31, 15, K.pink, o);
    graph('CPU', n.cpu, 280, y - 9, 356, 52, K.cyan, p, o); graph('Memory', n.memory, 646, y - 9, 356, 52, K.blue, p, o);
  });
  flow(['Network in', 'Network out'], [stats.network.in, stats.network.out], 1019, 84, p, o);
  flow(['Disk read', 'Disk write'], [stats.disk.read, stats.disk.write], 1019, 236, p, o);
}
// The last day as a line over a dim fill, from 0 to the given top.
function trace(list, x, y, w, h, top, color, p) {
  const at = (v, i) => [x + (i / (list.length - 1)) * w, y + h - (v / top) * h];
  const pts = list.map((v, i) => (v == null ? null : at(v, i))).filter(Boolean);
  if (pts.length < 2) return;
  ctx.save(); ctx.beginPath(); ctx.rect(x, y - 2, w * p, h + 4); ctx.clip();
  ctx.beginPath(); pts.forEach((q) => ctx.lineTo(...q)); ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.lineTo(pts.at(-1)[0], y + h); ctx.lineTo(pts[0][0], y + h); ctx.fillStyle = color; ctx.globalAlpha *= 0.3; ctx.fill(); ctx.restore();
}
const newest = (list) => list.findLast((v) => v != null);
function graph(name, list, x, y, w, h, color, p, o) {
  trace(list, x, y + 28, w, h - 28, 100, color, p);
  text(name, x + 8, y + 14, 14, K.white, o);
  if (newest(list) != null) text(`${Math.round(newest(list))}%`, x + w - 8, y + 32, 30, color, { ...o, align: 'right' });
}
const speed = (v) => (v >= 1e6 ? `${(v / 1e6).toFixed(1)} MB/s` : `${(v / 1e3).toFixed(1)} kB/s`);
function flow(names, lists, x, y, p, o) {
  const top = Math.max(...lists.flat().filter((v) => v != null));
  if (!Number.isFinite(top)) return;
  lists.forEach((list, i) => {
    const color = [K.cyan, K.pink][i];
    text(names[i], x + i * 127, y + 18, 14, K.white, o);
    if (newest(list) != null) text(speed(newest(list)), x + i * 127, y + 40, 17, color, o);
    trace(list, x, y + 66, 236, 60, top, color, p);
  });
}
// One pink square per running pod, stacked from the bottom.
function podsPage(vms, p, o) {
  shape(21, 60, 236, 306, { fill: K.card, r: 12 }); shape(38, 78, 30, 10, { fill: K.pink, r: 4 });
  text('Pods running', 38, 114, 18, K.label, o); text(String(Math.round(vms.reduce((n, v) => n + v.pods, 0) * p)), 38, 330, 84, K.white, o);
  text('fleet-hub', 284, 21, 18, K.white, o); text('prod-a', 440, 21, 18, K.white, o);
  shape(280, 28, 146, 9, { fill: '#5b6678' }); shape(436, 28, 826, 9, { fill: '#5b6678' });
  let x = 280;
  vms.forEach((n, i) => {
    const cols = i ? 8 : 6, rows = 12, w = i ? 200 : 146, c = w / cols;
    text(machine(n.name).replace('fleet-hub', 'control plane'), x + 4, 57, 15, K.white, { ...o, fit: w - 46 }); text(String(n.pods), x + w - 4, 57, 15, K.label, { ...o, align: 'right' });
    for (const lit of [0, 1]) {
      ctx.beginPath();
      for (let j = lit ? 0 : n.pods; j < (lit ? n.pods * p : cols * rows); j++) ctx.rect(x + (j % cols) * c, 370 - (Math.floor(j / cols) + 1) * 24.4, c - 2, 22.4);
      ctx.fillStyle = lit ? K.pink : K.off; ctx.fill();
    }
    x += w + (i ? 9 : 10);
  });
}

// The power button is lit, with a soft white glow around it.
function drawPower(k) {
  const glow = ctx.createRadialGradient(28, 36.5, 1.5, 28, 36.5, 5.5);
  glow.addColorStop(0, '#ffffff80'); glow.addColorStop(1, '#ffffff00');
  shape(22.5, 31, 11, 11, { fill: glow, r: 5.5 });
  shape(26, 34.5, 4, 4, { fill: C.ink, line: C.ink, k, px: 1, r: 2 });
}
function face(k, i) {
  const L = { line: C.ink, k };
  shape(0, 0, 196, 48, { ...L, fill: C.field, px: 2, r: 2.5 });
  if (k > 0.35) {
    ctx.save(); ctx.clip(VENTS); strokes(SLASH, 1, k, 0.3); ctx.restore();
    strokes(VENTS, 1, k);
    shape(10, 34, 9, 5, { ...L, px: 1, r: 0.8 }); drawPower(k);
    for (const x of [35, 51, 67]) { shape(x, 34, 12.5, 5, { ...L, px: 1, r: 0.6 }); shape(x + 1.5, 35.6, 9.5, 1.4, { ...L, px: 1 }); }
  }
  shape(85, 32.6, 33, 9, { fill: C.ink, r: 4.5 }); text(`NODE ${i + 1}`, 101.5, 39.2, 5.6, C.darkest, { weight: 800, align: 'center', k });
}
function drawNode(k) {
  shape(0, 0, 196, 48, { fill: C.deep, line: C.ink, k, px: 2, r: 1 });
  for (const [name] of VMS) at(spots[name], (kv) => drawVm(name, kv));
  shape(8, LANE - 0.55, 180, 1.1, { fill: blend(C.field, C.darkest, 0.45), line: C.ink, k, px: 1.3, r: 0.55 });
}

function drawVm(name, k) {
  const count = podsOn(name);
  shape(0, 0, 100, 100, { fill: C.darkest, line: C.ink, k, px: 2, r: 5 });
  text(name, 3, 7.4, 5.6, C.ink, { weight: 800, k, fit: 58 });
  if (count) text(`${count} pods`, 97, 7.4, 4.4, C.soft, { weight: 600, align: 'right', k });
  // One tile for each other pod. The ones on the path have their own cards.
  for (const [x, y, w, h] of spots[name].tiles.slice(0, count && count - BIG[name].length)) shape(x, y, w, h, { fill: C.deep, line: C.ink, k, px: 1, alpha: 0.4, r: 1.6 });
}

// Every pod on the path: its real name, its job in plain words, then what it does to the request.
const STOP_OF = { cloudflared: [4], dns: [5], traefik: [7], spa: [8, 9], api: [9] };
function card(id, k, name, job, inner, top = 31) {
  const h = spots[id].h, o = { k }, a = Math.max(...STOP_OF[id].map(lit)), p = pop(STOP_OF[id][0]);
  ctx.translate(50, h / 2); ctx.scale(p, p); ctx.translate(-50, -h / 2);
  shape(0, 0, 100, h, { ...edge(a), fill: blend(C.field, C.darkest, a), k, r: 7 });
  shape(6, -4.5, 17, 9, { fill: C.ink, r: 4.5 }); text('Pod', 14.5, 2, 5.6, C.darkest, { ...o, weight: 800, align: 'center' });
  text(name, 6, 16.5, 11.5, C.ink, { ...o, weight: 800, fit: 88 });
  text(job, 6, 25, 5.4, C.sub, { ...o, weight: 600, fit: 88 });
  shape(5, top, 90, h - top - 5, { fill: blend(C.darkest, C.deep, a), r: 4 });
  inner(o, h);
}
// A lime sign on the line. It names the Kubernetes part the request is using, and pops in as the request lands.
// Each one: stop, whose ruler it uses, x, y, size, kind and name.
const SIGNS = [[5, 'dns', 80, -12, 1, 'Service', 'kube-dns'], [6, 'node', 98, 0, 0.3, 'CNI', 'pod network'], [8, 'spa', 80, -12, 1, 'Service', 'roundtrip'], [9, 'spa', 123, -12, 1, 'Service', 'homelab-stats']];
function drawSign([i, id, x, y, small, kind, name]) {
  const size = small < 1 && !wide ? 1.4 * small : small;
  if (t >= tOut || t > stops[i].leave) return;
  at(spots[id], (k) => grow(hit(i, 0) * size, x, y, () => {
    const w = 15 + (kind.length + name.length) * 3.1, o = { k: k * size, weight: 800 };
    shape(x - w / 2, y - 5.5, w, 11, { fill: C.lime, line: C.darkest, k: k * size, px: 3, r: 5.5 });
    text(kind, x - w / 2 + 5, y + 2, 5.4, C.field, o); text(name, x + w / 2 - 5, y + 2, 5.4, C.darkest, { ...o, align: 'right' });
  }));
}
const mono = { font: MONO, weight: 600 };
const DRAW = {
  cloudflared: (k) => card('cloudflared', k, 'cloudflared', 'Home end of the Cloudflare tunnel', (o) => {
    text('Your request for', 10, 39.5, 4.4, C.soft, { ...o, weight: 600 });
    grow(hit(4, 1), 50, 46, () => text(SITE, 10, 48, 5, C.ink, { ...o, ...mono, fit: 80 }));
    text('goes to Traefik. Where is that?', 10, 56.5, 4.4, C.soft, { ...o, weight: 600 });
    grow(hit(4, 2), 29, 66, () => { shape(10, 60.5, 38, 11, { fill: C.lime, r: 5.5 }); text('Ask DNS', 14, 68.3, 6.6, C.darkest, { ...o, weight: 800 }); });
  }),
  dns: (k) => card('dns', k, 'CoreDNS', 'Looks up addresses by name', (o) => {
    text('cloudflared asks for', 10, 39, 4.4, C.soft, { ...o, weight: 600 });
    grow(hit(5, 1), 50, 44.5, () => text('traefik.kube-system.svc.cluster.local', 10, 46.5, 5, C.ink, { ...o, ...mono, fit: 80 }));
    text('CoreDNS replies with the Service', 10, 56.5, 4.4, C.soft, { ...o, weight: 600 });
    grow(hit(5, 2), 36, 63, () => text('10.103.88.130', 10, 65.5, 6.4, C.lime, { ...o, ...mono }));
    // Every cluster can use this same private range, and the internet has no route to it.
    grow(hit(5, 3), 46, 74, () => text('Only works inside my cluster.', 10, 76, 4.6, C.ink, { ...o, weight: 600, fit: 80 }));
  }),
  traefik: (k) => card('traefik', k, 'Traefik', 'The Gateway. One HTTPRoute per site', (o) => {
    ['mattjarrett.dev', 'jerks.mattjarrett.dev', SITE, 'launchpad.mattjarrett.dev', 'graph.mattjarrett.dev'].forEach((n, i) => {
      const y = 34 + i * 9.4, ours = i === 2, size = ours ? hit(7, 1) : 0;
      grow(size, 50, y + 4.3, () => shape(7, y, 86, 8.6, { fill: C.lime, r: 4.3 }));
      if (!ours) shape(10, y + 8.9, 80, 0.01, { line: C.ink, k, px: 1, alpha: 0.25 });
      text(n, 10, y + 6, 4.3, size > 0.5 ? C.darkest : C.soft, { ...o, ...mono, fit: 54 });
      if (ours) grow(hit(7, 2), 80, y + 4.3, () => text('HTTPRoute', 91, y + 5.9, 4.2, C.darkest, { ...o, weight: 800, align: 'right' }));
    });
  }),
  spa: (k) => card('spa', k, 'roundtrip', 'This site. nginx serves its pages', (o) => {
    text('nginx rule', 10, 50, 4.4, C.soft, { ...o, weight: 600 });
    grow(hit(8, 1), 35, 57, () => text('/api/stats/', 10, 60, 7.4, C.lime, { ...o, ...mono }));
    grow(hit(8, 2), 40, 67.5, () => text('goes to homelab-stats', 10, 69.5, 5.4, C.ink, { ...o, weight: 700, fit: 80 }));
  }, 41),
  api: (k) => card('api', k, 'homelab-stats', 'Counts what runs here. Written in Go', (o) => answer().forEach(([name, v], i) => grow(hit(9, i + 3), 50, 51 + i * 11, () => {
    text(name, 10, 53 + i * 11, 5.4, C.ink, { ...o, weight: 600, fit: 48 }); text(v, 90, 53 + i * 11, 6.4, C.lime, { ...o, ...mono, align: 'right' });
  })), 41),
};
// What homelab-stats said, in plain words.
const answer = () => (stats ? [['Pods running', String(stats.perNode.reduce((n, v) => n + (v.pods ?? 0), 0))], ['Machines ready', `${stats.nodes.ready} of ${stats.nodes.total}`], ['Apps up to date', `${stats.apps.synced} of ${stats.apps.total}`]] : []);
function drawLink(k) {
  // The locked line between this site and homelab-stats, with one certificate at each end.
  [[52, 'roundtrip'], [111, 'homelab-stats']].forEach(([x, who], n) => grow(hit(9, n + 1), x + 21, 34, () => {
    shape(x, 28.6, 42, 11, { fill: C.darkest, line: C.ink, k, px: 1.5, r: 5.5 });
    text('ID', x + 4, 35.9, 5, C.lime, { k, weight: 800 }); text(who, x + 12.5, 35.7, 4.6, C.ink, { k, weight: 700, fit: 27 });
  }));
}

// How far the trip has opened node 1. A jump waits until the camera is most of the way there.
function openAt() {
  const open = step(stops[3].arrive - 2 * BEAT, stops[3].arrive, t) * (1 - step(T - 1.6, T - 0.6, t));
  return jump ? mix(jump.open, open, step(0.5, 1, jump.p)) : open;
}
function dotAt() {
  const to = requestAt(t);
  return jump ? to.map((v, n) => mix(jump.dot[n], v, jump.p)) : to;
}
function draw() {
  const g = spots;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.globalAlpha = 1;
  ctx.fillStyle = C.field; ctx.fillRect(0, 0, W, H);
  leg(1); leg(2);
  if (seen(box(g.rack, -10, -10, 544, 330))) {
    const open = started ? step(0.62, 0.95, (scale * viewOf(3).w) / 1000) * openAt() : 0;
    at(g.rack, drawRack);
    if (open > 0) {
      at(g.node, drawNode);
      for (let i = 4; i < 9; i++) leg(i);
      for (const id of Object.keys(DRAW)) if (seen(box(g[id], 0, 0, 100, g[id].h))) at(g[id], DRAW[id]);
      leg(9);
      at(g.spa, drawLink);
      SIGNS.forEach(drawSign);
    }
    // Everything inside is already running. The front fades away to show it.
    if (open < 1) at(g.node, (k) => { ctx.globalAlpha = 1 - open; face(k, 0); });
    if (started && t >= stops[3].depart) leg(3);
    at(g.rack, drawPlugs);
  }
  if (seen(box(g.you, -10, -5, 120, 125))) at(g.you, drawYou);
  if (seen(box(g.edge, -2, -2, 105, 84))) at(g.edge, drawEdge);
  if (started) drawRequest();
}
// The request stretches as it speeds up and sends out a ring where it lands.
// It grows as it leaves the button and shrinks back in at the end, so no ball sits on the button.
function drawRequest() {
  const size = step(stops[0].leave, stops[0].leave + 0.6 * BEAT, t) * (1 - step(T - 0.6, T - 0.3, t));
  const [ox, oy] = toScreen(...(jump ? dotAt() : requestAt(Math.max(0, t - 0.04)))), [x, y] = toScreen(...dotAt());
  if (!size || (boxed && !jump)) return;
  const speed = Math.hypot(x - ox, y - oy), s = stops[stopAt(t)], since = started && t < tOut ? t - s.arrive : -1;
  // In a cable it is a pulse of light that fits between the walls. At a stop it is a ball again.
  const n = stopAt(t), wired = calm || jump ? 0 : t >= tOut ? cabled : n > 0 && n < 4 ? (stops[n - 1].through ? 1 : step(s.depart, s.depart + 0.2, t)) * (s.through ? 1 : 1 - step(s.arrive - 0.15, s.arrive, t)) : 0;
  const long = calm ? 1 : mix(1 + clamp(speed / 26, 0, 0.9), 2, wired);
  const bounce = since > 0 && !calm ? 1 + 0.45 * Math.exp(-5 * since) * Math.cos(15 * since) : 1, r = mix((wide ? 13 : 11) * bounce, bore() * 0.65, wired) * far * size;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (since > 0 && since < 2 * BEAT && playing && !calm) {
    const p = since / (2 * BEAT);
    ctx.beginPath(); ctx.arc(x, y, r + p * 40 * far, 0, 7); ctx.globalAlpha = 1 - p; ctx.lineWidth = 3 * far; ctx.strokeStyle = C.lime; ctx.stroke(); ctx.globalAlpha = 1;
  }
  ctx.beginPath(); ctx.ellipse(x, y, r * long, r / Math.sqrt(long), Math.atan2(y - oy, x - ox), 0, 7);
  ctx.fillStyle = C.lime; ctx.fill(); ctx.lineWidth = 4 * far * size * (1 - 0.6 * wired); ctx.strokeStyle = C.darkest; ctx.stroke();
}

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0);
  last = now;
  if (rush) {
    const p = clamp((now - rush.t0) / rush.dur);
    t = mix(rush.from, rush.to, ease(p));
    if (p === 1) rush = null;
  } else if (jump) {
    const p = clamp((now - jump.t0) / (2000 * BEAT));
    jump.p = jump.moving ? 1 - (1 - p) ** 3 : ease(p);
    if (p === 1) jump = null;
  } else if (started && playing && !drawerOpen && t < T) t = Math.min(T, t + dt);
  // Zooming out never stops the trip. The next stop pulls the camera back in.
  const place = t >= tOut ? 'back' : stopAt(t);
  if (place !== zoomAt) { zoomAt = place; setZoom(0); $('zoom').hidden = place === 'back'; }
  zoom = calm ? zoomTo : zoom + (zoomTo - zoom) * (1 - Math.exp(-dt * 5));
  trip = cam = jump ? flight(jump.cam, cameraAt(t), jump.p) : cameraAt(t);
  if (started && zoom > 0.001) cam = flight(cam, zoomedOut(), zoom);
  scale = 1000 / cam.w;
  bar = started ? $(wide ? 'ctl' : 'top').getBoundingClientRect().bottom : -999;
  moveCat(dt);
  wall = started && !ended ? t : wall + dt;
  draw();
  if (started) hud();
  if (started && t >= T && !ended) { ended = true; $('outro').hidden = $('made').hidden = false; $('ctl').hidden = true; $('top').hidden = wide; }
  requestAnimationFrame(frame);
}

// ---- Words and controls ----

function hud() {
  cur = stopAt(t);
  // late: how many beats the words stay on into the next leg, because that stop is short.
  const back = t >= tOut, i = t < stops[cur].depart + (stops[cur - 1]?.late ?? 0) * BEAT ? cur - 1 : cur, s = stops[i];
  [...$('strip').children].forEach((b, n) => { b.querySelector('b').style.width = `${100 * clamp((t - stops[n].depart) / (stops[n].leave - stops[n].depart))}%`; });
  // The words come up early in each leg, so there is time to read before the view settles.
  const on = back ? t > tOut + BEAT / 2 : t > s.depart + (i ? BEAT / 2 : 0) && t < s.leave + ((s.late ?? 0) - 0.25) * BEAT;
  $('ctl').style.opacity = 1 - step(T - 0.6, T - 0.1, t);
  $('top').style.opacity = wide ? $('ctl').style.opacity : 1;
  $('now').className = on ? '' : 'off';
  const key = `${i}${back}${on}`;
  if (key === shown || (!on && shown)) return;
  shown = key;
  $('crumb').innerHTML = (back ? ['On the way back to you'] : s.crumb.slice(phone ? -2 : 0)).map((x, n, l) => (n === l.length - 1 ? `<b>${x}</b>` : x)).join(' › ');
  [...$('strip').children].forEach((b, n) => (n === i ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current')));
  $('head').textContent = back ? 'And back to you.' : s.head;
  $('say').textContent = back ? 'The answer returns the same way.' : s.say;
  $('prove').hidden = back || !s.hops.length;
  if (drawerOpen) fillDrawer(i);
}
function fillDrawer(i) {
  const el = (tag, o, ...kids) => { const n = Object.assign(document.createElement(tag), o); n.append(...kids); return n; };
  $('dlist').replaceChildren(...stops[i].hops.map((n) => HOPS[n]).map((h) => el('section', {},
    el('h2', { textContent: h.name }), el('p', { textContent: h.where }), el('p', { className: 'dsay', textContent: h.say }),
    el('h3', { textContent: 'What happens here' }),
    el('dl', {}, ...h.facts.flatMap(([a, b]) => [el('dt', { textContent: a }), el('dd', { textContent: b })])),
    el('h3', { textContent: 'The request as it leaves' }), el('p', { textContent: `${h.pkt.from} to ${h.pkt.to}. ${h.pkt.lock}` }),
    el('pre', { className: 'mono letter' }, ...h.pkt.letter.map((line) => el('span', { textContent: line, className: h.pkt.hot.includes(line) ? 'hot' : '' }))),
    el('h3', { textContent: 'Check it yourself' }), el('pre', { className: 'mono', textContent: h.proof }),
    ...(h.src ? [el('p', {}, el('a', { href: h.src, target: '_blank', rel: 'noopener', textContent: 'Read the source on GitHub' }))] : []))));
  $('drawer').scrollTop = 0;
}
function setDrawer(open) {
  drawerOpen = open;
  $('drawer').hidden = !open;
  if (open) fillDrawer(cur);
}
function setPlaying(on) {
  playing = on;
  $('play').firstChild.textContent = on ? 'Pause' : 'Play';
}
function reopen() {
  ended = false;
  $('outro').hidden = $('made').hidden = true;
  $('ctl').hidden = $('top').hidden = false;
}
// One stop ahead plays the way there, a little faster, so nothing is skipped over.
// Any other move flies straight to the stop. It starts from where the camera is now, so a held arrow key glides.
function seek(i) {
  if (!started) return;
  if (ended) setPlaying(false);
  reopen();
  // While paused, it lands late in the stop, when everything there has popped in.
  const to = stops[i].through ? stops[i].depart + stops[i].go / 2 : Math.min(stops[i].leave - 0.01, playing ? stops[i].arrive : Math.max(stops[i].arrive, stops[i].leave - BEAT / 2));
  if (calm) { t = to; return; }
  if (!rush && !jump && t < tOut && i === cur + 1) {
    rush = { from: stops[i].depart, to, t0: performance.now(), dur: 1000 * BEAT * 3 };
    return;
  }
  jump = { cam: trip, dot: dotAt(), open: openAt(), moving: !!(jump || rush), t0: performance.now(), p: 0 };
  rush = null;
  t = to;
}
function start() {
  started = true;
  // The start button is done, so the cat moves to the one at the end.
  $('again').append($('cat'));
  t = 0;
  shown = '';
  rush = jump = null;
  reopen();
  setPlaying(!calm);
  $('intro').hidden = true;
  if (calm) seek(0);
}
function setZoom(to) {
  zoomTo = started && t < tOut ? clamp(to) : 0;
  $('zoom').textContent = zoomTo > 0.5 ? 'Zoom in' : 'Zoom out';
}

async function send() {
  const btn = $('send'), card = $('intro');
  btn.disabled = true;
  btn.firstChild.textContent = 'Sending';
  // The ride never waits for the city. It lands in time for the Cloudflare stop, or the placeholder stays.
  fetch('/api/stats/visitor', { signal: AbortSignal.timeout(6000) }).then((r) => (r.ok ? r.json() : {})).then((d) => { city = d.city || city; }).catch(() => {});
  const t0 = performance.now();
  try {
    const res = await fetch(TARGET, { cache: 'no-store', signal: AbortSignal.timeout(6000) });
    if (!res.ok) throw new Error(`status ${res.status}`);
    site = res.headers.get('cf-ray')?.split('-')[1] ?? '';
    learn(await res.json());
    result = { ms: Math.max(1, Math.round(performance.now() - t0)) };
  } catch {
    result = null;
  }
  btn.hidden = true;
  const say = (h, p) => { card.querySelector('h1').textContent = h; card.querySelector('p').textContent = p; };
  if (result) {
    $('ohead').textContent = `All that took ${result.ms} ms.`;
    $('oline').textContent = stats.requests1d ? `${stats.requests1d.toLocaleString('en-US')} calls like this one in the last day.` : 'Every site I host makes this trip, all day long.';
  } else {
    say('Well, this is awkward.', `My homelab didn\'t answer. You can still take the ride. The path was read from the homelab on ${CAPTURED}.`);
    $('ohead').textContent = 'That is the whole trip.';
  }
  // A good answer starts the trip at once. Only the bad news needs a moment to be read.
  setTimeout(start, result || calm ? 0 : 1800);
}

function resize() {
  W = innerWidth; H = innerHeight;
  row = W > H;
  wide = row || W >= 1000;
  // 1 on a 14 inch laptop and smaller, about 1.2 on a Studio Display. The rest of a big screen shows more of the cluster.
  // Past that size the browser is zoomed out, so far grows everything together and the page keeps its layout.
  const fit = Math.min(W / 1512, H / 861);
  far = wide ? Math.max(1, fit / 1.6) : 1;
  ui = wide ? clamp(0.7 + (0.3 * fit) / far, 1, 1.3) * far : 1;
  document.documentElement.style.setProperty('--far', far);
  document.documentElement.style.setProperty('--ui', ui);
  document.documentElement.style.setProperty('--panel', `${panel() / ui}px`);
  $(wide ? 'keys' : 'top').append($('zoom'));
  document.documentElement.style.setProperty('--lid', `${100 * lid()}dvh`);
  const css = getComputedStyle(document.documentElement);
  inset = { top: parseFloat(css.getPropertyValue('--top')) || 0, bottom: parseFloat(css.getPropertyValue('--bottom')) || 0 };
  dpr = Math.min(devicePixelRatio || 1, 3);
  $('c').width = Math.round(W * dpr);
  $('c').height = Math.round(H * dpr);
  pulls.clear();
  place();
  plan();
}

function boot() {
  resize();

  $('strip').style.gridTemplateColumns = `repeat(${stops.length}, minmax(0, 1fr))`;
  $('strip').replaceChildren(...stops.map((s, i) => {
    const b = document.createElement('button');
    b.innerHTML = '<i><b></b></i>';
    b.title = s.head;
    b.setAttribute('aria-label', s.head);
    b.onclick = () => seek(i);
    return b;
  }));
  $('back').onclick = () => seek(t >= tOut ? cur : Math.max(0, cur - 1));
  $('next').onclick = () => (cur === stops.length - 1 ? (rush = jump = null, t = Math.max(t, tOut)) : seek(cur + 1));
  $('send').onclick = send;
  $('again').onclick = start;
  // At the start and the end, a press anywhere on the picture works too.
  $('c').onclick = () => { if (!started) $('send').click(); else if (ended) start(); };
  $('play').onclick = () => setPlaying(!playing);
  $('prove').onclick = () => setDrawer(!drawerOpen);
  $('close').onclick = () => setDrawer(false);
  addEventListener('resize', resize);
  addEventListener('wheel', (e) => { if (drawerOpen) return; e.preventDefault(); setZoom(zoomTo + e.deltaY * (e.ctrlKey ? 0.012 : 0.002)); }, { passive: false });
  $('zoom').onclick = () => setZoom(zoomTo > 0.5 ? 0 : 1);
  // Pinching in zooms out, the way a phone's own maps do.
  let gap = 0;
  const spread = (e) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
  $('c').addEventListener('touchstart', (e) => { if (e.touches.length === 2) gap = spread(e); });
  $('c').addEventListener('touchmove', (e) => { if (e.touches.length !== 2) return; const now = spread(e); setZoom(zoomTo + (gap - now) * 0.006); gap = now; });
  // A mouse click lets go of its button, so Space still means play and pause.
  // Someone who reached a button with Tab keeps Space for that button.
  addEventListener('click', (e) => { if (e.detail) e.target.closest?.('button')?.blur(); });
  let moved = 0;
  addEventListener('keydown', (e) => {
    if (e.target.closest?.('button, a') && (e.key === ' ' || e.key === 'Enter')) return;
    if (e.key === 'Escape') setDrawer(false);
    if (e.key === ' ') {
      e.preventDefault();
      if (e.repeat) return;
      if (!started || ended) $('c').click(); else setPlaying(!playing);
    }
    if (!started) return;
    // A held arrow moves one stop every half beat.
    if (!e.key.startsWith('Arrow') || (e.repeat && e.timeStamp - moved < 500 * BEAT)) return;
    moved = e.timeStamp;
    if (e.key === 'ArrowRight') $('next').click();
    if (e.key === 'ArrowLeft') $('back').click();
  });
  requestAnimationFrame(frame);
}
boot();
