import { NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import connectDB from '@/lib/db';
import User from '@/models/User';
import { protect, requireAdmin } from '@/lib/auth';
import { checkRateLimit } from '@/lib/rateLimit';
import { generateSixDigitOtp, hashOtp, sendOtpEmail } from '@/lib/mailer';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// POST /api/users/send-otp
// Sends a stateless 6-digit Email OTP (zero DB writes) before creating a new Admin user.
export async function POST(req) {
    try {
        const rateLimited = checkRateLimit(req, { key: 'admin-send-otp', limit: 15, windowMs: 15 * 60 * 1000 });
        if (rateLimited) return rateLimited;

        const user = await protect(req);
        requireAdmin(user);

        if (user.role !== 'owner') {
            return NextResponse.json({ message: 'Only platform owners can create admin accounts' }, { status: 403 });
        }

        await connectDB();

        const body = await req.json();
        const normalizedEmail = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
        const cleanName = typeof body?.name === 'string' ? body.name.trim() : '';
        const allowExisting = Boolean(body?.allowExisting);

        if (!normalizedEmail || !EMAIL_REGEX.test(normalizedEmail)) {
            return NextResponse.json({ message: 'Please enter a valid email address' }, { status: 400 });
        }

        if (!allowExisting) {
            const existingUser = await User.findOne({ email: normalizedEmail });
            if (existingUser) {
                return NextResponse.json({ message: 'A user with this email already exists' }, { status: 400 });
            }
        }

        const otp = generateSixDigitOtp();
        const otpHash = hashOtp(otp);

        const otpToken = jwt.sign(
            {
                purpose: 'admin-create',
                email: normalizedEmail,
                otpHash
            },
            process.env.JWT_SECRET,
            { expiresIn: '10m' }
        );

        let delivery = { sent: false, provider: 'none' };
        try {
            delivery = await sendOtpEmail({
                to: normalizedEmail,
                name: cleanName || normalizedEmail.split('@')[0],
                otp,
                purpose: 'admin-create'
            });
        } catch (mailErr) {
            console.error('Failed to send admin OTP email:', mailErr);
            return NextResponse.json(
                {
                    message:
                        process.env.NODE_ENV !== 'production' && mailErr.providerMessage
                            ? `SMTP error: ${mailErr.providerMessage}`
                            : 'Failed to send OTP email. Please check SMTP configuration.'
                },
                { status: 502 }
            );
        }

        return NextResponse.json({
            email: normalizedEmail,
            otpToken,
            emailSent: delivery.sent,
            message: delivery.sent
                ? `6-digit OTP sent to ${normalizedEmail}.`
                : `6-digit OTP generated for ${normalizedEmail}. Configure SMTP in .env to deliver live emails.`,
            devOtp: !delivery.sent && process.env.NODE_ENV !== 'production' ? otp : undefined
        });
    } catch (error) {
        console.error('Error sending admin OTP:', error);
        const status = error.message?.includes('Not authorized as an admin')
            ? 403
            : error.message?.includes('Not authorized')
                ? 401
                : 500;
        return NextResponse.json({ message: status === 500 ? 'Server error' : error.message }, { status });
    }
}
