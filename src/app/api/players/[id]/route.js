import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import connectDB from '@/lib/db';
import PlayerProfile from '@/models/PlayerProfile';
import Registration from '@/models/Registration';
import Match from '@/models/Match';
import '@/models/Academy';
import '@/models/Tournament';
import { protect } from '@/lib/auth';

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

        const playerEmail = profile.email?.toLowerCase();
        const playerName = profile.name?.trim().toLowerCase();

        const regQuery = [];
        if (profile.user) regQuery.push({ user: profile.user });
        if (playerEmail) regQuery.push({ 'teamMembers.email': playerEmail });
        if (profile.name) regQuery.push({ 'teamMembers.name': new RegExp(`^${profile.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') });

        const regs = regQuery.length > 0
            ? await Registration.find({ $or: regQuery })
                .populate('tournament', 'title game format startDate status')
                .sort({ createdAt: -1 })
                .lean()
            : [];

        const teamNames = regs.map(r => r.teamName).filter(Boolean);
        const tournamentIds = regs.map(r => r.tournament?._id).filter(Boolean);

        const matches = tournamentIds.length > 0
            ? await Match.find({
                tournament: { $in: tournamentIds },
                $or: [
                    { 'team1.name': { $in: teamNames } },
                    { 'team2.name': { $in: teamNames } }
                ]
            })
                .populate('tournament', 'title game')
                .sort({ updatedAt: -1 })
                .limit(20)
                .lean()
            : [];

        const teamNameSet = new Set(teamNames.map(n => n.trim().toLowerCase()));
        let played = 0;
        let won = 0;
        let lost = 0;

        const recentMatches = matches.map((m) => {
            const isTeam1 = teamNameSet.has(m.team1?.name?.trim().toLowerCase()) || m.team1?.name?.trim().toLowerCase() === playerName;
            const isTeam2 = teamNameSet.has(m.team2?.name?.trim().toLowerCase()) || m.team2?.name?.trim().toLowerCase() === playerName;
            let result = 'pending';
            if (m.status === 'completed') {
                played++;
                if ((isTeam1 && m.winner === 'team1') || (isTeam2 && m.winner === 'team2')) {
                    won++;
                    result = 'won';
                } else if (m.winner) {
                    lost++;
                    result = 'lost';
                }
            }
            return { ...m, result };
        });

        const matchesPlayed = Math.max(profile.matchesPlayed || 0, played);
        const matchesWon = Math.max(profile.matchesWon || 0, won);
        const matchesLost = Math.max(profile.matchesLost || 0, lost);
        const tournamentsPlayed = Math.max(profile.tournamentsPlayed || 0, new Set(tournamentIds.map(String)).size);
        const winRate = matchesPlayed > 0 ? Math.round((matchesWon / matchesPlayed) * 100) : 0;

        return NextResponse.json({
            profile: {
                ...profile,
                matchesPlayed,
                matchesWon,
                matchesLost,
                tournamentsPlayed,
                winRate
            },
            tournaments: regs,
            recentMatches
        });
    } catch (error) {
        console.error('Error fetching player profile:', error);
        const status = error.message?.includes('Not authorized') ? 401 : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
