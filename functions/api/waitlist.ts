// POST /api/waitlist
// Cloudflare Pages Function — receives the Vectis Cloud "Notify me" waitlist
// signup and forwards it to sales@vectismail.com via the Vectis Mail send API,
// dogfooding our own product (same pattern as vectismail.com's capture form).
// Secret VECTIS_API_TOKEN must be set in this Pages project's environment.

interface Env {
  VECTIS_API_TOKEN: string;
}

interface WaitlistPayload {
  email?: string;
}

const TO_EMAIL = "sales@vectismail.com";
const FROM_EMAIL = "contact@vectismail.com";
const FROM_NAME = "Vectis Cloud Waitlist";
const SEND_ENDPOINT = "https://mail.vectismail.com/api/v1/send";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "https://vectiscloud.com",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function json(body: unknown, status: number, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...CORS_HEADERS, ...extra },
  });
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isValidEmail(s: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) && s.length <= 254;
}

export const onRequestOptions: PagesFunction<Env> = () =>
  new Response(null, { status: 204, headers: CORS_HEADERS });

export const onRequestPost: PagesFunction<Env> = async (ctx) => {
  if (!ctx.env.VECTIS_API_TOKEN) {
    return json({ error: "Server misconfigured" }, 500);
  }

  let payload: WaitlistPayload;
  try {
    payload = (await ctx.request.json()) as WaitlistPayload;
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }

  const email = String(payload.email ?? "").trim().slice(0, 254);
  if (!isValidEmail(email)) return json({ error: "Invalid email" }, 400);

  const subject = `[Vectis Cloud waitlist] ${email}`;
  const textBody =
    `New Vectis Cloud waitlist signup from vectiscloud.com.\n\nEmail: ${email}\n`;
  const htmlBody =
    `<p>New Vectis Cloud waitlist signup from vectiscloud.com.</p>` +
    `<p><strong>Email:</strong> ${escapeHtml(email)}</p>`;

  const sendRes = await fetch(SEND_ENDPOINT, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${ctx.env.VECTIS_API_TOKEN}`,
    },
    body: JSON.stringify({
      from: { email: FROM_EMAIL, name: FROM_NAME },
      to: [{ email: TO_EMAIL }],
      reply_to: { email },
      subject,
      text_body: textBody,
      html_body: htmlBody,
    }),
  });

  if (!sendRes.ok) {
    const detail = await sendRes.text().catch(() => "");
    console.error("vectis cloud waitlist send failed", sendRes.status, detail);
    return json({ error: "Unable to send" }, 502);
  }

  return json({ ok: true }, 200);
};
