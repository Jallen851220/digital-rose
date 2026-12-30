"use strict";

// Heart gate, built the way the original project builds its sculptures:
// code characters laid over a 3D surface (sampling ADVANCE/LEADING),
// each character lit by a key light, the ramp picking the glyph
// (RAMP ".:=+*#%@"), shimmering and occasionally re-typed (glyphs.py),
// and — when the code is wrong — detaching and rising like embers
// (particles.drift). The Python originals are untouched; this is only
// an added web layer around the film they render.
const gate = document.getElementById("gate");
const input = document.getElementById("code");
const section = document.getElementById("roseSection");
const video = document.getElementById("roseVideo");
const canvas = document.getElementById("heartCanvas");
const ctx = canvas.getContext("2d");
const fireCanvas = document.getElementById("fireCanvas");
const fctx = fireCanvas.getContext("2d");
let busy = false;

// Static-host fallback: only the salted SHA-256 of the code is shipped,
// never the code itself. When deployed with the serverless function in
// api/verify.js (env ROSE_PASSWORD), verification happens on the server.
const FALLBACK_HASH =
  "8649d3930bd554da1cae96fd2c5d5e1b5b5e25a1cecca67ef5039cb6224f3ca9";

async function verifyByHash(code) {
  const data = new TextEncoder().encode("digital-rose:" + code);
  const digest = await crypto.subtle.digest("SHA-256", data);
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return hex === FALLBACK_HASH;
}

async function verify(code) {
  try {
    const res = await fetch("/api/verify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code }),
    });
    if (res.ok) return (await res.json()).ok === true;
    if (res.status === 401 || res.status === 403) return false; // server answered: wrong
    throw new Error("no server endpoint");
  } catch (_) {
    return verifyByHash(code);
  }
}

// ---------- the 3D character heart ----------
const RAMP = ".:=+*#%@"; // glyphs.py
const PRINTABLE = "abcdefghijklmnopqrstuvwxyz0123456789{}[]()<>;:.+-*/=";
const KEY = (() => { const v = [-0.5, 0.95, 0.7]; const l = Math.hypot(...v); return v.map((x) => x / l); })(); // rose.py key light
const hash2 = (a, b) => {
  let h = (a * 374761393 + b * 668265263) ^ 0x5bf03635;
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
};
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function inTri(x, y) {
  const s = (x1, y1, x2, y2, x3, y3) => (x1 - x3) * (y2 - y3) - (x2 - x3) * (y1 - y3);
  const a = s(x, y, -1.35, 0.15, 0, -1.6);
  const b = s(x, y, 0, -1.6, 1.35, 0.15);
  const c = s(x, y, 1.35, 0.15, -1.35, 0.15);
  return (a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0);
}
const insideHeart = (x, y) =>
  Math.pow(x - 0.72, 2) + Math.pow(y - 0.55, 2) <= 0.72 * 0.72 ||
  Math.pow(x + 0.72, 2) + Math.pow(y - 0.55, 2) <= 0.72 * 0.72 ||
  inTri(x, y);
// puffy front surface: height falls off toward the silhouette edge
const domeZ = (x, y) => {
  const r2 = Math.pow(x / 1.38, 2) + Math.pow((y - 0.05) / 1.5, 2);
  return 0.38 * Math.sqrt(Math.max(0, 1 - r2)); // shallow dome: centre stays a thin layer
};

