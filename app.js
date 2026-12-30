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
  return 0.62 * Math.sqrt(Math.max(0, 1 - r2));
};

const PTS = [];
{
  const dx = 0.07, dy = dx * (0.86 / 0.66); // sampling.py ADVANCE/LEADING
  let seed = 0;
  for (let y = 1.3; y >= -1.62; y -= dy)
    for (let x = -1.45; x <= 1.45; x += dx) {
      if (!insideHeart(x, y)) continue;
      const e = 0.04;
      const dzx = (domeZ(x + e, y) - domeZ(x - e, y)) / (2 * e);
      const dzy = (domeZ(x, y + e) - domeZ(x, y - e)) / (2 * e);
      let nx = -dzx, ny = -dzy, nz = 1;
      const nl = Math.hypot(nx, ny, nz);
      PTS.push({
        x, y, z: domeZ(x, y),
        n: [nx / nl, ny / nl, nz / nl],
        seed: hash2(seed++, Math.round(x * 100) * 7 + Math.round(y * 100)),
        ignite: 0,
      });
    }
}
// fire schedule: bottom row first, then up, with a little jitter
for (const p of PTS)
  p.ignite = Math.min(1, Math.max(0, (p.y + 1.6) / 2.9)) * 2.1 + p.seed * 0.3; // bottom first, up to the top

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
  canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
  canvas.style.width = W + "px"; canvas.style.height = H + "px";
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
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

  const drawList = [];
  for (const p of PTS) {
    let { x, y, z } = p;
    let alpha = 1, burning = 0;
    if (fireT >= 0) {
      const age = fireT - p.ignite;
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
    }
    drawList.push({
      sx: W / 2 + xr * unit * persp * breath,
      sy: H / 2 - y * unit * persp * breath,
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
  setTimeout(() => {
    gate.classList.add("blackout");
    input.disabled = true;
  }, 3900);
  setTimeout(() => cancelAnimationFrame(raf), 7000);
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
