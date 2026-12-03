import { REPORT_TOPIC_LABELS, type ReportRequest } from '../../shared/report-contract.ts';

/**
 * The two emails behind an issue report: a detailed one for the Halcyon team
 * and a branded confirmation for the person who wrote in. Every user-supplied
 * value is escaped; the confirmation deliberately does not repeat the message,
 * so the form can never be used to send arbitrary text to someone else.
 */

export interface MailContent {
  subject: string;
  text: string;
  html: string;
}

/** Content-ID of the logo when it travels inside the email as an inline image. */
export const LOGO_CID = 'logo@halcyonweather.com';

/**
 * Where the header logo comes from: the copy attached to the email when there
 * is one (shown even by clients that block remote images), else the site.
 */
export const logoSource = (site: string, embedded: boolean) => (embedded ? `cid:${LOGO_CID}` : `${site}/logo-mark.png`);

const INK = '#13203f';
const MUTED = '#5a6688';
const FAINT = '#7a84a0';
const NAVY = '#0b1430';
const SAND = '#e9b46a';
const FONT = "'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

/**
 * The reporter's name, only when it reads like a name: letters, spaces,
 * apostrophes, hyphens and initials. Anything else (links, digits, long text)
 * is dropped, so the name field cannot carry a message to someone else.
 */
export function displayName(name: string | undefined): string | undefined {
  const clean = name?.replace(/\s+/g, ' ').trim();
  if (!clean || clean.length > 40) return undefined;
  return /^[\p{L}\p{M}'’-]+\.?(?: [\p{L}\p{M}'’-]+\.?){0,4}$/u.test(clean) ? clean : undefined;
}

export const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] as string);

/** The shared email layout: navy header with the logo, white card, footer. */
export function shell(logo: string, title: string, preheader: string, body: string, footer: string): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background:#eef2f9;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#eef2f9;">${escapeHtml(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#eef2f9;">
<tr><td align="center" style="padding:32px 12px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;background:#ffffff;border-radius:20px;overflow:hidden;">
<tr><td style="background:${NAVY};padding:24px 32px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
<td style="vertical-align:middle;"><img src="${escapeHtml(logo)}" width="48" height="48" alt="Halcyon" style="display:block;border:0;border-radius:12px;"></td>
<td style="vertical-align:middle;padding-left:14px;font-family:Georgia,'Times New Roman',serif;font-size:22px;line-height:1.2;color:#ffffff;">Halcyon Weather</td>
</tr></table>
</td></tr>
<tr><td style="padding:32px;font-family:${FONT};color:${INK};">
${body}
</td></tr>
<tr><td style="padding:20px 32px 28px;border-top:1px solid #e3e8f2;font-family:${FONT};font-size:12px;line-height:1.6;color:${FAINT};">
${footer}
</td></tr>
</table>
</td></tr>
</table>
</body>
</html>`;
}

const button = (href: string, label: string) =>
  `<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="border-radius:999px;background:${SAND};">` +
  `<a href="${href}" style="display:inline-block;padding:13px 28px;font-family:${FONT};font-size:15px;font-weight:600;color:#2a1a06;text-decoration:none;border-radius:999px;">${escapeHtml(label)}</a>` +
  '</td></tr></table>';

const fact = (label: string, value: string, big = false) =>
  `<p style="margin:0;font-size:12px;color:${FAINT};">${escapeHtml(label)}</p>` +
  `<p style="margin:2px 0 12px;font-size:${big ? '18px' : '15px'};${big ? 'font-weight:600;letter-spacing:0.02em;' : ''}color:${INK};">${escapeHtml(value)}</p>`;

/**
 * The confirmation the reporter receives. Written like a short personal note
 * rather than a notice: no "if this wasn't you" warnings and a single link,
 * which keeps it clear of the patterns spam filters associate with phishing.
 */
export function confirmationEmail(report: ReportRequest, ticket: string, site: string, logo = logoSource(site, false)): MailContent {
  const topic = REPORT_TOPIC_LABELS[report.topic];
  const name = displayName(report.name);
  const greeting = name ? `Hi ${name},` : 'Hello,';
  const subject = `Thanks for your report (${ticket})`;
  const intro = 'thank you for telling us. Your report is with the Halcyon team, we read every one, and we will write back here if we need more detail.';
  const addMore = 'Want to add something, such as a screenshot? Just reply to this email.';
  const body = `
