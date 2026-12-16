import { NextResponse } from 'next/server';
import crypto from 'crypto';
import connectDB from '@/lib/db';
import User from '@/models/User';
import Academy from '@/models/Academy';
import PlayerProfile from '@/models/PlayerProfile';
import PendingRegistration from '@/models/PendingRegistration';
import { generateToken } from '@/lib/auth';
import { getPlayerSlug } from '@/lib/routes';
import { checkRateLimit } from '@/lib/rateLimit';

// POST /api/auth/verify-email
// Verifies the email token and creates the Player User account only after verification succeeds.
export async function POST(req) {
    try {
        const rateLimited = checkRateLimit(req, { key: 'auth-verify-email', limit: 15, windowMs: 15 * 60 * 1000 });
        if (rateLimited) return rateLimited;

        await connectDB();

        const body = await req.json();
        const rawToken = typeof body?.token === 'string' ? body.token.trim() : '';

        if (!rawToken) {
            return NextResponse.json({ message: 'Verification token is required' }, { status: 400 });
        }

        const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
        const pending = await PendingRegistration.findOne({ tokenHash });

        if (!pending) {
            return NextResponse.json(
                { message: 'This verification link is invalid or has already been used.' },
                { status: 400 }
            );
        }

        if (pending.expiresAt < new Date()) {
            await pending.deleteOne();
            return NextResponse.json(
                { message: 'This verification link has expired. Please sign up again to receive a new link.' },
                { status: 400 }
            );
        }

        const existingUser = await User.findOne({ email: pending.email });
        if (existingUser) {
            await pending.deleteOne();
            return NextResponse.json(
                { message: 'This email is already verified. Please sign in.' },
                { status: 400 }
            );
        }

        // Resolve optional academy if player selected one during signup
        let linkedAcademy = null;
        if (pending.academyId) {
            linkedAcademy = await Academy.findById(pending.academyId).select('_id name tenantId');
        }
        const finalAcademyName = linkedAcademy?.name || pending.academyName || '';

        // Create the verified Player account
        const user = await User.create({
            name: pending.name,
            email: pending.email,
            password: pending.passwordHash,
            role: 'player',
            tenantId: null,
            academyName: finalAcademyName,
            associatedAcademies: linkedAcademy
                ? [{ academy: linkedAcademy._id, role: 'player' }]
                : [],
            sports: []
        });

        // Create/link PlayerProfile so the player appears in the directory
        try {
            const existingProfile = await PlayerProfile.findOne({ email: pending.email });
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
            console.warn('PlayerProfile creation skipped during verification:', profileErr.message);
        }

        const redirectUrl = pending.redirectUrl || '';
        await pending.deleteOne();

        return NextResponse.json({
            _id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            tenantId: user.tenantId,
            academySlug: getPlayerSlug(user.name),
            sports: user.sports,
            token: generateToken(user),
            redirectUrl,
            message: 'Email verified! Your player account has been created.'
        }, { status: 201 });
    } catch (error) {
        console.error('Email verification error:', error);
        return NextResponse.json({ message: 'Server error during email verification' }, { status: 500 });
    }
}
