// src/controllers/contactController.ts
import { Request, Response } from "express";

const BREVO_API_URL = "https://api.brevo.com/v3/smtp/email";
const SENDER_NAME   = "EternoLUX";

function esc(v: unknown): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

// ── Internal notification email (sent to info@eternolux.com) ──────────────────
function buildInternalHtml(name: string, email: string, subject: string, message: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>New Contact Message</title></head>
<body style="margin:0;padding:0;background:#f7f4f0;font-family:'Montserrat',Helvetica,Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f7f4f0;padding:40px 16px;">
    <tr><td align="center">
      <table width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;">

        <!-- Logo row -->
        <tr><td align="center" style="padding-bottom:24px;">
          <table cellpadding="0" cellspacing="0"><tr>
            <td style="padding-right:10px;vertical-align:middle;">
              <div style="width:34px;height:34px;background:#c41230;border-radius:50%;text-align:center;line-height:34px;">
                <span style="color:#fff;font-size:15px;font-weight:900;">★</span>
              </div>
            </td>
            <td style="vertical-align:middle;">
              <span style="font-family:'Cormorant Garamond',Georgia,serif;font-size:24px;letter-spacing:-0.01em;">
                <span style="color:#0e0e0e;font-weight:700;">Eterno</span><span style="color:#c41230;font-weight:600;">LUX</span>
              </span>
            </td>
          </tr></table>
        </td></tr>

        <!-- Card -->
        <tr><td style="background:#fff;border-radius:4px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.08);">

          <!-- Red header -->
          <table width="100%" cellpadding="0" cellspacing="0">
            <tr><td style="background:linear-gradient(135deg,#c41230 0%,#8f0d22 100%);padding:28px 36px;position:relative;overflow:hidden;">
              <p style="margin:0 0 6px;font-family:'Montserrat',sans-serif;font-size:8px;font-weight:700;letter-spacing:0.4em;text-transform:uppercase;color:rgba(255,255,255,0.6);">
                Contact Form · New Submission
              </p>
              <p style="margin:0;font-family:'Cormorant Garamond',Georgia,serif;font-size:30px;font-weight:300;color:#fff;line-height:1;">
                New Message Received
              </p>
            </td></tr>
          </table>

          <!-- Details grid -->
          <table width="100%" cellpadding="0" cellspacing="0">
            <tr><td style="padding:32px 36px 8px;">
              ${[
                ["From",    esc(name)],
                ["Email",   esc(email)],
                ["Subject", esc(subject) || "—"],
              ].map(([label, value]) => `
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:14px;">
                <tr>
                  <td style="width:76px;font-family:'Montserrat',sans-serif;font-size:8.5px;font-weight:700;letter-spacing:0.2em;text-transform:uppercase;color:#bbb;padding-top:2px;vertical-align:top;">${label}</td>
                  <td style="font-family:'Montserrat',sans-serif;font-size:13px;color:#111;line-height:1.5;">${value}</td>
                </tr>
              </table>`).join("")}
            </td></tr>
          </table>

          <!-- Divider -->
          <table width="100%" cellpadding="0" cellspacing="0" style="margin:0 36px;width:calc(100% - 72px);">
            <tr><td style="height:1px;background:linear-gradient(to right,#f0ebe5,#e8e3dd,#f0ebe5);"></td></tr>
          </table>

          <!-- Message body -->
          <table width="100%" cellpadding="0" cellspacing="0">
            <tr><td style="padding:24px 36px 32px;">
              <p style="margin:0 0 12px;font-family:'Montserrat',sans-serif;font-size:8.5px;font-weight:700;letter-spacing:0.22em;text-transform:uppercase;color:#bbb;">Message</p>
              <div style="background:#faf8f6;border-left:3px solid #c41230;padding:18px 22px;">
                <p style="margin:0;font-family:'Montserrat',sans-serif;font-size:13px;color:#333;line-height:1.85;white-space:pre-wrap;">${esc(message)}</p>
              </div>

              <!-- Reply CTA -->
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-top:28px;">
                <tr>
                  <td>
                    <a href="mailto:${esc(email)}?subject=Re%3A%20${encodeURIComponent((subject || "Your message to EternoLux").slice(0,80))}"
                      style="display:inline-block;background:linear-gradient(135deg,#c41230 0%,#9e0f27 100%);color:#fff;text-decoration:none;font-family:'Montserrat',sans-serif;font-size:9.5px;font-weight:700;letter-spacing:0.2em;text-transform:uppercase;padding:13px 30px;border-radius:100px;">
                      ↩ Reply to ${esc(name)}
                    </a>
                  </td>
                </tr>
              </table>
            </td></tr>
          </table>

          <!-- Dark footer strip -->
          <table width="100%" cellpadding="0" cellspacing="0">
            <tr><td style="background:#0e0e0e;padding:16px 36px;">
              <p style="margin:0;font-family:'Montserrat',sans-serif;font-size:9px;color:rgba(255,255,255,0.3);letter-spacing:0.12em;">
                EternoLUX · Internal notification · Submitted via eternolux.com/contact
              </p>
            </td></tr>
          </table>

        </td></tr>

        <!-- Legal -->
        <tr><td align="center" style="padding-top:20px;">
          <p style="margin:0;font-family:'Montserrat',sans-serif;font-size:10px;color:#c0b8b0;line-height:1.6;">
            This message was submitted via the EternoLux contact form.
          </p>
        </td></tr>

      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

// ── Customer auto-reply email (sent to the person who submitted the form) ──────
function buildAutoReplyHtml(name: string, subject: string, message: string, frontendUrl: string): string {
  const firstName = esc(name.trim().split(" ")[0]);
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><title>We received your message — EternoLUX</title></head>
<body style="margin:0;padding:0;background:#f7f7f5;font-family:'Montserrat',Helvetica,Arial,sans-serif;">

  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f7f7f5;padding:40px 16px;">
    <tr><td align="center">
      <table width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;">

        <!-- Logo -->
        <tr><td align="center" style="padding-bottom:28px;">
          <table cellpadding="0" cellspacing="0"><tr>
            <td style="padding-right:10px;vertical-align:middle;">
              <div style="width:36px;height:36px;background:#c41230;border-radius:50%;text-align:center;line-height:36px;">
                <span style="color:#fff;font-size:16px;font-weight:900;line-height:36px;">★</span>
              </div>
            </td>
            <td style="vertical-align:middle;">
              <span style="font-family:'Cormorant Garamond',Georgia,serif;font-size:26px;letter-spacing:-0.01em;line-height:1;">
                <span style="color:#0e0e0e;font-weight:700;">Eterno</span><span style="color:#c41230;font-weight:600;">LUX</span>
              </span>
            </td>
          </tr></table>
        </td></tr>

        <!-- Main card -->
        <tr><td style="background:#ffffff;border-radius:20px;overflow:hidden;box-shadow:0 2px 20px rgba(0,0,0,0.08);">

          <!-- Hero banner -->
          <table width="100%" cellpadding="0" cellspacing="0">
            <tr><td style="background:linear-gradient(135deg,#0e0e0e 0%,#1c1c1c 60%,#2a0a12 100%);padding:48px 40px;text-align:center;">

              <!-- Icon -->
              <div style="margin:0 auto 18px;">
                <div style="display:inline-block;width:56px;height:56px;background:#c41230;border-radius:50%;text-align:center;line-height:56px;">
                  <span style="color:#fff;font-size:22px;line-height:56px;">✉</span>
                </div>
              </div>

              <p style="margin:0 0 8px;font-family:'Montserrat',sans-serif;font-size:8.5px;font-weight:700;letter-spacing:0.4em;text-transform:uppercase;color:#c41230;">
                Message Received
              </p>
              <h1 style="margin:0 0 12px;font-family:'Cormorant Garamond',Georgia,serif;font-size:36px;font-weight:600;color:#ffffff;letter-spacing:-0.01em;line-height:1.1;">
                Thank you, ${firstName}.
              </h1>
              <p style="margin:0 auto;font-family:'Montserrat',sans-serif;font-size:12px;color:rgba(255,255,255,0.45);line-height:1.75;max-width:360px;">
                We've received your message and our team will get back to you within 24 hours on business days.
              </p>

            </td></tr>
          </table>

          <!-- Body -->
          <table width="100%" cellpadding="0" cellspacing="0">
            <tr><td style="padding:40px 40px 32px;">

              <!-- What happens next -->
              <p style="margin:0 0 6px;font-family:'Montserrat',sans-serif;font-size:8.5px;font-weight:700;letter-spacing:0.3em;text-transform:uppercase;color:#bbb;">What happens next</p>
              <table width="100%" cellpadding="0" cellspacing="0" style="margin:16px 0 32px;">
                ${[
                  ["01", "Message logged", "Your enquiry has been securely received by our team."],
                  ["02", "Review in progress", "A team member will review your message shortly."],
                  ["03", "Personal reply", "We'll respond directly to this email within 24 hours."],
                ].map(([num, title, desc]) => `
                <tr>
                  <td style="padding:14px 0;border-top:1px solid #f2f2f2;vertical-align:top;">
                    <table cellpadding="0" cellspacing="0" width="100%"><tr>
                      <td style="width:36px;vertical-align:top;padding-top:2px;">
                        <span style="font-family:'Cormorant Garamond',Georgia,serif;font-size:18px;font-weight:700;color:#c41230;opacity:0.5;">${num}</span>
                      </td>
                      <td style="vertical-align:top;">
                        <p style="margin:0 0 2px;font-family:'Montserrat',sans-serif;font-size:12px;font-weight:700;color:#0e0e0e;">${title}</p>
                        <p style="margin:0;font-family:'Montserrat',sans-serif;font-size:11px;color:#888;line-height:1.55;">${desc}</p>
                      </td>
                    </tr></table>
                  </td>
                </tr>`).join("")}
              </table>

              <!-- Your message recap -->
              <p style="margin:0 0 12px;font-family:'Montserrat',sans-serif;font-size:8.5px;font-weight:700;letter-spacing:0.22em;text-transform:uppercase;color:#bbb;">Your message</p>
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:8px;">
                <tr>
                  <td style="width:68px;font-family:'Montserrat',sans-serif;font-size:8.5px;font-weight:700;letter-spacing:0.15em;text-transform:uppercase;color:#bbb;padding-bottom:10px;vertical-align:top;">Subject</td>
                  <td style="font-family:'Montserrat',sans-serif;font-size:12px;color:#555;padding-bottom:10px;">${esc(subject) || "—"}</td>
                </tr>
              </table>
              <div style="background:#faf8f6;border-left:3px solid #c41230;padding:16px 20px;margin-bottom:32px;">
                <p style="margin:0;font-family:'Montserrat',sans-serif;font-size:12px;color:#555;line-height:1.8;white-space:pre-wrap;">${esc(message)}</p>
              </div>

              <!-- Divider -->
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px;">
                <tr><td style="height:1px;background:linear-gradient(to right,transparent,#e8e8e8,transparent);"></td></tr>
              </table>

              <!-- CTAs -->
              <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px;">
                <tr>
                  <td width="50%" style="padding-right:8px;">
                    <a href="${frontendUrl}/products"
                      style="display:block;background:#c41230;color:#fff;text-decoration:none;font-family:'Montserrat',sans-serif;font-size:9.5px;font-weight:700;letter-spacing:0.2em;text-transform:uppercase;padding:13px 16px;border-radius:100px;text-align:center;">
                      Shop the Collection
                    </a>
                  </td>
                  <td width="50%" style="padding-left:8px;">
                    <a href="${frontendUrl}/deals"
                      style="display:block;background:transparent;color:#0e0e0e;text-decoration:none;font-family:'Montserrat',sans-serif;font-size:9.5px;font-weight:700;letter-spacing:0.2em;text-transform:uppercase;padding:12px 16px;border-radius:100px;text-align:center;border:1.5px solid #0e0e0e;">
                      View Deals
                    </a>
                  </td>
                </tr>
              </table>

              <!-- Footer note -->
              <p style="margin:0;font-family:'Montserrat',sans-serif;font-size:11px;color:#aaa;text-align:center;line-height:1.7;">
                Urgent? Contact us directly at<br/>
                <a href="mailto:info@eternolux.com" style="color:#c41230;text-decoration:none;font-weight:600;">info@eternolux.com</a>
              </p>

            </td></tr>
          </table>

          <!-- Dark footer strip -->
          <table width="100%" cellpadding="0" cellspacing="0">
            <tr><td style="background:#0e0e0e;padding:20px 40px;text-align:center;">
              <p style="margin:0;font-family:'Montserrat',sans-serif;font-size:9px;color:rgba(255,255,255,0.25);letter-spacing:0.15em;text-transform:uppercase;line-height:1.8;">
                EternoLUX &nbsp;·&nbsp; Luxury Without Compromise<br/>
                <a href="${frontendUrl}" style="color:rgba(255,255,255,0.35);text-decoration:none;">eternolux.com</a>
                &nbsp;·&nbsp;
                <a href="mailto:info@eternolux.com" style="color:rgba(255,255,255,0.35);text-decoration:none;">info@eternolux.com</a>
              </p>
            </td></tr>
          </table>

        </td></tr>

        <!-- Legal -->
        <tr><td align="center" style="padding-top:24px;">
          <p style="margin:0;font-family:'Montserrat',sans-serif;font-size:10px;color:#bbb;line-height:1.7;text-align:center;">
            © ${new Date().getFullYear()} EternoLUX. All rights reserved.<br/>
            You received this because you submitted a message via eternolux.com/contact.
          </p>
        </td></tr>

      </table>
    </td></tr>
  </table>

</body>
</html>`;
}

// POST /api/contact
export async function submitContact(req: Request, res: Response): Promise<void> {
  try {
    const { name, email, subject, message } = req.body ?? {};

    if (!name?.trim() || !email?.trim() || !message?.trim()) {
      res.status(400).json({ success: false, message: "Name, email, and message are required." });
      return;
    }

    const BREVO_API_KEY = process.env.BREVO_API_KEY;
    const SENDER_EMAIL  = process.env.BREVO_SENDER_EMAIL ?? "noreply@eternolux.com";
    const FRONTEND_URL  = process.env.FRONTEND_URL ?? "https://eternolux.com";
    const RECIPIENT     = "info@eternolux.com";

    if (!BREVO_API_KEY) {
      console.warn("⚠️  BREVO_API_KEY not set — skipping contact emails");
      res.status(200).json({ success: true, message: "Message received." });
      return;
    }

    const sendEmail = (payload: object) =>
      fetch(BREVO_API_URL, {
        method:  "POST",
        headers: { "api-key": BREVO_API_KEY, "Content-Type": "application/json" },
        body:    JSON.stringify(payload),
      });

    // 1️⃣  Internal notification → info@eternolux.com
    const internalRes = await sendEmail({
      sender:      { name: SENDER_NAME, email: SENDER_EMAIL },
      to:          [{ email: RECIPIENT, name: "EternoLUX Team" }],
      replyTo:     { email: email.trim(), name: name.trim() },
      subject:     `Contact Form: ${subject?.trim() || "New Message"} — from ${name.trim()}`,
      htmlContent: buildInternalHtml(name.trim(), email.trim(), subject?.trim() ?? "", message.trim()),
    });

    if (!internalRes.ok) {
      const err = await internalRes.text();
      console.error(`❌ Brevo internal contact email failed [${internalRes.status}]:`, err);
      res.status(500).json({ success: false, message: "Failed to send message. Please try again." });
      return;
    }

    // 2️⃣  Auto-reply → customer (fire-and-forget, don't fail if this bounces)
    sendEmail({
      sender:      { name: SENDER_NAME, email: SENDER_EMAIL },
      to:          [{ email: email.trim(), name: name.trim() }],
      subject:     `We received your message — EternoLUX`,
      htmlContent: buildAutoReplyHtml(name.trim(), subject?.trim() ?? "", message.trim(), FRONTEND_URL),
    }).then(async r => {
      if (!r.ok) console.error(`❌ Brevo auto-reply failed [${r.status}]:`, await r.text());
      else console.log(`📧 Contact auto-reply sent → ${email}`);
    }).catch(err => console.error("❌ Contact auto-reply error:", err.message));

    console.log(`📧 Contact form received → ${email} | Subject: ${subject}`);
    res.status(200).json({ success: true, message: "Message sent successfully." });
  } catch (err) {
    console.error("❌ POST /api/contact:", err);
    res.status(500).json({ success: false, message: "Failed to send message." });
  }
}
