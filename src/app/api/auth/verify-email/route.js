import { NextResponse } from 'next/server';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import connectDB from '@/lib/db';
import User from '@/models/User';
import Academy from '@/models/Academy';
import PlayerProfile from '@/models/PlayerProfile';
import { generateToken } from '@/lib/auth';
import { getPlayerSlug } from '@/lib/routes';
import { checkRateLimit } from '@/lib/rateLimit';
import { hashOtp } from '@/lib/mailer';

function safeHashEqual(a, b) {
    const bufA = Buffer.from(String(a || ''), 'utf8');
    const bufB = Buffer.from(String(b || ''), 'utf8');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
}

// POST /api/auth/verify-email
// Verifies the stateless signed otpToken + 6-digit OTP, and ONLY THEN stores the Player in MongoDB.
export async function POST(req) {
    try {
        const rateLimited = checkRateLimit(req, { key: 'auth-verify-otp', limit: 15, windowMs: 15 * 60 * 1000 });
        if (rateLimited) return rateLimited;

        await connectDB();

        const body = await req.json();
        const otpToken = typeof body?.otpToken === 'string' ? body.otpToken.trim() : '';
        const cleanOtp = typeof body?.otp === 'string' ? body.otp.trim() : '';

        if (!otpToken) {
            return NextResponse.json({ message: 'Verification session expired. Please request a new OTP.' }, { status: 400 });
        }

        if (!/^\d{6}$/.test(cleanOtp)) {
            return NextResponse.json({ message: 'Please enter a valid 6-digit OTP code' }, { status: 400 });
        }

        let decoded;
        try {
            decoded = jwt.verify(otpToken, process.env.JWT_SECRET);
        } catch {
            return NextResponse.json(
                { message: 'This OTP has expired. Please click Resend OTP to get a new code.' },
                { status: 400 }
            );
        }

        if (decoded?.purpose !== 'player-signup' || !decoded.email || !decoded.otpHash || !decoded.passwordHash) {
            return NextResponse.json({ message: 'Invalid verification session. Please sign up again.' }, { status: 400 });
        }

        if (!safeHashEqual(hashOtp(cleanOtp), decoded.otpHash)) {
            return NextResponse.json({ message: 'Invalid 6-digit OTP code. Please try again.' }, { status: 400 });
        }

        const existingUser = await User.findOne({ email: decoded.email });
        if (existingUser) {
            return NextResponse.json(
                { message: 'This email is already registered. Please sign in.' },
                { status: 400 }
            );
        }

        // Resolve optional academy if selected during signup
        let linkedAcademy = null;
        if (decoded.academyId) {
            linkedAcademy = await Academy.findById(decoded.academyId).select('_id name tenantId');
        }
        const finalAcademyName = linkedAcademy?.name || decoded.academyName || '';

        // FIRST & ONLY DB WRITE: Create the verified Player account
        const user = await User.create({
            name: decoded.name,
            email: decoded.email,
            password: decoded.passwordHash,
            role: 'player',
            tenantId: null,
            academyName: finalAcademyName,
            associatedAcademies: linkedAcademy
                ? [{ academy: linkedAcademy._id, role: 'player' }]
                : [],
            sports: []
        });

        // Create/link PlayerProfile
        try {
            const existingProfile = await PlayerProfile.findOne({ email: decoded.email });
            if (existingProfile) {
                if (!existingProfile.user) existingProfile.user = user._id;
                if (linkedAcademy && !existingProfile.academy) {
                    existingProfile.academy = linkedAcademy._id;
                    existingProfile.tenantId = linkedAcademy.tenantId || null;
                }
                if (finalAcademyName && !existingProfile.academyName) {
                    existingProfile.academyName = finalAcademyName;
                }
                await existingProfile.save();
            } else {
                await PlayerProfile.create({
                    user: user._id,
                    academy: linkedAcademy?._id || null,
                    academyName: finalAcademyName,
                    tenantId: linkedAcademy?.tenantId || null,
                    name: user.name,
                    email: user.email,
                    sports: ['Badminton']
                });
            }
        } catch (profileErr) {
            console.warn('PlayerProfile creation skipped during OTP verification:', profileErr.message);
        }

        return NextResponse.json({
            _id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            tenantId: user.tenantId,
            academySlug: getPlayerSlug(user.name),
            sports: user.sports,
            token: generateToken(user),
            redirectUrl: decoded.redirectUrl || '',
            message: 'Email verified! Your player account has been created.'
        }, { status: 201 });
    } catch (error) {
        console.error('OTP verification error:', error);
        return NextResponse.json({ message: 'Server error during OTP verification' }, { status: 500 });
    }
}
