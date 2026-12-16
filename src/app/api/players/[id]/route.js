import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import connectDB from '@/lib/db';
import PlayerProfile from '@/models/PlayerProfile';
import '@/models/Academy';
import { protect } from '@/lib/auth';
import { computePlayerMatchStats } from '@/lib/playerMatchStats';

// GET /api/players/[id] - View any player's public profile & match stats
export async function GET(req, { params }) {
    try {
        await protect(req);
        await connectDB();

        const { id } = await params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return NextResponse.json({ message: 'Invalid player ID' }, { status: 400 });
        }

        const profile = await PlayerProfile.findById(id)
            .populate('academy', 'name slug tenantId location sports')
            .lean();

        if (!profile) {
            return NextResponse.json({ message: 'Player profile not found' }, { status: 404 });
        }

        const { registrations, recentMatches, stats } = await computePlayerMatchStats(profile);

        return NextResponse.json({
            profile: {
                ...profile,
                ...stats
            },
            tournaments: registrations,
            recentMatches
        });
    } catch (error) {
        console.error('Error fetching player profile:', error);
        const status = error.message?.includes('Not authorized') ? 401 : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
