import { NextResponse } from 'next/server';
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import connectDB from '@/lib/db';
import User from '@/models/User';
import Academy from '@/models/Academy';
import PendingRegistration from '@/models/PendingRegistration';
import mongoose from 'mongoose';
import { generateToken, protect } from '@/lib/auth';
import { resolveTenantContext } from '@/lib/tenant';
import { getPlayerSlug } from '@/lib/routes';
import { checkRateLimit } from '@/lib/rateLimit';
import { sendVerificationEmail } from '@/lib/mailer';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function getAppOrigin(req) {
    if (process.env.NEXT_PUBLIC_APP_URL) {
        return process.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, '');
    }
    const proto = req.headers.get('x-forwarded-proto') || 'http';
    const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || 'localhost:3000';
    return `${proto}://${host}`;
}

export async function POST(req) {
    try {
        const rateLimited = checkRateLimit(req, { key: 'auth-register', limit: 10, windowMs: 15 * 60 * 1000 });
        if (rateLimited) return rateLimited;

        await connectDB();

        const body = await req.json();
        const { name, email, password, role, sports, tenantId: bodyTenantId, redirectUrl, academyId, academyName } = body || {};

        const cleanName = typeof name === 'string' ? name.trim() : '';
        const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';

        if (!cleanName || !normalizedEmail || !password) {
            return NextResponse.json({ message: 'Please include all required fields' }, { status: 400 });
        }

        if (!EMAIL_REGEX.test(normalizedEmail)) {
            return NextResponse.json({ message: 'Please enter a valid email address' }, { status: 400 });
        }

        if (typeof password !== 'string' || password.trim().length < 6) {
            return NextResponse.json({ message: 'Password must be at least 6 characters' }, { status: 400 });
        }

        // Check if verified user already exists
        const userExists = await User.findOne({ email: normalizedEmail });
        if (userExists) {
            return NextResponse.json({ message: 'An account with this email already exists' }, { status: 400 });
        }

        const requestedRole = role || 'player';
        let assignedTenantId = null;

        // Admin-created elevated roles still require verified JWT and create directly
        if (requestedRole !== 'player') {
            let creator;
            try {
                creator = await protect(req);
            } catch {
                return NextResponse.json(
                    { message: 'Authentication required to create non-player accounts' },
                    { status: 403 }
                );
            }

            if (creator.role === 'owner') {
                assignedTenantId = bodyTenantId || null;
            } else if (creator.role === 'admin' && ['referee', 'player'].includes(requestedRole)) {
                const tenantCtx = await resolveTenantContext(req, creator, { required: true });
                assignedTenantId = tenantCtx.tenantId;
            } else {
                return NextResponse.json(
                    { message: 'You do not have permission to create this role' },
                    { status: 403 }
                );
            }

            const salt = await bcrypt.genSalt(10);
            const hashedPassword = await bcrypt.hash(password, salt);

            const user = await User.create({
                name: cleanName,
                email: normalizedEmail,
                password: hashedPassword,
                role: requestedRole,
                tenantId: assignedTenantId,
                sports: sports || []
            });

            return NextResponse.json({
                _id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
                tenantId: user.tenantId,
                academySlug: null,
                sports: user.sports,
                token: generateToken(user)
            }, { status: 201 });
        }

        // ============================================================
        // PUBLIC PLAYER SIGNUP — REQUIRE EMAIL VERIFICATION BEFORE ACCOUNT CREATION
        // ============================================================
        const salt = await bcrypt.genSalt(10);
        const passwordHash = await bcrypt.hash(password, salt);

        const rawToken = crypto.randomBytes(32).toString('hex');
        const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
        const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

        const safeRedirect =
            typeof redirectUrl === 'string' && redirectUrl.startsWith('/') && !redirectUrl.startsWith('//')
                ? redirectUrl
                : '';

        // Optional academy association for player signup
        let resolvedAcademyId = null;
        let resolvedAcademyName = typeof academyName === 'string' ? academyName.trim() : '';
        if (academyId && mongoose.Types.ObjectId.isValid(academyId)) {
            const foundAcademy = await Academy.findById(academyId).select('_id name');
            if (foundAcademy) {
                resolvedAcademyId = foundAcademy._id;
                resolvedAcademyName = foundAcademy.name;
            }
        }

        await PendingRegistration.findOneAndUpdate(
            { email: normalizedEmail },
            {
                name: cleanName,
                email: normalizedEmail,
                passwordHash,
                tokenHash,
                redirectUrl: safeRedirect,
                academyId: resolvedAcademyId,
                academyName: resolvedAcademyName,
                expiresAt
            },
            { upsert: true, new: true, setDefaultsOnInsert: true }
        );

        const verifyUrl = `${getAppOrigin(req)}/verify-email?token=${rawToken}`;

        let delivery = { sent: false, provider: 'none' };
        try {
            delivery = await sendVerificationEmail({
                to: normalizedEmail,
                name: cleanName,
                verifyUrl
            });
        } catch (mailErr) {
            console.error('Failed to send verification email:', mailErr);
            return NextResponse.json(
                {
                    message:
                        process.env.NODE_ENV !== 'production' && mailErr.providerMessage
                            ? `SMTP error: ${mailErr.providerMessage}`
                            : 'Could not send verification email. Please check SMTP configuration and try again.'
                },
                { status: 502 }
            );
        }

        return NextResponse.json({
            requiresVerification: true,
            email: normalizedEmail,
            emailSent: delivery.sent,
            message: delivery.sent
                ? `Verification link sent to ${normalizedEmail}. Click the link in your email to create your account.`
                : `Verification link generated for ${normalizedEmail}. Configure SMTP_HOST, SMTP_USER, and SMTP_PASS in .env to deliver live emails.`,
            devVerificationUrl: !delivery.sent && process.env.NODE_ENV !== 'production' ? verifyUrl : undefined
        }, { status: 200 });

    } catch (error) {
        console.error('Registration Error:', error);
        return NextResponse.json({ message: 'Server error' }, { status: 500 });
    }
}
