import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import PlayerProfile from '@/models/PlayerProfile';
import '@/models/Academy';
import { protect } from '@/lib/auth';
import { computePlayerMatchStats } from '@/lib/playerMatchStats';
import { computeGlobalPlayerRankings } from '@/lib/playerRanking';
import { findModelByIdOrSlug } from '@/lib/slugs';

const PLAYER_RESERVED_SLUGS = new Set(['profile', 'directory', 'tournaments', 'new', 'edit']);

// GET /api/players/[id] - View any player's public profile & match stats (supports slug or ObjectId)
export async function GET(req, { params }) {
    try {
        const requester = await protect(req);
        const isSuperAdmin = requester?.role === 'owner';
        await connectDB();

        const { id } = await params;

        const profileDoc = await findModelByIdOrSlug(PlayerProfile, id, {
            reserved: PLAYER_RESERVED_SLUGS,
            fallback: 'player',
            populate: { path: 'academy', select: 'name slug tenantId location sports' }
        });

        if (!profileDoc) {
            return NextResponse.json({ message: 'Player profile not found' }, { status: 404 });
        }

        const profile = profileDoc.toObject();

        const [{ registrations, recentMatches, stats }, globalRankings] = await Promise.all([
            computePlayerMatchStats(profile),
            computeGlobalPlayerRankings()
        ]);
        const ranking = globalRankings.statsByProfileId.get(String(profile._id));

        const safeProfile = {
            ...profile,
            ...stats,
            rank: ranking?.rank || null,
            rankingPoints: ranking?.rankingPoints || 0,
            championships: ranking?.championships || 0,
            runnerUps: ranking?.runnerUps || 0,
            semifinals: ranking?.semifinals || 0
        };
        if (!isSuperAdmin) {
            delete safeProfile.email;
        }

        return NextResponse.json({
            profile: safeProfile,
            pointsHistory: ranking?.pointsHistory || [],
            tournaments: registrations,
            recentMatches
        });
    } catch (error) {
        console.error('Error fetching player profile:', error);
        const status = error.message?.includes('Not authorized') ? 401 : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
