import nodemailer from 'nodemailer';
import crypto from 'crypto';

function cleanEnv(val) {
    return String(val || '').replace(/^["']|["']$/g, '').trim();
}

function extractEmail(address) {
    const match = String(address || '').match(/<([^>]+)>/);
    return (match ? match[1] : String(address || '')).trim().toLowerCase();
}

export function generateSixDigitOtp() {
    return String(crypto.randomInt(100000, 1000000));
}

export function hashOtp(otp) {
    return crypto.createHash('sha256').update(String(otp).trim()).digest('hex');
}

function buildOtpEmailHtml({ name, otp, title, subtitle }) {
    const safeName = String(name || 'User').replace(/[<>]/g, '');
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
</head>
<body style="margin:0; padding:24px 16px; background-color:#f4f5f7; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color:#1f2937;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px; margin:0 auto; background-color:#ffffff; border:1px solid #e5e7eb; border-radius:12px;">
    <tr>
      <td style="padding:32px;">
        <p style="margin:0 0 12px; font-size:18px; font-weight:700; color:#111827;">Play Nexa</p>
        <h1 style="margin:0 0 16px; font-size:20px; font-weight:700; color:#111827;">${title}</h1>
        <p style="margin:0 0 12px; font-size:14px; line-height:1.6; color:#374151;">
          Hi ${safeName},
        </p>
        <p style="margin:0 0 24px; font-size:14px; line-height:1.6; color:#374151;">
          ${subtitle}
        </p>
        <div style="margin:0 0 24px; padding:18px; background-color:#f9fafb; border:1px solid #e5e7eb; border-radius:10px; text-align:center;">
          <span style="font-family:monospace; font-size:32px; font-weight:800; letter-spacing:8px; color:#111827;">${otp}</span>
        </div>
        <p style="margin:0; font-size:12px; line-height:1.5; color:#6b7280;">
          This 6-digit verification code expires in <strong>10 minutes</strong>. Do not share this code with anyone.
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

async function sendEmail({ to, subject, html, text }) {
    const host = cleanEnv(process.env.SMTP_HOST);
    const user = cleanEnv(process.env.SMTP_USER);
    const pass = cleanEnv(process.env.SMTP_PASS);

    if (!host || !user || !pass) {
        return { sent: false, provider: 'none' };
    }

    const port = Number(cleanEnv(process.env.SMTP_PORT) || 587);
    const secure = cleanEnv(process.env.SMTP_SECURE) === 'true' || port === 465;

    const configuredFrom = cleanEnv(process.env.SMTP_FROM);
    const configuredFromEmail = extractEmail(configuredFrom);
    const userEmail = extractEmail(user);
    const isGmailSmtp = host.toLowerCase().includes('gmail.com');

    let from = configuredFrom || `Play Nexa <${user}>`;
    let replyTo;
    if (isGmailSmtp && configuredFromEmail && configuredFromEmail !== userEmail) {
        const displayName = configuredFrom.includes('<')
            ? configuredFrom.split('<')[0].trim() || 'Play Nexa'
            : 'Play Nexa';
        from = `${displayName} <${user}>`;
        replyTo = configuredFromEmail;
    }

    const transporter = nodemailer.createTransport({
        host,
        port,
        secure,
        auth: { user, pass }
    });

    try {
        await transporter.sendMail({
            from,
            ...(replyTo ? { replyTo } : {}),
            to,
            subject,
            html,
            text,
            headers: {
                'X-Entity-Ref-ID': crypto.randomUUID()
            }
        });
        return { sent: true, provider: 'smtp' };
    } catch (err) {
        const wrapped = new Error(`SMTP error: ${err.message}`);
        wrapped.providerMessage = err.response || err.message;
        throw wrapped;
    }
}

export async function sendOtpEmail({ to, name, otp, purpose = 'player-signup' }) {
    const isAdmin = purpose === 'admin-create';
    const subject = isAdmin
        ? `Play Nexa Admin Verification Code: ${otp}`
        : `Play Nexa Verification Code: ${otp}`;
    const title = isAdmin ? 'Verify Admin Account Email' : 'Verify Your Email Address';
    const subtitle = isAdmin
        ? 'Use the 6-digit verification code below to confirm this email address and complete creating your Play Nexa Academy Admin account.'
        : 'Use the 6-digit verification code below to verify your email address and complete creating your Play Nexa player account.';

    const html = buildOtpEmailHtml({ name, otp, title, subtitle });
    const text = `Hi ${name || 'User'},\n\n${subtitle}\n\nYour 6-digit OTP code: ${otp}\n\nThis code expires in 10 minutes.`;

    const result = await sendEmail({ to, subject, html, text });
    if (!result.sent) {
        console.log(`\n[Play Nexa Email OTP (${purpose})] To: ${to} | OTP: ${otp}\n`);
    }
    return result;
}

export async function sendPasswordResetEmail({ to, name, resetToken }) {
    const safeName = String(name || 'User').replace(/[<>]/g, '');
    const subject = 'Your Play Nexa password reset code';
    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Play Nexa Password Reset</title>
</head>
<body style="margin:0; padding:24px 16px; background-color:#f4f5f7; font-family:-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color:#1f2937;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px; margin:0 auto; background-color:#ffffff; border:1px solid #e5e7eb; border-radius:12px;">
    <tr>
      <td style="padding:32px;">
        <p style="margin:0 0 12px; font-size:18px; font-weight:700; color:#111827;">Play Nexa</p>
        <h1 style="margin:0 0 16px; font-size:20px; font-weight:700; color:#111827;">Password Reset Request</h1>
        <p style="margin:0 0 16px; font-size:14px; line-height:1.6; color:#374151;">
          Hi ${safeName},<br/><br/>
          Use the reset token below on the Play Nexa Forgot Password page to set a new password. This token expires in <strong>15 minutes</strong>.
        </p>
        <div style="margin:20px 0; padding:14px; background-color:#f9fafb; border:1px solid #e5e7eb; border-radius:8px; font-family:monospace; font-size:12px; color:#111827; word-break:break-all;">
          ${resetToken}
        </div>
        <p style="margin:0; font-size:12px; color:#6b7280;">
          If you did not request a password reset, you can safely ignore this email.
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;
    const text = `Hi ${name || 'User'},\n\nYour Play Nexa password reset token (valid for 15 minutes):\n${resetToken}\n\nIf you did not request this, you can safely ignore this email.`;

    const result = await sendEmail({ to, subject, html, text });
    if (!result.sent) {
        console.log(`\n[Play Nexa Password Reset] To: ${to}\nReset Token: ${resetToken}\n`);
    }
    return result;
}