const PTS = [];
{
  const dx = 0.07, dy = dx * (0.86 / 0.66); // sampling.py ADVANCE/LEADING
  const cells = [];
  const filledSet = new Set();
  const ckey = (r, c) => r * 1000 + c;
  let r = 0;
  for (let y = 1.3; y >= -1.62; y -= dy, r++) {
    let c = 0;
    for (let x = -1.45; x <= 1.45; x += dx, c++) {
      if (!insideHeart(x, y)) continue;
      cells.push({ x, y, r, c });
      filledSet.add(ckey(r, c));
    }
  }
  // edge distance (in cells) from the silhouette, filled layer by layer:
  // the rim is drawn dense like an outline, the centre stays a thin layer
  const edgeDist = new Map();
  let frontier = [];
  for (const cell of cells)
    if (!filledSet.has(ckey(cell.r - 1, cell.c)) || !filledSet.has(ckey(cell.r + 1, cell.c)) ||
        !filledSet.has(ckey(cell.r, cell.c - 1)) || !filledSet.has(ckey(cell.r, cell.c + 1))) {
      edgeDist.set(ckey(cell.r, cell.c), 0);
      frontier.push(cell);
    }
  for (let d = 1; frontier.length && d <= 6; d++) {
    const next = [];
    for (const cell of frontier)
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = ckey(cell.r + dr, cell.c + dc);
        if (filledSet.has(k) && !edgeDist.has(k)) {
          edgeDist.set(k, d);
          next.push({ r: cell.r + dr, c: cell.c + dc });
        }
      }
    frontier = next;
  }
  let seed = 0;
  for (const cell of cells) {
    const { x, y } = cell;
    const e = 0.04;
    const dzx = (domeZ(x + e, y) - domeZ(x - e, y)) / (2 * e);
    const dzy = (domeZ(x, y + e) - domeZ(x, y - e)) / (2 * e);
    let nx = -dzx, ny = -dzy, nz = 1;
    const nl = Math.hypot(nx, ny, nz);
    const s = hash2(seed++, Math.round(x * 100) * 7 + Math.round(y * 100));
    const edge = edgeDist.get(ckey(cell.r, cell.c)) ?? 6;
    PTS.push({
      x, y, z: domeZ(x, y),
      n: [nx / nl, ny / nl, nz / nl],
      seed: s,
      edge,
      drawSeed: hash2(seed + 999, Math.round(x * 57) * 3 + Math.round(y * 131)),
      ignite: Math.min(1, Math.max(0, (y + 1.6) / 2.9)) * 2.8 + s * 0.35, // bottom first, up to the top
    });
  }
}
const EDGE_DENSITY = [1, 0.92, 0.78, 0.6, 0.45, 0.35];

let fireStart = -1;
function startHeartFire() { fireStart = performance.now() / 1000; }

function curlJS(x, y, z, t) {
  return [
    Math.sin(1.7 * y + t) + Math.cos(2.3 * z - t),
    Math.sin(1.9 * z + t) + Math.cos(1.5 * x + t),
    Math.sin(2.1 * x - t) + Math.cos(1.8 * y + t),
  ];
}

