"use strict";

// Heart built out of characters.
(function buildHeart() {
  const rows = 26, cols = 46, chars = ["♥", "♥", "♥", "✿", "❤"];
  let out = "";
  for (let r = 0; r < rows; r++) {
    const y = 1.55 - (r / rows) * 3.1;
    for (let c = 0; c < cols; c++) {
      const x = (c / cols) * 3.4 - 1.7;
      const v = Math.pow(x * x + y * y - 1, 3) - x * x * Math.pow(y, 3);
      out += v < 0 ? chars[(r * 7 + c * 3) % chars.length] : " ";
    }
    out += "\n";
  }
  document.getElementById("heartText").textContent = out;
})();

const gate = document.getElementById("gate");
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

function burn() {
  gate.classList.add("burning");
  setTimeout(() => {
    gate.classList.remove("burning");
    input.value = "";
    input.focus();
    busy = false;
  }, 1900);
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
