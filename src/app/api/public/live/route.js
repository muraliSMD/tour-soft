import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Tournament from '@/models/Tournament';
import Match from '@/models/Match';
import '@/models/Academy';

// GET /api/public/live
// Returns all live (Active) tournaments with their live/completed/upcoming matches, points, and winners,
// plus recently completed tournaments with their Champion.
export async function GET() {
    try {
        await connectDB();

        const liveTournaments = await Tournament.find({ status: 'Active' })
            .select('title game format event status startDate endDate maxParticipants academy createdAt')
            .populate('academy', 'name slug location logo')
            .sort({ updatedAt: -1 })
            .limit(12)
            .lean();

        const liveIds = liveTournaments.map((t) => t._id);

        const allLiveTournamentMatches = liveIds.length > 0
            ? await Match.find({ tournament: { $in: liveIds } })
                .select('tournament matchNumber team1 team2 targetScore status winner round group type startedAt endedAt elapsedSeconds timerRunning timerStartedAt updatedAt')
                .sort({ status: 1, round: -1, matchNumber: 1 })
                .lean()
            : [];

        const matchesByTournament = new Map();
        for (const m of allLiveTournamentMatches) {
            const key = String(m.tournament);
            if (!matchesByTournament.has(key)) matchesByTournament.set(key, []);
            matchesByTournament.get(key).push(m);
        }

        const tournamentsWithMatches = liveTournaments.map((t) => {
            const list = matchesByTournament.get(String(t._id)) || [];
            const liveMatches = list.filter((m) => m.status === 'in-progress');
            const completedMatches = list.filter((m) => m.status === 'completed');
            const upcomingMatches = list.filter((m) => m.status === 'pending');

            return {
                ...t,
                liveMatches,
                completedMatches: completedMatches.slice(0, 6),
                upcomingMatches: upcomingMatches.slice(0, 4),
                counts: {
                    live: liveMatches.length,
                    completed: completedMatches.length,
                    upcoming: upcomingMatches.length,
                    total: list.length
                }
            };
        });

        // Also include recent completed tournaments with their Champion (winner of Final match)
        const completedTournaments = await Tournament.find({ status: 'Completed' })
            .select('title game format event status startDate endDate academy updatedAt')
            .populate('academy', 'name slug location')
            .sort({ updatedAt: -1 })
            .limit(6)
            .lean();

        const completedIds = completedTournaments.map((t) => t._id);
        const finalMatches = completedIds.length > 0
            ? await Match.find({
                tournament: { $in: completedIds },
                status: 'completed',
                winner: { $in: ['team1', 'team2'] }
            })
                .select('tournament team1 team2 winner group round matchNumber')
                .sort({ round: -1, matchNumber: -1 })
                .lean()
            : [];

        const finalByTournament = new Map();
        for (const m of finalMatches) {
            const key = String(m.tournament);
            if (!finalByTournament.has(key) || m.group === 'Final') {
                finalByTournament.set(key, m);
            }
        }

        const recentResults = completedTournaments.map((t) => {
            const finalMatch = finalByTournament.get(String(t._id)) || null;
            const champion = finalMatch
                ? (finalMatch.winner === 'team1' ? finalMatch.team1?.name : finalMatch.team2?.name)
                : null;
            return {
                ...t,
                champion,
                finalMatch
            };
        });

        return NextResponse.json({
            updatedAt: new Date().toISOString(),
            liveTournaments: tournamentsWithMatches,
            recentResults
        });
    } catch (error) {
        console.error('Error fetching public live scoreboard:', error);
        return NextResponse.json({ message: 'Failed to load live scoreboard' }, { status: 500 });
    }
}