let W = 0, H = 0, raf = 0, t0 = performance.now() / 1000;
function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  W = gate.clientWidth; H = gate.clientHeight;
  for (const cv of [canvas, fireCanvas]) {
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    cv.style.width = W + "px"; cv.style.height = H + "px";
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  fctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

// Loose flame glyphs ride the burn front: the fire spreads upward through
// the heart like a line of fire through paper, glyphs peeling off the
// front, rising, flickering and dissolving (particles.drift, in glyphs).
const SPARKS = [];
let sparkAcc = 0, lastFireT = -1;
function drawFire(fireT) {
  fctx.clearRect(0, 0, W, H);
  if (fireT < 0) { SPARKS.length = 0; lastFireT = -1; return; }
  const dt = lastFireT >= 0 ? Math.min(0.05, fireT - lastFireT) : 0.016;
  lastFireT = fireT;
  const intensity = smooth(0, 0.5, fireT) * (1 - smooth(3.4, 4.8, fireT));
  if (intensity <= 0.01) return;
  // where the burn front currently is, in screen space (heart data y -> px)
  const unit = Math.min(W, H) * 0.225;
  const frontFrac = Math.min(1, fireT / 2.8);
  const frontYData = -1.6 + frontFrac * 2.9;
  const frontSY = H / 2 - frontYData * unit;
  // soft elliptical glow hugging the front line, behind the heart glyphs
  fctx.globalCompositeOperation = "lighter";
  fctx.save();
  fctx.translate(W / 2, frontSY);
  fctx.scale(1, 0.3);
  const glow = fctx.createRadialGradient(0, 0, 0, 0, 0, unit * 1.9);
  glow.addColorStop(0, `rgba(255,120,15,${0.34 * intensity})`);
  glow.addColorStop(0.6, `rgba(220,50,0,${0.16 * intensity})`);
  glow.addColorStop(1, "rgba(160,20,0,0)");
  fctx.fillStyle = glow;
  fctx.fillRect(-unit * 1.9, -unit * 1.9, unit * 3.8, unit * 3.8);
  fctx.restore();
  // loose flame glyphs born at the front, rising a short way and dissolving:
  // bright dense glyphs at birth (the original DENSE set), thinning to
  // sparse dark ones as they climb — depth from two streams, back and front
  sparkAcc += dt * 280 * intensity;
  while (sparkAcc >= 1) {
    sparkAcc -= 1;
    const back = Math.random() < 0.45;
    const maxLife = back ? 1.3 + Math.random() * 1.1 : 0.85 + Math.random() * 0.9;
    const travel = H * (0.12 + Math.random() * 0.2) * (back ? 1.35 : 1);
    // spawn only within the heart's actual width at the front's height
    let halfW = 0.2;
    for (let hx = 0.1; hx <= 1.5; hx += 0.05) if (insideHeart(hx, frontYData)) halfW = hx;
    SPARKS.push({
      x: W / 2 + (Math.random() * 2 - 1) * unit * halfW * 1.05,
      y: frontSY + (Math.random() - 0.5) * 14,
      vy: -travel / maxLife,
      life: 0,
      maxLife,
      back,
      size: ((back ? 19 : 12) + Math.random() * 7) * (H / 850),
      seed: Math.random(),
      phase: Math.random() * 10,
    });
  }
  const DENSE = "@#%&$8WM";
  const drawPass = (back) => {
    for (const s of SPARKS) {
      if (s.back !== back) continue;
      const k = s.life / s.maxLife;
      const beat = Math.pow(Math.max(0, Math.sin(fireT * (1.5 + 3 * s.seed) + s.seed * 80)), 24);
      let ch;
      if (k < 0.3) ch = DENSE[Math.floor(hash2(s.seed * 91, Math.floor(fireT * 9 + s.seed * 9)) * DENSE.length)];
      else ch = RAMP[Math.min(RAMP.length - 1, Math.max(0, Math.floor((1 - k) * 7.4 + (s.seed - 0.5))))];
      if (beat > 0.55) ch = DENSE[Math.floor(s.seed * DENSE.length) % DENSE.length];
      // colour by age: near-white core -> amber -> deep red -> ash
      let r, g, b;
      if (k < 0.35) { const m = k / 0.35; r = 255; g = Math.round(226 - 90 * m); b = Math.round(150 - 120 * m); }
      else if (k < 0.75) { const m = (k - 0.35) / 0.4; r = 255; g = Math.round(136 - 85 * m); b = Math.round(30 - 22 * m); }
      else { const m = (k - 0.75) / 0.25; r = Math.round(255 - 165 * m); g = Math.round(51 - 39 * m); b = Math.round(8 - 4 * m); }
      if (back) { r = Math.round(r * 0.55); g = Math.round(g * 0.5); b = Math.round(b * 0.55); }
      const fl = 0.85 + 0.3 * Math.sin(fireT * 27 + s.phase * 8);
      fctx.globalAlpha = Math.pow(Math.sin(Math.PI * Math.min(1, k * 1.12)), 0.8) * intensity * (back ? 0.5 : 0.9) * fl;
      fctx.fillStyle = `rgb(${r},${g},${b})`;
      fctx.font = `700 ${(s.size * (1 - k * 0.3) * fl).toFixed(1)}px "DejaVu Sans Mono", ui-monospace, Menlo, monospace`;
      fctx.fillText(ch, s.x, s.y);
    }
  };
  for (let i = SPARKS.length - 1; i >= 0; i--) {
    const s = SPARKS[i];
    s.life += dt;
    if (s.life >= s.maxLife) { SPARKS.splice(i, 1); continue; }
    s.y += s.vy * dt;
    s.x += (Math.sin(s.y * 0.014 + s.phase + fireT * 3) * 30 + Math.sin(fireT * 7 + s.phase) * 12) * dt;
  }
  fctx.textAlign = "center";
  fctx.textBaseline = "middle";
  drawPass(true);
  drawPass(false);
  fctx.globalCompositeOperation = "source-over";
  fctx.globalAlpha = 1;
}
window.addEventListener("resize", resize);
resize();

function draw(t) {
  raf = requestAnimationFrame(draw);
  const time = t / 1000 - t0;
  ctx.clearRect(0, 0, W, H);
  const unit = Math.min(W, H) * 0.225;
  const breath = 1 + 0.014 * Math.sin(1.6 * time);
  const sway = 0.03 * Math.sin(0.9 * time);
  const A = 0.42 * Math.sin(time * 0.32); // slow turn, like the film's camera
  const cosA = Math.cos(A), sinA = Math.sin(A);
  const fireT = fireStart >= 0 ? t / 1000 - fireStart : -1;
  drawFire(fireT);
  const shakeX = fireT >= 0 ? Math.sin(time * 47) * 1.6 + Math.sin(time * 31) * 1.1 : 0;
  const shakeY = fireT >= 0 ? Math.sin(time * 39) * 1.3 : 0;

  const drawList = [];
  for (const p of PTS) {
    let { x, y, z } = p;
    let alpha = 1, burning = 0, preheat = 0;
    if (fireT >= 0) {
      const age = fireT - p.ignite;
      if (age > -0.4 && age <= 0) preheat = 1 + age / 0.4; // paper starts to glow just ahead of the front
      if (age > 0) {
        burning = Math.min(1, age * 3);
        const a = age * 1.35; // time-lapse of particles.drift
        const push = 0.25 * a + 0.05 * a * a;
        const wind = curlJS(p.x * 1.6 + p.seed * 3, p.y * 1.6, p.z * 1.6, 0.6 * time);
        x = p.x + p.n[0] * push + 0.1 * a * wind[0];
        y = p.y + p.n[1] * push + 0.16 * Math.pow(a, 1.5) + 0.1 * a * wind[1];
        z = p.z + p.n[2] * push + 0.1 * a * wind[2];
        alpha = Math.max(0, 1 - Math.max(0, age - 0.25) / 1.9);
        if (alpha <= 0.01) continue;
      }
    }
    // sparse shallow centre, dense rim: unburned interior points thin out
    if (burning === 0 && p.drawSeed > EDGE_DENSITY[Math.min(5, p.edge)]) continue;
    // pose sway: more sway higher up the flower (rose.py lever)
    const lever = smooth(-2.4, 0.6, y);
    const xr = (x + sway * lever) * cosA + z * sinA;
    const zr = -(x + sway * lever) * sinA + z * cosA;
    const persp = 4.6 / (4.6 - zr);
    // rotated normal, lit by the rose key light
    const nx = p.n[0] * cosA + p.n[2] * sinA;
    const ny = p.n[1];
    const nz = -p.n[0] * sinA + p.n[2] * cosA;
    const facing = Math.max(0, nz);
    const key = Math.max(0, nx * KEY[0] + ny * KEY[1] + nz * KEY[2]);
    const rim = Math.pow(Math.max(0, 1 - facing), 2.5) * 0.55;
    let lit = 0.42 + 0.75 * key + rim; // rose ambient 0.42
    if (p.edge === 0) lit = Math.max(lit, 1.25); // dense bright outline
    else if (p.edge === 1) lit = Math.max(lit, 1.0);
    else if (p.edge >= 3) lit *= 0.62; // pale shallow centre
    // shimmer (glyphs.py): rare bright beats per character
    const beat = Math.pow(Math.max(0, Math.sin(time * (1.5 + 3 * p.seed) + p.seed * 80)), 24);
    const spark = beat * (p.seed > 0.86 ? 0.7 : 0);
    lit *= 1 + spark;
    // glyph picked by the light, from the slope alone
    let ch = RAMP[Math.min(RAMP.length - 1, Math.max(0, Math.floor((lit - 0.35) * 7.2 + (p.seed - 0.5) * 1.2)))];
    // rare re-typed characters (glyphs.py tick)
    const tick = Math.floor(time * 9 + p.seed * 9);
    if (hash2(tick * 13 + 1, Math.floor(p.seed * 999) + 7) > 0.985)
      ch = PRINTABLE[Math.floor(hash2(tick, Math.floor(p.seed * 999)) * PRINTABLE.length)];
    // rose petal palette (episodes/rose.py), mixed by light
    let r, g, b;
    if (burning > 0) {
      const f = Math.min(1, burning + fireT * 0.22);
      r = 255; g = Math.round(170 - 130 * f); b = Math.round(40 - 35 * f);
      if (fireT - p.ignite > 0.9) { const k = Math.min(1, (fireT - p.ignite - 0.9) / 1.4); r = Math.round(255 - 200 * k); g = Math.round(60 - 45 * k); b = Math.round(10 - 5 * k); }
      const fl = 0.82 + 0.36 * Math.sin(time * 34 + p.seed * 90); // flame flicker on the glyph itself
      r = Math.round(r * fl); g = Math.round(g * fl); b = Math.round(b * fl);
      alpha *= Math.max(0.25, 1 - burning * 0.35);
    } else {
      const m = smooth(0.05, 0.75, lit);
      r = Math.round((0.3 + (1.0 - 0.3) * m) * 255 * (0.45 + 0.75 * lit));
      g = Math.round((0.0 + (0.02 - 0.0) * m) * 255 * (0.45 + 0.75 * lit));
      b = Math.round((0.09 + (0.33 - 0.09) * m) * 255 * (0.45 + 0.75 * lit));
      const hi = smooth(0.9, 1.5, lit);
      r = Math.round(r + (1.0 * 242 - r) * hi * 0.35);
      g = Math.round(g + (0.47 * 242 - g) * hi * 0.35);
      b = Math.round(b + (0.75 * 242 - b) * hi * 0.35);
      if (preheat > 0) {
        const fl = 0.7 + 0.5 * Math.sin(time * 36 + p.seed * 110);
        const m = Math.min(1, preheat * fl) * 0.8;
        r = Math.round(r + (255 - r) * m);
        g = Math.round(g + (140 - g) * m);
        b = Math.round(b + (20 - b) * m);
      }
    }
    drawList.push({
      sx: W / 2 + xr * unit * persp * breath + shakeX,
      sy: H / 2 - y * unit * persp * breath + shakeY,
      size: unit * 0.105 * persp * (0.92 + 0.18 * smooth(0.2, 1.1, lit)),
      ch, r: Math.min(255, r), g: Math.max(0, g), b: Math.min(255, b),
      alpha: alpha * (0.25 + 0.75 * facing + (burning > 0 ? 0.4 : 0)),
      zr,
    });
  }
  drawList.sort((a, b) => a.zr - b.zr);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  let lastFont = "";
  for (const d of drawList) {
    const f = `700 ${d.size.toFixed(1)}px "DejaVu Sans Mono", ui-monospace, Menlo, monospace`;
    if (f !== lastFont) { ctx.font = f; lastFont = f; }
    ctx.globalAlpha = Math.min(1, Math.max(0, d.alpha));
    ctx.fillStyle = `rgb(${d.r},${d.g},${d.b})`;
    ctx.fillText(d.ch, d.sx, d.sy);
  }
  ctx.globalAlpha = 1;
}
raf = requestAnimationFrame(draw);

function burn() {
  // One attempt only: the heart burns bottom-up, embers detach and
  // dissolve, then the whole screen fades to black. No retry.
  startHeartFire();
  setTimeout(() => input.classList.add("burning"), 1300); // front reaches the box at centre height
  setTimeout(() => {
    gate.classList.add("blackout");
    input.disabled = true;
  }, 5200);
  setTimeout(() => cancelAnimationFrame(raf), 8200);
}

// ---------- bottom editor: real rose.py lines typed live ----------
const LIVE_LINES = [
  "    def pose(self, t):",
  "        bloom = 0.16 + 0.84 * smooth(5.6, 11.4, t)",
  "        breath = 0.012 * np.sin(1.6 * t)",
  "        sway = 0.030 * np.sin(0.9 * t)",
  "        parts = {",
  '            "petals": grow_petals(bloom + breath, t),',
  '            "stem": grow_stem(t),',
  '            "leaves": grow_leaves(t),',
  '            "sepals": grow_sepals(bloom),',
  "        }",
  "        return parts",
];
let liveStarted = false;
function startLiveCode() {
  if (liveStarted) return;
  liveStarted = true;
  const pre = document.getElementById("liveCode");
  if (!pre) return;
  let li = 0, ci = 0, done = [];
  const tick = () => {
    const line = LIVE_LINES[li];
    ci++;
    pre.textContent = [...done.slice(-4), line.slice(0, ci)].join("\n");
    if (ci >= line.length) {
      done.push(line);
      if (done.length > 5) done = done.slice(-5);
      li = (li + 1) % LIVE_LINES.length;
      ci = 0;
      setTimeout(tick, 550);
    } else {
      setTimeout(tick, 16);
    }
  };
  tick();
}

function unlock() {
  cancelAnimationFrame(raf);
  gate.classList.add("unlocked"); // 2s fade out
  setTimeout(() => {
    gate.hidden = true;
    section.hidden = false;
    requestAnimationFrame(() => section.classList.add("shown")); // 2s fade in
    video.play().catch(() => {});
    startLiveCode();
  }, 2000);
}

input.addEventListener("input", async () => {
  input.value = input.value.replace(/\D/g, "").slice(0, 8);
  if (input.value.length < 8 || busy) return;
  busy = true;
  if (await verify(input.value)) unlock();
  else burn();
});

input.focus();
