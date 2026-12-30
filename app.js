"use strict";

// Heart built from code characters, lit like the original project:
// the character is picked by the light, from "." in the shade to "@".
(function buildHeart() {
  const rows = 30, cols = 68;
  const ramp = ".:;i1|!t*+#@";
  const pre = document.getElementById("heartText");
  window.__heartRows = [];
  const hash = (r, c) => {
    let h = (r * 374761393 + c * 668265263) ^ 0x5bf03635;
    h = (h ^ (h >> 13)) * 1274126177;
    return ((h ^ (h >> 16)) >>> 0) / 4294967295;
  };
  // Classic heart curve, plotted densely then filled per row-cluster,
  // so the top dip between the lobes stays open.
  const boundary = new Set();
  const key = (r, c) => r * 1000 + c;
  for (let i = 0; i < 4000; i++) {
    const t = (i / 4000) * Math.PI * 2;
    const x = 16 * Math.pow(Math.sin(t), 3);
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    const c = Math.round(((x + 17) / 34) * (cols - 1));
    const r = Math.round(((12 - y) / 29) * (rows - 1));
    for (let dr = -1; dr <= 0; dr++)
      for (let dc = -1; dc <= 0; dc++)
        if (r + dr >= 0 && r + dr < rows && c + dc >= 0 && c + dc < cols)
          boundary.add(key(r + dr, c + dc));
  }
  const filled = new Set(boundary);
  for (let r = 0; r < rows; r++) {
    const cs = [...boundary].filter((k) => Math.floor(k / 1000) === r).map((k) => k % 1000).sort((a, b) => a - b);
    // compress boundary columns into runs, then fill between run pairs
    const runs = [];
    for (const c of cs) {
      const last = runs[runs.length - 1];
      if (last && c - last[1] <= 1) last[1] = c;
      else runs.push([c, c]);
    }
    for (let i = 0; i + 1 < runs.length; i += 2)
      for (let c = runs[i][0]; c <= runs[i + 1][1]; c++) filled.add(key(r, c));
    if (runs.length % 2 === 1 && runs.length > 2)
      for (let c = runs[runs.length - 2][0]; c <= runs[runs.length - 1][1]; c++) filled.add(key(r, c));
  }
  for (let r = 0; r < rows; r++) {
    const rowSpans = [];
    for (let c = 0; c < cols; c++) {
      if (!filled.has(key(r, c))) { pre.appendChild(document.createTextNode(" ")); continue; }
      const x = (c / (cols - 1)) * 34 - 17;
      const y = 12 - (r / (rows - 1)) * 29;
      const d = Math.sqrt(Math.pow(x / 16, 2) + Math.pow((y + 2) / 15, 2));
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

function unlock() {
  gate.classList.add("unlocked"); // 2s fade out
  setTimeout(() => {
    gate.hidden = true;
    section.hidden = false;
    requestAnimationFrame(() => section.classList.add("shown")); // 2s fade in
    video.play().catch(() => {});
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
