import nodemailer from 'nodemailer';

// ── Transporter ───────────────────────────────────────────────────────────────

function createTransporter() {
  return nodemailer.createTransport({
    host:   process.env.SMTP_HOST   || 'smtp.gmail.com',
    port:   Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

// ── Shared layout wrapper ─────────────────────────────────────────────────────

function layout(content: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Gaejraaj Properties</title>
</head>
<body style="margin:0;padding:0;background:#f4f6fb;font-family:Arial,Helvetica,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f6fb;padding:32px 16px;">
    <tr>
      <td align="center">
        <table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;">

          <!-- Header -->
          <tr>
            <td style="background:linear-gradient(135deg,#0f2044 0%,#1B3F72 100%);border-radius:12px 12px 0 0;padding:24px 32px;">
              <table cellpadding="0" cellspacing="0">
                <tr>
                  <td style="background:#C8922A;border-radius:8px;width:36px;height:36px;text-align:center;vertical-align:middle;">
                    <span style="color:#fff;font-size:18px;font-weight:bold;line-height:36px;">G</span>
                  </td>
                  <td style="padding-left:12px;">
                    <p style="margin:0;color:#fff;font-weight:bold;font-size:15px;letter-spacing:0.5px;">Gaejraaj Properties</p>
                    <p style="margin:2px 0 0;color:#ADC8EE;font-size:10px;letter-spacing:2px;text-transform:uppercase;">Admin Notification</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>

          <!-- Body -->
          <tr>
            <td style="background:#ffffff;padding:32px;border-radius:0 0 12px 12px;border:1px solid #e8edf5;border-top:none;">
              ${content}
              <hr style="border:none;border-top:1px solid #f1f5f9;margin:28px 0;" />
              <p style="margin:0;color:#94a3b8;font-size:12px;line-height:1.6;">
                This is an automated message from Gaejraaj Properties Admin.<br />
                Serving Uttarakhand &amp; Western Uttar Pradesh.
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

// ── Email templates ───────────────────────────────────────────────────────────

function approvedTemplate(ownerName: string, propertyTitle: string, propertyUrl: string): string {
  return layout(`
    <!-- Status pill -->
    <div style="display:inline-flex;align-items:center;gap:6px;background:#f0fdf4;border:1px solid #bbf7d0;border-radius:20px;padding:4px 12px;margin-bottom:20px;">
      <span style="width:8px;height:8px;background:#22c55e;border-radius:50%;display:inline-block;"></span>
      <span style="color:#16a34a;font-size:12px;font-weight:600;">Approved</span>
    </div>

    <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#0f172a;">
      Your listing is live! 🎉
    </h1>
    <p style="margin:0 0 24px;color:#64748b;font-size:14px;line-height:1.6;">
      Hi <strong>${ownerName}</strong>, great news — your property has been reviewed and approved by our team.
    </p>

    <!-- Property card -->
    <div style="background:#EEF3FB;border-radius:10px;padding:16px 20px;margin-bottom:24px;">
      <p style="margin:0 0 4px;font-size:11px;color:#4a6fa5;font-weight:600;text-transform:uppercase;letter-spacing:1px;">Property</p>
      <p style="margin:0;font-size:15px;font-weight:700;color:#1B3F72;">${propertyTitle}</p>
    </div>

    <p style="margin:0 0 20px;color:#64748b;font-size:14px;line-height:1.6;">
      It is now visible to buyers and renters on our platform. You can view your live listing using the button below.
    </p>

    <a href="${propertyUrl}"
       style="display:inline-block;background:#C8922A;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 28px;border-radius:8px;">
      View Live Listing →
    </a>
  `);
}

function rejectedTemplate(ownerName: string, propertyTitle: string, reason: string, dashboardUrl: string): string {
  return layout(`
    <!-- Status pill -->
    <div style="display:inline-flex;align-items:center;gap:6px;background:#fef2f2;border:1px solid #fecaca;border-radius:20px;padding:4px 12px;margin-bottom:20px;">
      <span style="width:8px;height:8px;background:#ef4444;border-radius:50%;display:inline-block;"></span>
      <span style="color:#dc2626;font-size:12px;font-weight:600;">Action Required</span>
    </div>

    <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#0f172a;">
      Listing needs attention
    </h1>
    <p style="margin:0 0 24px;color:#64748b;font-size:14px;line-height:1.6;">
      Hi <strong>${ownerName}</strong>, your property listing was reviewed but could not be approved at this time.
    </p>

    <!-- Property card -->
    <div style="background:#EEF3FB;border-radius:10px;padding:16px 20px;margin-bottom:20px;">
      <p style="margin:0 0 4px;font-size:11px;color:#4a6fa5;font-weight:600;text-transform:uppercase;letter-spacing:1px;">Property</p>
      <p style="margin:0;font-size:15px;font-weight:700;color:#1B3F72;">${propertyTitle}</p>
    </div>

    ${reason ? `
    <!-- Reason -->
    <div style="background:#fff7ed;border-left:3px solid #C8922A;border-radius:0 8px 8px 0;padding:14px 16px;margin-bottom:20px;">
      <p style="margin:0 0 4px;font-size:11px;font-weight:600;color:#C8922A;text-transform:uppercase;letter-spacing:1px;">Reason</p>
      <p style="margin:0;color:#64748b;font-size:14px;line-height:1.6;">${reason}</p>
    </div>
    ` : ''}

    <p style="margin:0 0 20px;color:#64748b;font-size:14px;line-height:1.6;">
      Please update your listing to address the above feedback, then resubmit for review from your dashboard.
    </p>

    <a href="${dashboardUrl}"
       style="display:inline-block;background:#1B3F72;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 28px;border-radius:8px;">
      Go to Dashboard →
    </a>
  `);
}

function inquiryTemplate(
  ownerName: string,
  propertyTitle: string,
  propertyUrl: string,
  senderName: string,
  senderEmail: string,
  senderPhone: string,
  message: string,
  waUrl: string
): string {
  return layout(`
    <!-- Status pill -->
    <div style="display:inline-flex;align-items:center;gap:6px;background:#eff6ff;border:1px solid #bfdbfe;border-radius:20px;padding:4px 12px;margin-bottom:20px;">
      <span style="width:8px;height:8px;background:#3b82f6;border-radius:50%;display:inline-block;"></span>
      <span style="color:#1d4ed8;font-size:12px;font-weight:600;">New Enquiry</span>
    </div>

    <h1 style="margin:0 0 8px;font-size:22px;font-weight:700;color:#0f172a;">
      Someone is interested in your property
    </h1>
    <p style="margin:0 0 24px;color:#64748b;font-size:14px;line-height:1.6;">
      Hi <strong>${ownerName}</strong>, you have received a new enquiry for your listing below.
    </p>

    <!-- Property -->
    <div style="background:#EEF3FB;border-radius:10px;padding:14px 20px;margin-bottom:20px;">
      <p style="margin:0 0 2px;font-size:11px;color:#4a6fa5;font-weight:600;text-transform:uppercase;letter-spacing:1px;">Property</p>
      <p style="margin:0;font-size:15px;font-weight:700;color:#1B3F72;">${propertyTitle}</p>
    </div>

    <!-- Enquirer details -->
    <div style="border:1px solid #e8edf5;border-radius:10px;overflow:hidden;margin-bottom:20px;">
      <div style="background:#f8fafc;padding:10px 20px;border-bottom:1px solid #e8edf5;">
        <p style="margin:0;font-size:11px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:1px;">Enquirer Details</p>
      </div>
      <div style="padding:16px 20px;">
        <table cellpadding="0" cellspacing="0" width="100%">
          <tr>
            <td style="padding:4px 0;font-size:13px;color:#94a3b8;width:80px;">Name</td>
            <td style="padding:4px 0;font-size:13px;font-weight:600;color:#1e293b;">${senderName}</td>
          </tr>
          <tr>
            <td style="padding:4px 0;font-size:13px;color:#94a3b8;">Phone</td>
            <td style="padding:4px 0;font-size:13px;font-weight:600;color:#1e293b;">${senderPhone}</td>
          </tr>
          <tr>
            <td style="padding:4px 0;font-size:13px;color:#94a3b8;">Email</td>
            <td style="padding:4px 0;font-size:13px;font-weight:600;color:#1e293b;">${senderEmail}</td>
          </tr>
        </table>
      </div>
    </div>

    <!-- Message -->
    <div style="background:#fff7ed;border-left:3px solid #C8922A;border-radius:0 8px 8px 0;padding:14px 16px;margin-bottom:24px;">
      <p style="margin:0 0 6px;font-size:11px;font-weight:600;color:#C8922A;text-transform:uppercase;letter-spacing:1px;">Their Message</p>
      <p style="margin:0;color:#475569;font-size:14px;line-height:1.7;">${message}</p>
    </div>

    <!-- CTA buttons -->
    <table cellpadding="0" cellspacing="0">
      <tr>
        <td style="padding-right:10px;">
          <a href="${waUrl}"
             style="display:inline-block;background:#25D366;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 22px;border-radius:8px;">
            💬 Reply on WhatsApp
          </a>
        </td>
        <td>
          <a href="${propertyUrl}"
             style="display:inline-block;background:#1B3F72;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 22px;border-radius:8px;">
            View Listing →
          </a>
        </td>
      </tr>
    </table>
  `);
}

// ── Public send functions ─────────────────────────────────────────────────────

export async function sendApprovalEmail(
  ownerEmail: string,
  ownerName: string,
  propertyTitle: string,
  propertySlug: string
): Promise<void> {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) return; // silently skip if not configured

  const propertyUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/properties/${propertySlug}`;
  const transporter = createTransporter();

  await transporter.sendMail({
    from: `"Gaejraaj Properties" <${process.env.SMTP_FROM || process.env.SMTP_USER}>`,
    to:   ownerEmail,
    subject: `✅ Your listing "${propertyTitle}" is now live`,
    html:    approvedTemplate(ownerName, propertyTitle, propertyUrl),
  });
}

export async function sendRejectionEmail(
  ownerEmail: string,
  ownerName: string,
  propertyTitle: string,
  reason: string
): Promise<void> {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) return;

  const dashboardUrl = `${process.env.FRONTEND_URL || 'http://localhost:3000'}/dashboard`;
  const transporter  = createTransporter();

  await transporter.sendMail({
    from: `"Gaejraaj Properties" <${process.env.SMTP_FROM || process.env.SMTP_USER}>`,
    to:   ownerEmail,
    subject: `⚠️ Action required: "${propertyTitle}" needs updates`,
    html:    rejectedTemplate(ownerName, propertyTitle, reason, dashboardUrl),
  });
}

export async function sendInquiryNotificationEmail(
  ownerEmail: string,
  ownerName: string,
  propertyTitle: string,
  propertySlug: string,
  senderName: string,
  senderEmail: string,
  senderPhone: string,
  message: string
): Promise<void> {
  if (!process.env.SMTP_USER || !process.env.SMTP_PASS) return; // silently skip if not configured

  const FRONTEND = process.env.FRONTEND_URL || 'http://localhost:3000';
  const propertyUrl = `${FRONTEND}/properties/${propertySlug}`;
  const waText  = encodeURIComponent(
    `Hi, I received your enquiry for "${propertyTitle}" from ${senderName}. How can I help you?`
  );
  const waUrl = `https://wa.me/${senderPhone.replace(/\D/g, '')}?text=${waText}`;

  const transporter = createTransporter();

  await transporter.sendMail({
    from:    `"Gaejraaj Properties" <${process.env.SMTP_FROM || process.env.SMTP_USER}>`,
    to:      ownerEmail,
    replyTo: senderEmail,
    subject: `🏠 New enquiry for "${propertyTitle}" from ${senderName}`,
    html:    inquiryTemplate(ownerName, propertyTitle, propertyUrl, senderName, senderEmail, senderPhone, message, waUrl),
  });
}
