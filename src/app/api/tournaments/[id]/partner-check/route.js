import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import User from '@/models/User';
import PlayerProfile from '@/models/PlayerProfile';
import Registration from '@/models/Registration';
import Tournament from '@/models/Tournament';
import { protect } from '@/lib/auth';
import { findTournamentByIdOrSlug } from '@/lib/tournamentSlug';
import { computeGlobalPlayerRankings } from '@/lib/playerRanking';
import { findSameDateConflicts } from '@/lib/tournamentSchedule';

// GET /api/tournaments/[id]/partner-check?email=...
// Checks whether a partner email is valid, already registered in this tournament,
// already has a Play Nexa account, or will receive a fresh signup invite.
export async function GET(req, { params }) {
    try {
        const user = await protect(req);
        await connectDB();

        const { searchParams } = new URL(req.url);
        const rawEmail = (searchParams.get('email') || '').trim().toLowerCase();

        if (!rawEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
            return NextResponse.json({ message: 'Valid partner email is required' }, { status: 400 });
        }

        const { id: rawTournamentId } = await params;
        const tournament = await findTournamentByIdOrSlug(Tournament, rawTournamentId, { select: '_id tenantId title slug startDate endDate startTime endTime' });
        if (!tournament) {
            return NextResponse.json({ message: 'Tournament not found' }, { status: 404 });
        }

        const isSelf = Boolean(user.email && user.email.trim().toLowerCase() === rawEmail);
        const emailRegex = new RegExp(`^${rawEmail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');

        const [existingUser, existingProfile, alreadyInTournament, sameDateConflicts] = await Promise.all([
            User.findOne({ email: emailRegex }).select('_id name phone role').lean(),
            PlayerProfile.findOne({ email: emailRegex }).select('name phone rankingPoints rank').lean(),
            Registration.exists({
                tenantId: tournament.tenantId,
                tournament: tournament._id,
                status: { $ne: 'rejected' },
                teamMembers: {
                    $elemMatch: {
                        email: emailRegex,
                        inviteStatus: { $nin: ['pending', 'declined'] }
                    }
                }
            }),
            findSameDateConflicts(tournament)
        ]);

        const scheduleConflict = !alreadyInTournament
            ? (sameDateConflicts.conflictByEmail.get(rawEmail) ||
               (existingUser ? sameDateConflicts.conflictByUserId.get(String(existingUser._id)) : null) ||
               null)
            : null;

        let liveRanking = null;
        if (existingProfile?._id) {
            const rankings = await computeGlobalPlayerRankings();
            liveRanking = rankings.statsByProfileId.get(String(existingProfile._id)) || null;
        }

        return NextResponse.json({
            email: rawEmail,
            isSelf,
            alreadyRegistered: Boolean(alreadyInTournament),
            scheduleConflict,
            hasAccount: Boolean(existingUser),
            hasProfile: Boolean(existingProfile),
            partner: (existingUser || existingProfile)
                ? {
                    name: existingProfile?.name || existingUser?.name || '',
                    phone: existingProfile?.phone || existingUser?.phone || '',
                    rankingPoints: liveRanking?.rankingPoints || 0,
                    rank: liveRanking?.rank || null
                }
                : null
        });
    } catch (error) {
        console.error('Partner email check error:', error);
        const status = error.message?.includes('Not authorized') ? 401 : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
