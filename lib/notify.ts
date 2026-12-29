// Messages are sent only through providers you configure. Nothing is reported as sent otherwise.
export const channels = () => ({
  email: !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM),
  sms: !!(process.env.MSG91_AUTH_KEY && process.env.MSG91_UPDATE_TEMPLATE_ID),
  whatsapp: !!(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID && process.env.WHATSAPP_TEMPLATE),
});

export async function notify(booking: { phone: string; email: string; code: string }, message: string) {
  const c = channels(), jobs: Promise<Response>[] = [];
  const post = (url: string, headers: Record<string, string>, body: unknown) =>
    fetch(url, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body), signal: AbortSignal.timeout(5000) });
  if (c.email && booking.email) jobs.push(post("https://api.resend.com/emails", { authorization: `Bearer ${process.env.RESEND_API_KEY}` }, { from: process.env.EMAIL_FROM, to: booking.email, subject: `GrihaGo booking ${booking.code}`, text: message }));
  if (c.sms) jobs.push(post("https://control.msg91.com/api/v5/flow", { authkey: process.env.MSG91_AUTH_KEY! }, { template_id: process.env.MSG91_UPDATE_TEMPLATE_ID, recipients: [{ mobiles: `91${booking.phone}`, message }] }));
  if (c.whatsapp) jobs.push(post(`https://graph.facebook.com/v21.0/${process.env.WHATSAPP_PHONE_ID}/messages`, { authorization: `Bearer ${process.env.WHATSAPP_TOKEN}` }, { messaging_product: "whatsapp", to: `91${booking.phone}`, type: "template", template: { name: process.env.WHATSAPP_TEMPLATE, language: { code: "en" }, components: [{ type: "body", parameters: [{ type: "text", text: message }] }] } }));
  for (const r of await Promise.allSettled(jobs)) if (r.status === "rejected" || !r.value.ok) console.error("notification failed", booking.code);
}
