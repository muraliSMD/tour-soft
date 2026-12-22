import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Tournament from '@/models/Tournament';
import User from '@/models/User';
import PlayerProfile from '@/models/PlayerProfile';
import '@/models/Academy';
import { protect, requireAdmin } from '@/lib/auth';
import { resolveTenantContext, assertTenantAccess, TenantError } from '@/lib/tenant';
import { findTournamentByIdOrSlug } from '@/lib/tournamentSlug';
import { sendPlayerAccountInviteEmail } from '@/lib/mailer';

// POST /api/tournaments/[id]/invite-player
// Sends an account-creation invite email to a player who is not yet in the Player Directory.
export async function POST(req, { params }) {
    try {
        const user = await protect(req);
        requireAdmin(user);
        await connectDB();

        const tenantCtx = await resolveTenantContext(req, user, { required: user.role !== 'owner' });
        const { id: rawTournamentId } = await params;
        const tournament = await findTournamentByIdOrSlug(Tournament, rawTournamentId, {
            populate: { path: 'academy', select: 'name' }
        });
        assertTenantAccess(tournament, tenantCtx);

        if (tournament.registrationScope === 'internal') {
            return NextResponse.json(
                { message: 'This is an internal membership tournament. Only active academy members can be added.' },
                { status: 400 }
            );
        }

        const body = await req.json();
        const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
        const name = typeof body?.name === 'string' ? body.name.trim() : '';

        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return NextResponse.json(
                { message: 'Please enter a valid email address to send an invite.' },
                { status: 400 }
            );
        }

        const emailRegex = new RegExp(`^${email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
        const existingUser = await User.findOne({ email: emailRegex }).select('_id name email phone role').lean();

        if (existingUser) {
            const existingProfile = await PlayerProfile.findOne({
                $or: [{ user: existingUser._id }, { email: emailRegex }]
            }).select('_id name email phone city').lean();

            return NextResponse.json({
                success: true,
                alreadyHasAccount: true,
                message: `${existingUser.name || email} already has a Play Nexa account. You can select them directly from the searchable player dropdown.`,
                player: {
                    _id: String(existingProfile?._id || existingUser._id),
                    userId: String(existingUser._id),
                    name: existingProfile?.name || existingUser.name,
                    email: existingUser.email.toLowerCase(),
                    phone: existingProfile?.phone || existingUser.phone || '',
                    city: existingProfile?.city || ''
                }
            });
        }

        // Resolve live site origin from request headers
        const headerOrigin = req.headers.get('origin');
        const forwardedHost = req.headers.get('x-forwarded-host') || req.headers.get('host');
        const forwardedProto = req.headers.get('x-forwarded-proto') || (forwardedHost?.includes('localhost') ? 'http' : 'https');
        let requestOrigin = '';
        if (headerOrigin && /^https?:\/\//i.test(headerOrigin)) {
            requestOrigin = headerOrigin;
        } else if (forwardedHost) {
            requestOrigin = `${forwardedProto}://${forwardedHost}`;
        } else {
            try {
                requestOrigin = new URL(req.url).origin;
            } catch {
                requestOrigin = '';
            }
        }

        const mailRes = await sendPlayerAccountInviteEmail({
            to: email,
            playerName: name,
            academyName: tournament.academy?.name || 'Play Nexa Academy',
            tournamentTitle: tournament.title,
            tournamentSlug: tournament.slug || String(tournament._id),
            startDate: tournament.startDate,
            appBaseUrl: requestOrigin
        });

        return NextResponse.json({
            success: true,
            alreadyHasAccount: false,
            emailSent: Boolean(mailRes?.sent),
            inviteUrl: mailRes?.inviteUrl || '',
            message: mailRes?.sent
                ? `Invite link sent to ${email}. Once they create their Play Nexa player account, refresh the list to add them to a team.`
                : `Invite link generated for ${email}. Share the link below so they can create their player account first.`
        });
    } catch (error) {
        console.error('Error inviting player:', error);
        const status = error instanceof TenantError
            ? error.status
            : error.message?.includes('Not authorized as an admin')
                ? 403
                : error.message?.includes('Not authorized')
                    ? 401
                    : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