<h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;font-weight:600;color:${INK};">Thanks for your report</h1>
<p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:${MUTED};">${escapeHtml(greeting)} ${intro}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#f4f7fc;border-radius:14px;"><tr><td style="padding:16px 20px 4px;">
${fact('Reference', ticket, true)}${fact('Topic', topic)}
</td></tr></table>
<p style="margin:20px 0 24px;font-size:15px;line-height:1.6;color:${MUTED};">${addMore}</p>
${button(`${site}/`, 'Open Halcyon')}`;
  const footer = 'Halcyon Weather sent this one-time confirmation for a report sent from the app with this email address.';
  const text = [
    'Thanks for your report',
    '',
    `${greeting} ${intro}`,
    '',
    `Reference: ${ticket}`,
    `Topic: ${topic}`,
    '',
    addMore,
    '',
    `Open Halcyon: ${site}/`,
    '',
    footer,
  ].join('\n');
  return { subject, text, html: shell(logo, subject, `Your report ${ticket} is with the Halcyon team.`, body, footer) };
}

const CONTEXT_LABELS: Record<string, string> = {
  version: 'App version',
  place: 'Place',
  screen: 'Opened from',
  device: 'Device',
  language: 'Language',
  online: 'Online',
  installed: 'Installed app',
};

/** The detailed email the Halcyon team receives. Replying answers the reporter. */
export function teamEmail(report: ReportRequest, ticket: string, site: string, receivedAt: Date, logo = logoSource(site, false)): MailContent {
  const topic = REPORT_TOPIC_LABELS[report.topic];
  const firstLine = report.message.replace(/\s+/g, ' ').trim();
  const subject = `[${ticket}] ${topic}: ${firstLine.length > 60 ? `${firstLine.slice(0, 57)}...` : firstLine}`;
  const when = `${new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(receivedAt)} IST`;
  const from = report.name?.trim() ? `${report.name.trim()} <${report.email}>` : report.email;
  const details: [string, string][] = [
    ['From', from],
    ['Topic', topic],
    ['Received', when],
    ...Object.entries(report.context ?? {})
      .filter(([, v]) => v !== undefined && v !== '')
      .map(([k, v]) => [CONTEXT_LABELS[k] ?? k, typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v)] as [string, string]),
  ];
  const rows = details
    .map(
      ([k, v]) =>
        `<tr><td style="padding:6px 12px 6px 0;font-size:13px;color:${FAINT};white-space:nowrap;vertical-align:top;">${escapeHtml(k)}</td><td style="padding:6px 0;font-size:14px;color:${INK};">${escapeHtml(v)}</td></tr>`,
    )
    .join('');
  const body = `
<h1 style="margin:0 0 4px;font-size:20px;line-height:1.3;font-weight:600;color:${INK};">New report: ${escapeHtml(topic)}</h1>
<p style="margin:0 0 20px;font-size:14px;color:${MUTED};">Reference ${escapeHtml(ticket)}. Reply to this email to answer the reporter directly.</p>
<div style="margin:0 0 20px;padding:16px 18px;background:#f4f7fc;border-radius:14px;font-size:15px;line-height:1.6;color:${INK};white-space:pre-wrap;">${escapeHtml(report.message)}</div>
<table role="presentation" cellpadding="0" cellspacing="0" border="0">${rows}</table>`;
  const text = [
    `New report: ${topic}`,
    `Reference: ${ticket}`,
    '',
    report.message,
    '',
    ...details.map(([k, v]) => `${k}: ${v}`),
    '',
    'Reply to this email to answer the reporter directly.',
  ].join('\n');
  return { subject, text, html: shell(logo, subject, `${topic} from ${report.email}`, body, 'Sent by the Halcyon Weather report form.') };
}
