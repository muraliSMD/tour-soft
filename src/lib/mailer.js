// Email delivery helper supporting Resend API, Brevo API, and SMTP (via optional nodemailer).
// Falls back gracefully in development when no email provider is configured in .env.

function buildVerificationEmailHtml({ name, verifyUrl }) {
    const safeName = String(name || 'Player').replace(/[<>]/g, '');
    return `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background:#0f1117; color:#ffffff; padding:32px 16px;">
            <div style="max-width:520px; margin:0 auto; background:#181b23; border:1px solid #2b3040; border-radius:16px; padding:32px;">
                <h1 style="margin:0 0 8px; font-size:22px; color:#f0e300;">TorSoft</h1>
                <h2 style="margin:0 0 16px; font-size:20px; color:#ffffff;">Verify your email address</h2>
                <p style="margin:0 0 16px; font-size:14px; line-height:1.6; color:#b8c0d4;">
                    Hi ${safeName},<br/><br/>
                    Thanks for registering as a player on TorSoft! Click the button below to verify your email address and complete creating your account.
                </p>
                <div style="margin:24px 0; text-align:center;">
                    <a href="${verifyUrl}" style="display:inline-block; background:#f0e300; color:#171717; font-weight:700; font-size:14px; text-decoration:none; padding:12px 28px; border-radius:10px;">
                        Verify Email &amp; Create Account
                    </a>
                </div>
                <p style="margin:0 0 12px; font-size:12px; color:#8b94a8; line-height:1.5;">
                    This verification link expires in <strong>1 hour</strong>. Your account will only be created after you click the link above.
                </p>
                <p style="margin:0; font-size:11px; color:#6d768a; word-break:break-all;">
                    If the button doesn&apos;t work, copy and paste this link into your browser:<br/>
                    ${verifyUrl}
                </p>
            </div>
        </div>
    `;
}

async function sendEmail({ to, name, subject, html, text }) {
    const from = process.env.EMAIL_FROM || process.env.SMTP_FROM || 'TorSoft <onboarding@resend.dev>';

    // 1. Resend HTTP API (zero-dependency)
    if (process.env.RESEND_API_KEY) {
        const res = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ from, to: [to], subject, html, text })
        });
        if (!res.ok) {
            const errText = await res.text();
            throw new Error(`Resend email failed (${res.status}): ${errText}`);
        }
        return { sent: true, provider: 'resend' };
    }

    // 2. Brevo HTTP API (zero-dependency)
    if (process.env.BREVO_API_KEY) {
        const senderEmail = process.env.EMAIL_FROM || process.env.SMTP_FROM || 'no-reply@torsoft.com';
        const res = await fetch('https://api.brevo.com/v3/smtp/email', {
            method: 'POST',
            headers: {
                'api-key': process.env.BREVO_API_KEY,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                sender: { name: 'TorSoft', email: senderEmail },
                to: [{ email: to, name: name || 'Player' }],
                subject,
                htmlContent: html,
                textContent: text
            })
        });
        if (!res.ok) {
            const errText = await res.text();
            throw new Error(`Brevo email failed (${res.status}): ${errText}`);
        }
        return { sent: true, provider: 'brevo' };
    }

    // 3. SMTP via optional nodemailer (if SMTP_HOST, SMTP_USER, SMTP_PASS are configured)
    if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
        const nodemailerModule = await import('nodemailer').catch(() => null);
        if (!nodemailerModule) {
            throw new Error('SMTP is configured, but the "nodemailer" package is not installed. Run "npm install nodemailer".');
        }
        const nodemailer = nodemailerModule.default || nodemailerModule;
        const transporter = nodemailer.createTransport({
            host: process.env.SMTP_HOST,
            port: Number(process.env.SMTP_PORT || 587),
            secure: process.env.SMTP_SECURE === 'true' || Number(process.env.SMTP_PORT) === 465,
            auth: {
                user: process.env.SMTP_USER,
                pass: process.env.SMTP_PASS
            }
        });
        await transporter.sendMail({ from, to, subject, html, text });
        return { sent: true, provider: 'smtp' };
    }

    return { sent: false, provider: 'none' };
}

export async function sendVerificationEmail({ to, name, verifyUrl }) {
    const subject = 'Verify your email to complete your TorSoft registration';
    const html = buildVerificationEmailHtml({ name, verifyUrl });
    const text = `Hi ${name || 'Player'},\n\nPlease verify your email to complete your TorSoft player registration:\n${verifyUrl}\n\nThis link expires in 1 hour.`;

    const result = await sendEmail({ to, name, subject, html, text });
    if (!result.sent) {
        console.log(`\n[TorSoft Email Verification] To: ${to}\nVerify URL: ${verifyUrl}\n`);
    }
    return result;
}

export async function sendPasswordResetEmail({ to, name, resetToken }) {
    const safeName = String(name || 'User').replace(/[<>]/g, '');
    const subject = 'Your TorSoft password reset code';
    const html = `
        <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background:#0f1117; color:#ffffff; padding:32px 16px;">
            <div style="max-width:520px; margin:0 auto; background:#181b23; border:1px solid #2b3040; border-radius:16px; padding:32px;">
                <h1 style="margin:0 0 8px; font-size:22px; color:#f0e300;">TorSoft</h1>
                <h2 style="margin:0 0 16px; font-size:20px; color:#ffffff;">Password Reset Request</h2>
                <p style="margin:0 0 16px; font-size:14px; line-height:1.6; color:#b8c0d4;">
                    Hi ${safeName},<br/><br/>
                    Use the reset token below on the TorSoft Forgot Password page to set a new password. This token expires in <strong>15 minutes</strong>.
                </p>
                <div style="margin:20px 0; padding:14px; background:#0f1117; border:1px solid #2b3040; border-radius:10px; font-family:monospace; font-size:12px; color:#f0e300; word-break:break-all;">
                    ${resetToken}
                </div>
                <p style="margin:0; font-size:12px; color:#8b94a8;">
                    If you didn&apos;t request a password reset, you can safely ignore this email.
                </p>
            </div>
        </div>
    `;
    const text = `Hi ${name || 'User'},\n\nYour TorSoft password reset token (valid for 15 minutes):\n${resetToken}\n`;

    const result = await sendEmail({ to, name, subject, html, text });
    if (!result.sent) {
        console.log(`\n[TorSoft Password Reset] To: ${to}\nReset Token: ${resetToken}\n`);
    }
    return result;
}
