/**
 * The one look for Empowered Vote's account emails (sign-up polish 2026-12-04): a grey page, a white card with the
 * logo, a heading, one or more paragraphs, an optional teal note box, one yellow button and a small footer.
 *
 * Email HTML: tables and inline styles only. Images may be blocked, so the logo has alt text and nothing else
 * depends on it. Colours: neutrals, teal only on the note box, yellow only on the button.
 * Every caller passes FIXED text it owns: nothing here escapes, so never pass anything a person typed.
 */
const LOGO_URL = 'https://login.empowered.vote/Empowered_Vote_Logo_2026.png';
/** The address replies to Empowered Vote's account emails go to (the sender, noreply@, cannot receive mail). */
export const EV_REPLY_TO = 'info@empowered.vote';
export const EMAIL_FONT = "font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";

export interface EmailParts {
  heading: string;
  paragraphs: string[];
  note?: { lead: string; rest: string };
  button?: { label: string; url: string };
  footer: string;
}

export function renderEmailHtml(p: EmailParts): string {
  const F = EMAIL_FONT;
  const paras = p.paragraphs
    .map((t, i) => `<p style="margin:${i === 0 ? '0' : '12px 0 0'};font-size:15px;line-height:23px;color:#374151;">${t}</p>`)
    .join('\n');
  const note = p.note
    ? `<tr><td style="padding:20px 32px 0;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#eef5f7;border:1px solid #c4dde3;border-radius:12px;"><tr><td style="padding:14px 16px;${F}font-size:14px;line-height:21px;color:#1f5563;">
<strong style="color:#1c1c1c;">${p.note.lead}</strong> ${p.note.rest}
</td></tr></table>
</td></tr>
`
    : '';
  const button = p.button
    ? `<tr><td style="padding:24px 32px 0;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="border-radius:10px;background:#FED12E;">
<a href="${p.button.url}" style="display:inline-block;padding:12px 24px;${F}font-size:15px;font-weight:600;color:#1c1c1c;text-decoration:none;border-radius:10px;">${p.button.label}</a>
</td></tr></table>
</td></tr>
`
    : '';
  return `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#f3f4f6;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f3f4f6;"><tr><td align="center" style="padding:32px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;background:#ffffff;border-radius:16px;">
<tr><td style="padding:32px 32px 0;"><img src="${LOGO_URL}" width="150" alt="Empowered Vote" style="display:block;border:0;width:150px;height:auto;"></td></tr>
<tr><td style="padding:28px 32px 0;${F}">
<h1 style="margin:0 0 10px;font-size:21px;line-height:28px;font-weight:700;color:#1c1c1c;">${p.heading}</h1>
${paras}
</td></tr>
${note}${button}<tr><td style="padding:28px 32px 32px;">
<p style="margin:0;${F}font-size:12px;line-height:18px;color:#6b7280;">${p.footer}</p>
</td></tr>
</table>
</td></tr></table></body></html>`;
}

/** The same words as plain text, for readers that do not show HTML. */
export function renderEmailText(p: EmailParts): string {
  return [
    p.heading, '',
    ...p.paragraphs.flatMap((t) => [t, '']),
    ...(p.note ? [`${p.note.lead} ${p.note.rest}`, ''] : []),
    ...(p.button ? [`${p.button.label}: ${p.button.url}`, ''] : []),
    p.footer,
  ].join('\n');
}
