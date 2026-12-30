// Cloudflare Pages Function: server-side verification.
// Set the ROSE_PASSWORD secret in the Pages dashboard; the password
// itself never appears in frontend code.
export async function onRequestPost(context) {
  const expected = context.env.ROSE_PASSWORD;
  if (!expected) {
    return Response.json({ ok: false }, { status: 503 });
  }
  let code = null;
  try {
    code = (await context.request.json())?.code;
  } catch (_) {
    code = null;
  }
  const ok = typeof code === "string" && code === expected;
  return Response.json({ ok }, { status: ok ? 200 : 401 });
}
