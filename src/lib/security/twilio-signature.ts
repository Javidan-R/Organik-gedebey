import { validateRequest } from 'twilio/lib/webhooks/webhooks';

/** Use the exact public URL configured in Twilio when a reverse proxy rewrites the request URL. */
export function validTwilioSignature(url: string, params: URLSearchParams, signature: string | null): boolean {
  const token = process.env.TWILIO_AUTH_TOKEN;
  if (!token || !signature) return false;
  const values: Record<string, string | string[]> = Object.create(null);
  for (const key of new Set(params.keys())) {
    const items = params.getAll(key);
    values[key] = items.length === 1 ? items[0] : items;
  }
  try { return validateRequest(token, signature, process.env.TWILIO_WHATSAPP_WEBHOOK_URL || url, values); }
  catch { return false; }
}
