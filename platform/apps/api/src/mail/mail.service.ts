import { Injectable, Logger } from '@nestjs/common';
import nodemailer, { type Transporter } from 'nodemailer';
import { config } from '../config.js';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Sends email through any SMTP server (Mailpit locally; SES, Resend or Gmail in production). */
@Injectable()
export class MailService {
  private readonly log = new Logger('Mail');
  private readonly transport: Transporter = nodemailer.createTransport(config.smtpUrl);

  async send(to: string, subject: string, opts: { heading: string; paragraphs: string[]; cta?: { label: string; url: string }; footer?: string }) {
    const html = layout(opts.heading, opts.paragraphs, opts.cta, opts.footer);
    const text = [opts.heading, '', ...opts.paragraphs, ...(opts.cta ? ['', `${opts.cta.label}: ${opts.cta.url}`] : [])].join('\n');
    try {
      await this.transport.sendMail({ from: config.mailFrom, to, subject, html, text });
      return true;
    } catch (e) {
      this.log.error(`Failed to send "${subject}" to ${to}: ${(e as Error).message}`);
      return false;
    }
  }
}

function layout(heading: string, paragraphs: string[], cta?: { label: string; url: string }, footer?: string) {
  const ps = paragraphs.map((p) => `<p style="margin:0 0 14px;line-height:1.6;color:#3f3f46">${esc(p)}</p>`).join('');
  const button = cta
    ? `<p style="margin:22px 0"><a href="${esc(cta.url)}" style="background:#4f46e5;color:#fff;text-decoration:none;padding:11px 18px;border-radius:8px;font-weight:600;display:inline-block">${esc(cta.label)}</a></p>
       <p style="margin:0 0 14px;font-size:12px;color:#71717a">Or paste this link: ${esc(cta.url)}</p>`
    : '';
  return `<!doctype html><html><body style="margin:0;background:#f4f4f5;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif">
  <div style="max-width:520px;margin:32px auto;background:#fff;border:1px solid #e4e4e7;border-radius:12px;padding:28px">
    <div style="font-weight:700;color:#4f46e5;margin-bottom:18px">Interview Practice</div>
    <h1 style="font-size:20px;margin:0 0 16px;color:#18181b">${esc(heading)}</h1>
    ${ps}${button}
    <p style="margin:24px 0 0;font-size:12px;color:#a1a1aa">${esc(footer ?? 'You get this email because you have an account on Interview Practice. Change email settings in Settings → Notifications.')}</p>
  </div></body></html>`;
}
