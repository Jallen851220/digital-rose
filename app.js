"use strict";

// Heart built from code characters, lit like the original project:
// the character is picked by the light, from "." in the shade to "@".
(function buildHeart() {
  const rows = 30, cols = 76;
  const ramp = ".:;i1|!t*+#@";
  const pre = document.getElementById("heartText");
  window.__heartRows = [];
  const hash = (r, c) => {
    let h = (r * 374761393 + c * 668265263) ^ 0x5bf03635;
    h = (h ^ (h >> 13)) * 1274126177;
    return ((h ^ (h >> 16)) >>> 0) / 4294967295;
  };
  // Heart silhouette: two round lobes over a tapered lower triangle.
  // Round lobes keep the top domed instead of sliced flat.
  const key = (r, c) => r * 1000 + c;
  const inTri = (x, y) => {
    const s = (x1, y1, x2, y2, x3, y3) => (x1 - x3) * (y2 - y3) - (x2 - x3) * (y1 - y3);
    const a = s(x, y, -1.35, 0.15, 0, -1.6);
    const b = s(x, y, 0, -1.6, 1.35, 0.15);
    const c = s(x, y, 1.35, 0.15, -1.35, 0.15);
    return (a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0);
  };
  const inside = (x, y) =>
    Math.pow(x - 0.72, 2) + Math.pow(y - 0.55, 2) <= 0.72 * 0.72 ||
    Math.pow(x + 0.72, 2) + Math.pow(y - 0.55, 2) <= 0.72 * 0.72 ||
    inTri(x, y);
  const filled = new Set();
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const x = (c / (cols - 1)) * 3.6 - 1.8;
      const y = 1.35 - (r / (rows - 1)) * 2.95;
      if (inside(x, y)) filled.add(key(r, c));
    }
  // trim sparse rows at the very top so the lobes don't end in stray dots
  for (let r = 0; r < rows; r++) {
    const rowKeys = [...filled].filter((k) => Math.floor(k / 1000) === r);
    if (rowKeys.length >= 8) break;
    rowKeys.forEach((k) => filled.delete(k));
  }
  const boundary = new Set(
    [...filled].filter((k) => {
      const r = Math.floor(k / 1000), c = k % 1000;
      return !filled.has(key(r - 1, c)) || !filled.has(key(r + 1, c)) ||
             !filled.has(key(r, c - 1)) || !filled.has(key(r, c + 1));
    })
  );
  for (let r = 0; r < rows; r++) {
    const rowSpans = [];
    for (let c = 0; c < cols; c++) {
      if (!filled.has(key(r, c))) { pre.appendChild(document.createTextNode(" ")); continue; }
      const x = (c / (cols - 1)) * 3.6 - 1.8;
      const y = 1.35 - (r / (rows - 1)) * 2.95;
      const d = Math.sqrt(Math.pow(x / 1.35, 2) + Math.pow((y - 0.1) / 1.45, 2));
      let b = Math.max(0, Math.min(1, 1.15 - d));
      if (boundary.has(key(r, c))) b = Math.max(b, 0.78); // bright rim
      b += (hash(r, c) - 0.5) * 0.18;
      b = Math.max(0, Math.min(1, b));
      const ch = ramp[Math.min(ramp.length - 1, Math.floor(b * ramp.length))];
      const span = document.createElement("span");
      span.className = "ch";
      span.textContent = ch;
      const red = Math.round(150 + b * 105);
      const grn = Math.round(22 + b * 55);
      const blu = Math.round(55 + b * 110);
      span.style.color = `rgb(${red},${grn},${blu})`;
      pre.appendChild(span);
      rowSpans.push(span);
    }
    pre.appendChild(document.createTextNode("\n"));
    window.__heartRows.push(rowSpans);
  }
})();

const gate = document.getElementById("gate");
const wrap = document.querySelector(".heart-wrap");
const input = document.getElementById("code");
const section = document.getElementById("roseSection");
const video = document.getElementById("roseVideo");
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

function spawnEmbers() {
  const glyphs = ["✦", "*", "^", ".", "°", "+"];
  for (let i = 0; i < 26; i++) {
    const s = document.createElement("span");
    s.className = "ember";
    s.textContent = glyphs[i % glyphs.length];
    s.style.left = 12 + Math.random() * 76 + "%";
    s.style.bottom = 16 + Math.random() * 18 + "%";
    s.style.setProperty("--drift", (Math.random() * 70 - 35).toFixed(0) + "px");
    s.style.animationDuration = (1.4 + Math.random() * 1.2).toFixed(2) + "s";
    s.style.animationDelay = (Math.random() * 0.9).toFixed(2) + "s";
    wrap.appendChild(s);
    setTimeout(() => s.remove(), 3600);
  }
}

function burn() {
  gate.classList.add("burning");
  spawnEmbers();
  const rows = window.__heartRows;
  let r = rows.length - 1;
  const step = () => {
    // row at the flame front flickers bright orange
    rows.forEach((spans, i) => {
      spans.forEach((s) => {
        s.classList.toggle("burned", i > r);
        s.classList.toggle("flicker", i === r);
      });
    });
    if (r < 0) {
      setTimeout(() => {
        gate.classList.remove("burning");
        rows.flat().forEach((s) => s.classList.remove("burned", "flicker"));
        input.value = "";
        input.focus();
        busy = false;
      }, 500);
      return;
    }
    r--;
    setTimeout(step, 65);
  };
  step();
}

// Bottom editor: the real rose.py lines typed live, like the
// original film where the running program's own lines are the glyphs.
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
