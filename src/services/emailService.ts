// src/services/emailService.ts
// Sends transactional emails via Brevo REST API (fetch-compatible — works in CF Workers).

const BREVO_API_URL = "https://api.brevo.com/v3/smtp/email";
const SENDER_NAME   = "EternoLUX";

// Escape user-supplied strings before inserting into HTML email templates
function esc(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#x27;");
}

// ─── Types ────────────────────────────────────────────────────────────────────

export interface EmailOrderItem {
  productName:  string;
  productSku:   string;
  quantity:     number;
  price:        string;   // e.g. "85.00"
  subtotal:     string;   // e.g. "85.00"
  productImage: string;
}

export interface OrderConfirmationData {
  orderNumber:       string;
  customerFirstName: string;
  customerLastName:  string;
  customerEmail:     string;
  items:             EmailOrderItem[];
  subtotal:          string;
  shipping:          string;
  tax:               string;
  total:             string;
  paymentMethod?:    string;
  shippingAddress: {
    street:  string;
    city:    string;
    state:   string;
    zip:     string;
    country: string;
  };
}

// ─── HTML template ────────────────────────────────────────────────────────────

function buildOrderConfirmationHtml(data: OrderConfirmationData): string {
  const itemRows = data.items
    .map(
      (item) => `
      <tr>
        <td style="padding:12px 0;border-bottom:1px solid #f0f0f0;vertical-align:top;">
          ${
            item.productImage
              ? `<img src="${esc(item.productImage)}" alt="${esc(item.productName)}"
                  width="56" height="56"
                  style="border-radius:8px;object-fit:cover;display:block;margin-right:14px;float:left;" />`
              : `<div style="width:56px;height:56px;background:#f5f5f5;border-radius:8px;float:left;margin-right:14px;"></div>`
          }
          <div style="overflow:hidden;">
            <div style="font-family:'Montserrat',sans-serif;font-size:12px;font-weight:700;color:#0e0e0e;margin-bottom:3px;">
              ${esc(item.productName)}
            </div>
            <div style="font-family:'Montserrat',sans-serif;font-size:10px;color:#999;letter-spacing:0.05em;">
              SKU: ${esc(item.productSku)} &nbsp;·&nbsp; Qty: ${item.quantity}
            </div>
          </div>
        </td>
        <td style="padding:12px 0;border-bottom:1px solid #f0f0f0;text-align:right;vertical-align:top;font-family:'Montserrat',sans-serif;font-size:13px;font-weight:700;color:#0e0e0e;white-space:nowrap;">
          $${parseFloat(item.subtotal).toLocaleString("en-US", { minimumFractionDigits: 2 })}
        </td>
      </tr>`,
    )
    .join("");

  const shippingLine =
    parseFloat(data.shipping) > 0
      ? `<tr>
          <td style="font-family:'Montserrat',sans-serif;font-size:12px;color:#666;padding:5px 0;">Shipping</td>
          <td style="font-family:'Montserrat',sans-serif;font-size:12px;color:#666;text-align:right;padding:5px 0;">
            $${parseFloat(data.shipping).toFixed(2)}
          </td>
        </tr>`
      : `<tr>
          <td style="font-family:'Montserrat',sans-serif;font-size:12px;color:#666;padding:5px 0;">Shipping</td>
          <td style="font-family:'Montserrat',sans-serif;font-size:12px;color:#22c55e;font-weight:700;text-align:right;padding:5px 0;">FREE</td>
        </tr>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Order Confirmed — ${esc(data.orderNumber)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f7f7f5;font-family:'Montserrat',Helvetica,Arial,sans-serif;">

  <!-- Wrapper -->
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f7f7f5;padding:40px 16px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;">

          <!-- ── HEADER ── -->
          <tr>
            <td align="center" style="padding-bottom:28px;">
              <table cellpadding="0" cellspacing="0">
                <tr>
                  <td style="vertical-align:middle;padding-right:10px;">
                    <div style="width:36px;height:36px;background:#c41230;border-radius:50%;text-align:center;line-height:36px;">
                      <span style="color:#fff;font-size:16px;font-weight:900;">★</span>
                    </div>
                  </td>
                  <td style="vertical-align:middle;">
                    <span style="font-family:'Cormorant Garamond',Georgia,serif;font-size:26px;letter-spacing:-0.01em;line-height:1;">
                      <span style="color:#0e0e0e;font-weight:700;">Eterno</span><span style="color:#c41230;font-weight:600;">LUX</span>
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- ── CONFIRMATION CARD ── -->
          <tr>
            <td style="background:#ffffff;border-radius:20px;overflow:hidden;box-shadow:0 2px 16px rgba(0,0,0,0.07);">

              <!-- Hero banner -->
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="background:linear-gradient(135deg,#0e0e0e 0%,#1c1c1c 100%);padding:36px 40px;text-align:center;">
                    <div style="width:52px;height:52px;background:#c41230;border-radius:50%;margin:0 auto 16px;text-align:center;line-height:52px;">
                      <span style="color:#fff;font-size:24px;line-height:52px;">✓</span>
                    </div>
                    <h1 style="margin:0 0 8px;font-family:'Cormorant Garamond',Georgia,serif;font-size:28px;font-weight:600;color:#fff;letter-spacing:-0.01em;">
                      Order Confirmed
                    </h1>
                    <p style="margin:0;font-family:'Montserrat',sans-serif;font-size:11px;color:#999;letter-spacing:0.12em;text-transform:uppercase;">
                      ${esc(data.orderNumber)}
                    </p>
                  </td>
                </tr>
              </table>

              <!-- Body -->
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="padding:36px 40px;">

                    <!-- Greeting -->
                    <p style="margin:0 0 24px;font-family:'Montserrat',sans-serif;font-size:14px;color:#333;line-height:1.6;">
                      Hello <strong>${esc(data.customerFirstName)}</strong>,<br/>
                      Thank you for your order. We've received it and will begin processing shortly.
                    </p>

                    <!-- Items table -->
                    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:24px;">
                      <tr>
                        <td colspan="2" style="font-family:'Montserrat',sans-serif;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.15em;color:#999;padding-bottom:12px;border-bottom:2px solid #0e0e0e;">
                          Items Ordered
                        </td>
                      </tr>
                      ${itemRows}
                    </table>

                    <!-- Totals -->
                    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px;">
                      <tr>
                        <td style="font-family:'Montserrat',sans-serif;font-size:12px;color:#666;padding:5px 0;">Subtotal</td>
                        <td style="font-family:'Montserrat',sans-serif;font-size:12px;color:#666;text-align:right;padding:5px 0;">
                          $${parseFloat(data.subtotal).toFixed(2)}
                        </td>
                      </tr>
                      ${shippingLine}
                      <tr>
                        <td style="font-family:'Montserrat',sans-serif;font-size:12px;color:#666;padding:5px 0;">Tax</td>
                        <td style="font-family:'Montserrat',sans-serif;font-size:12px;color:#666;text-align:right;padding:5px 0;">
                          $${parseFloat(data.tax).toFixed(2)}
                        </td>
                      </tr>
                      <tr>
                        <td colspan="2" style="padding-top:12px;border-top:1px solid #f0f0f0;"></td>
                      </tr>
                      <tr>
                        <td style="font-family:'Montserrat',sans-serif;font-size:15px;font-weight:800;color:#0e0e0e;padding:4px 0;">Total</td>
                        <td style="font-family:'Montserrat',sans-serif;font-size:15px;font-weight:800;color:#c41230;text-align:right;padding:4px 0;">
                          $${parseFloat(data.total).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    </table>

                    <!-- Two-col: shipping + payment -->
                    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px;">
                      <tr>
                        <td width="50%" style="vertical-align:top;padding-right:12px;">
                          <div style="background:#f7f7f5;border-radius:12px;padding:16px;">
                            <div style="font-family:'Montserrat',sans-serif;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.15em;color:#999;margin-bottom:8px;">
                              Ship To
                            </div>
                            <div style="font-family:'Montserrat',sans-serif;font-size:12px;color:#333;line-height:1.7;">
                              ${esc(data.customerFirstName)} ${esc(data.customerLastName)}<br/>
                              ${esc(data.shippingAddress.street)}<br/>
                              ${esc(data.shippingAddress.city)}, ${esc(data.shippingAddress.state)} ${esc(data.shippingAddress.zip)}<br/>
                              ${esc(data.shippingAddress.country)}
                            </div>
                          </div>
                        </td>
                        <td width="50%" style="vertical-align:top;padding-left:12px;">
                          <div style="background:#f7f7f5;border-radius:12px;padding:16px;">
                            <div style="font-family:'Montserrat',sans-serif;font-size:10px;font-weight:700;text-transform:uppercase;letter-spacing:0.15em;color:#999;margin-bottom:8px;">
                              Payment
                            </div>
                            <div style="font-family:'Montserrat',sans-serif;font-size:12px;color:#333;line-height:1.7;">
                              ${data.paymentMethod
                              ? esc(data.paymentMethod.charAt(0).toUpperCase() + data.paymentMethod.slice(1))
                              : "Stripe"}<br/>
                              <span style="color:#22c55e;font-weight:700;">✓ Paid</span>
                            </div>
                          </div>
                        </td>
                      </tr>
                    </table>

                    <!-- CTA -->
                    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px;">
                      <tr>
                        <td align="center">
                          <a href="${process.env.FRONTEND_URL ?? "https://eternolux.com"}/orders"
                            style="display:inline-block;background:#c41230;color:#fff;text-decoration:none;font-family:'Montserrat',sans-serif;font-size:11px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;padding:14px 36px;border-radius:100px;">
                            View My Orders
                          </a>
                        </td>
                      </tr>
                    </table>

                    <!-- Footer note -->
                    <p style="margin:0;font-family:'Montserrat',sans-serif;font-size:11px;color:#aaa;text-align:center;line-height:1.6;">
                      Questions? Reply to this email or contact us at<br/>
                      <a href="mailto:support@eternolux.com" style="color:#c41230;text-decoration:none;">support@eternolux.com</a>
                    </p>

                  </td>
                </tr>
              </table>

            </td>
          </tr>

          <!-- ── FOOTER ── -->
          <tr>
            <td align="center" style="padding-top:28px;">
              <p style="margin:0;font-family:'Montserrat',sans-serif;font-size:10px;color:#bbb;line-height:1.6;">
                © ${new Date().getFullYear()} EternoLUX. All rights reserved.<br/>
                You received this email because you placed an order on EternoLUX.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>

</body>
</html>`;
}

