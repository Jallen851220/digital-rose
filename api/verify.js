// Server-side verification (Vercel / any Node serverless runtime).
// Set the ROSE_PASSWORD environment variable on the server; the password
// itself never appears in the frontend code.
export default function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ ok: false });
  }
  const expected = process.env.ROSE_PASSWORD;
  if (!expected) {
    return res.status(503).json({ ok: false });
  }
  let body = req.body || {};
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch (_) { body = {}; }
  }
  const ok = typeof body.code === "string" && body.code === expected;
  return res.status(ok ? 200 : 401).json({ ok });
}