// ─── Send order confirmation ───────────────────────────────────────────────────

export async function sendOrderConfirmation(data: OrderConfirmationData): Promise<void> {
  const BREVO_API_KEY = process.env.BREVO_API_KEY;
  const SENDER_EMAIL  = process.env.BREVO_SENDER_EMAIL ?? "noreply@eternolux.com";

  if (!BREVO_API_KEY) {
    console.warn("⚠️  BREVO_API_KEY not set — skipping order confirmation email");
    return;
  }

  const payload = {
    sender:      { name: SENDER_NAME, email: SENDER_EMAIL },
    to:          [{ email: data.customerEmail, name: `${data.customerFirstName} ${data.customerLastName}` }],
    subject:     `Your EternoLUX order is confirmed — ${data.orderNumber}`,
    htmlContent: buildOrderConfirmationHtml(data),
  };

  const res = await fetch(BREVO_API_URL, {
    method:  "POST",
    headers: {
      "api-key":      BREVO_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  if (!res.ok) {
    const err = await res.text();
    console.error(`❌ Brevo sendOrderConfirmation failed [${res.status}]:`, err);
    // Non-throwing — email failure should never block order creation response
  } else {
    console.log(`📧 Order confirmation sent → ${data.customerEmail} (${data.orderNumber})`);
  }
}

// ─── Subscriber welcome email ─────────────────────────────────────────────────

export async function sendSubscriberConfirmation({ email }: { email: string }): Promise<void> {
  const BREVO_API_KEY = process.env.BREVO_API_KEY;
  const SENDER_EMAIL  = process.env.BREVO_SENDER_EMAIL ?? "noreply@eternolux.com";
  const FRONTEND_URL  = process.env.FRONTEND_URL ?? "https://eternolux.com";

  if (!BREVO_API_KEY) {
    console.warn("⚠️  BREVO_API_KEY not set — skipping subscriber confirmation email");
    return;
  }

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Welcome to EternoLUX</title>
</head>
<body style="margin:0;padding:0;background:#f7f7f5;font-family:'Montserrat',Helvetica,Arial,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f7f7f5;padding:40px 16px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">

          <!-- Logo -->
          <tr>
            <td align="center" style="padding-bottom:24px;">
              <table cellpadding="0" cellspacing="0">
                <tr>
                  <td style="vertical-align:middle;padding-right:10px;">
                    <div style="width:34px;height:34px;background:#c41230;border-radius:50%;text-align:center;line-height:34px;">
                      <span style="color:#fff;font-size:15px;font-weight:900;">★</span>
                    </div>
                  </td>
                  <td style="vertical-align:middle;">
                    <span style="font-family:'Cormorant Garamond',Georgia,serif;font-size:24px;letter-spacing:-0.01em;line-height:1;">
                      <span style="color:#0e0e0e;font-weight:700;">Eterno</span><span style="color:#c41230;font-weight:600;">LUX</span>
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Card -->
          <tr>
            <td style="background:#ffffff;border-radius:20px;overflow:hidden;box-shadow:0 2px 16px rgba(0,0,0,0.07);">

              <!-- Hero -->
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="background:linear-gradient(135deg,#0e0e0e 0%,#1c1c1c 100%);padding:36px 40px;text-align:center;">
                    <div style="width:52px;height:52px;background:#c41230;border-radius:50%;margin:0 auto 16px;text-align:center;line-height:52px;">
                      <span style="color:#fff;font-size:24px;line-height:52px;">✓</span>
                    </div>
                    <p style="margin:0 0 10px;font-family:'Montserrat',sans-serif;font-size:10px;font-weight:700;letter-spacing:0.3em;text-transform:uppercase;color:#c41230;">
                      Subscription Confirmed
                    </p>
                    <h1 style="margin:0;font-family:'Cormorant Garamond',Georgia,serif;font-size:30px;font-weight:600;color:#fff;letter-spacing:-0.01em;line-height:1.2;">
                      You&rsquo;re on the list.
                    </h1>
                  </td>
                </tr>
              </table>

              <!-- Body -->
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="padding:36px 40px;">
                    <p style="margin:0 0 8px;font-family:'Montserrat',sans-serif;font-size:13px;font-weight:700;color:#0e0e0e;">
                      Your subscription to EternoLUX is confirmed!
                    </p>
                    <p style="margin:0 0 20px;font-family:'Montserrat',sans-serif;font-size:13px;color:#333;line-height:1.7;">
                      Welcome to the EternoLUX insider list. Every Thursday we send you the best price drops, exclusive deal codes, and new arrivals across 500+ luxury brands — before they go public.
                    </p>

                    <!-- Perks -->
                    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px;">
                      ${[
                        ["🔔", "Price drop alerts",       "Be the first to know when a luxury item drops in price."],
                        ["🎟️", "Exclusive deal codes",   "Codes shared only with EternoLUX subscribers."],
                        ["✨", "Curated new arrivals",    "Hand-picked pieces across 13 luxury categories."],
                      ].map(([icon, title, desc]) => `
                      <tr>
                        <td style="padding:10px 0;border-bottom:1px solid #f5f5f5;vertical-align:top;">
                          <table cellpadding="0" cellspacing="0">
                            <tr>
                              <td style="width:36px;font-size:18px;vertical-align:top;padding-top:2px;">${icon}</td>
                              <td>
                                <p style="margin:0 0 2px;font-family:'Montserrat',sans-serif;font-size:12px;font-weight:700;color:#0e0e0e;">${title}</p>
                                <p style="margin:0;font-family:'Montserrat',sans-serif;font-size:11px;color:#888;line-height:1.5;">${desc}</p>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>`).join("")}
                    </table>

                    <!-- CTA -->
                    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:28px;">
                      <tr>
                        <td align="center">
                          <a href="${FRONTEND_URL}/products"
                            style="display:inline-block;background:#c41230;color:#fff;text-decoration:none;font-family:'Montserrat',sans-serif;font-size:11px;font-weight:700;letter-spacing:0.18em;text-transform:uppercase;padding:14px 36px;border-radius:100px;">
                            Explore the Collection
                          </a>
                        </td>
                      </tr>
                    </table>

                    <p style="margin:0;font-family:'Montserrat',sans-serif;font-size:11px;color:#aaa;text-align:center;line-height:1.6;">
                      You&rsquo;ll hear from us every Thursday. No spam, ever.<br/>
                      To unsubscribe, reply with &ldquo;unsubscribe&rdquo; to this email.
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Footer -->
          <tr>
            <td align="center" style="padding-top:24px;">
              <p style="margin:0;font-family:'Montserrat',sans-serif;font-size:10px;color:#bbb;line-height:1.6;">
                © ${new Date().getFullYear()} EternoLUX. All rights reserved.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  const res = await fetch(BREVO_API_URL, {
    method:  "POST",
    headers: { "api-key": BREVO_API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({
      sender:      { name: SENDER_NAME, email: SENDER_EMAIL },
      to:          [{ email }],
      subject:     "Welcome to EternoLUX — you're on the list ✦",
      htmlContent: html,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    console.error(`❌ Brevo sendSubscriberConfirmation failed [${res.status}]:`, err);
  } else {
    console.log(`📧 Subscriber welcome sent → ${email}`);
  }
}

// ─── Account welcome email (sent on first sign-up) ───────────────────────────

export interface WelcomeEmailData {
  email:     string;
  firstName: string | null;
  lastName:  string | null;
}

export async function sendWelcomeEmail(data: WelcomeEmailData): Promise<void> {
  const BREVO_API_KEY = process.env.BREVO_API_KEY;
  const SENDER_EMAIL  = process.env.BREVO_SENDER_EMAIL ?? "noreply@eternolux.com";
  const FRONTEND_URL  = process.env.FRONTEND_URL ?? "https://eternolux.com";

  if (!BREVO_API_KEY) {
    console.warn("⚠️  BREVO_API_KEY not set — skipping welcome email");
    return;
  }

  const firstName = esc(data.firstName ?? "");
  const greeting  = firstName ? `Hello, ${firstName}` : "Welcome";

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Welcome to EternoLUX</title>
</head>
<body style="margin:0;padding:0;background:#f7f7f5;font-family:'Montserrat',Helvetica,Arial,sans-serif;">

  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f7f7f5;padding:40px 16px;">
    <tr>
      <td align="center">
        <table width="100%" cellpadding="0" cellspacing="0" style="max-width:580px;">

          <!-- ── LOGO ── -->
          <tr>
            <td align="center" style="padding-bottom:28px;">
              <table cellpadding="0" cellspacing="0">
                <tr>
                  <td style="vertical-align:middle;padding-right:10px;">
                    <div style="width:36px;height:36px;background:#c41230;border-radius:50%;text-align:center;line-height:36px;">
                      <span style="color:#fff;font-size:16px;font-weight:900;line-height:36px;">★</span>
                    </div>
                  </td>
                  <td style="vertical-align:middle;">
                    <span style="font-family:'Cormorant Garamond',Georgia,serif;font-size:26px;letter-spacing:-0.01em;line-height:1;">
                      <span style="color:#0e0e0e;font-weight:700;">Eterno</span><span style="color:#c41230;font-weight:600;">LUX</span>
                    </span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- ── CARD ── -->
          <tr>
            <td style="background:#ffffff;border-radius:20px;overflow:hidden;box-shadow:0 2px 20px rgba(0,0,0,0.08);">

              <!-- Hero -->
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="background:linear-gradient(135deg,#0e0e0e 0%,#1c1c1c 60%,#2a0a12 100%);padding:48px 40px;text-align:center;">

                    <!-- Diamond ornament -->
                    <div style="margin:0 auto 20px;">
                      <div style="display:inline-block;width:56px;height:56px;background:#c41230;border-radius:50%;text-align:center;line-height:56px;">
                        <span style="color:#fff;font-size:26px;line-height:56px;">✦</span>
                      </div>
                    </div>

                    <!-- Eyebrow -->
                    <p style="margin:0 0 10px;font-family:'Montserrat',sans-serif;font-size:9px;font-weight:700;letter-spacing:0.4em;text-transform:uppercase;color:#c41230;">
                      Member Account Created
                    </p>

                    <!-- Headline -->
                    <h1 style="margin:0 0 12px;font-family:'Cormorant Garamond',Georgia,serif;font-size:36px;font-weight:600;color:#ffffff;letter-spacing:-0.01em;line-height:1.15;">
                      ${greeting}.
                    </h1>

                    <!-- Subline -->
                    <p style="margin:0;font-family:'Montserrat',sans-serif;font-size:12px;color:rgba(255,255,255,0.45);line-height:1.7;max-width:380px;margin:0 auto;">
                      Your EternoLUX account is ready. Explore 500&plus; luxury brands curated for the discerning collector.
                    </p>

                  </td>
                </tr>
              </table>

              <!-- ── BODY ── -->
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="padding:40px 40px 32px;">

                    <!-- Intro -->
                    <p style="margin:0 0 28px;font-family:'Montserrat',sans-serif;font-size:13px;color:#444;line-height:1.8;">
                      Your account gives you access to the full EternoLUX experience &mdash; from exclusive member pricing to a personalised wishlist and full order history.
                    </p>

                    <!-- ── PERKS GRID ── -->
                    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:32px;">
                      <tr>
                        <td style="padding-bottom:6px;" colspan="2">
                          <p style="margin:0;font-family:'Montserrat',sans-serif;font-size:9px;font-weight:700;letter-spacing:0.3em;text-transform:uppercase;color:#bbb;">
                            What&rsquo;s included
                          </p>
                        </td>
                      </tr>

                      ${[
                        ["🛍️", "Curated Luxury Catalog",    "500+ brands across watches, fragrance, beauty & accessories."],
                        ["❤️", "Personal Wishlist",          "Save pieces you love and revisit them anytime."],
                        ["📦", "Order Tracking",             "Real-time status on every purchase, from checkout to delivery."],
                        ["🔔", "Deal Radar Alerts",          "Get notified first when prices drop on items you&rsquo;re watching."],
                        ["🎟️", "Member-Only Codes",         "Exclusive discount codes shared only with EternoLUX members."],
                      ].map(([icon, title, desc]) => `
                      <tr>
                        <td style="padding:13px 0;border-top:1px solid #f2f2f2;vertical-align:top;">
                          <table cellpadding="0" cellspacing="0" width="100%">
                            <tr>
                              <td style="width:42px;vertical-align:middle;font-size:20px;">${icon}</td>
                              <td style="vertical-align:middle;">
                                <p style="margin:0 0 2px;font-family:'Montserrat',sans-serif;font-size:12px;font-weight:700;color:#0e0e0e;">${title}</p>
                                <p style="margin:0;font-family:'Montserrat',sans-serif;font-size:11px;color:#888;line-height:1.5;">${desc}</p>
                              </td>
                            </tr>
                          </table>
                        </td>
                      </tr>`).join("")}
                    </table>

                    <!-- ── DIVIDER ── -->
                    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:32px;">
                      <tr>
                        <td style="height:1px;background:linear-gradient(to right,transparent,#e8e8e8,transparent);"></td>
                      </tr>
                    </table>

                    <!-- ── CTAs ── -->
                    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:32px;">
                      <tr>
                        <!-- Primary CTA -->
                        <td width="50%" style="padding-right:8px;">
                          <a href="${FRONTEND_URL}/products"
                            style="display:block;background:#c41230;color:#ffffff;text-decoration:none;font-family:'Montserrat',sans-serif;font-size:10px;font-weight:700;letter-spacing:0.2em;text-transform:uppercase;padding:14px 20px;border-radius:100px;text-align:center;">
                            Shop the Collection
                          </a>
                        </td>
                        <!-- Secondary CTA -->
                        <td width="50%" style="padding-left:8px;">
                          <a href="${FRONTEND_URL}/profile"
                            style="display:block;background:transparent;color:#0e0e0e;text-decoration:none;font-family:'Montserrat',sans-serif;font-size:10px;font-weight:700;letter-spacing:0.2em;text-transform:uppercase;padding:13px 20px;border-radius:100px;text-align:center;border:1.5px solid #0e0e0e;">
                            View My Profile
                          </a>
                        </td>
                      </tr>
                    </table>

                    <!-- ── FOOTER NOTE ── -->
                    <p style="margin:0;font-family:'Montserrat',sans-serif;font-size:11px;color:#aaa;text-align:center;line-height:1.7;">
                      Questions or need help? We&rsquo;re here for you.<br/>
                      <a href="mailto:support@eternolux.com" style="color:#c41230;text-decoration:none;font-weight:600;">support@eternolux.com</a>
                    </p>

                  </td>
                </tr>
              </table>

              <!-- ── DARK FOOTER STRIP ── -->
              <table width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="background:#0e0e0e;padding:20px 40px;text-align:center;">
                    <p style="margin:0;font-family:'Montserrat',sans-serif;font-size:9px;color:rgba(255,255,255,0.25);letter-spacing:0.15em;text-transform:uppercase;line-height:1.8;">
                      EternoLUX &nbsp;&middot;&nbsp; Luxury Without Compromise<br/>
                      <a href="${FRONTEND_URL}" style="color:rgba(255,255,255,0.35);text-decoration:none;">eternolux.com</a>
                      &nbsp;&middot;&nbsp;
                      <a href="mailto:support@eternolux.com" style="color:rgba(255,255,255,0.35);text-decoration:none;">support@eternolux.com</a>
                    </p>
                  </td>
                </tr>
              </table>

            </td>
          </tr>

          <!-- ── LEGAL FOOTER ── -->
          <tr>
            <td align="center" style="padding-top:24px;">
              <p style="margin:0;font-family:'Montserrat',sans-serif;font-size:10px;color:#bbb;line-height:1.7;text-align:center;">
                &copy; ${new Date().getFullYear()} EternoLUX. All rights reserved.<br/>
                You received this email because an account was created with this address.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>

</body>
</html>`;

  const res = await fetch(BREVO_API_URL, {
    method:  "POST",
    headers: { "api-key": BREVO_API_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({
      sender:      { name: SENDER_NAME, email: SENDER_EMAIL },
      to:          [{ email: data.email, name: [data.firstName, data.lastName].filter(Boolean).join(" ") || undefined }],
      subject:     "Welcome to EternoLUX — your account is ready ✦",
      htmlContent: html,
    }),
  });

  if (!res.ok) {
    const err = await res.text();
    console.error(`❌ Brevo sendWelcomeEmail failed [${res.status}]:`, err);
  } else {
    console.log(`📧 Welcome email sent → ${data.email}`);
  }
}
