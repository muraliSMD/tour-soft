import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Tournament from '@/models/Tournament';
import Match from '@/models/Match';
import Registration from '@/models/Registration';
import { ensureTournamentSlugs } from '@/lib/tournamentSlug';
import { autoPauseStaleMatches } from '@/lib/autoPauseMatches';
import '@/models/Academy';
import '@/models/User';

// GET /api/public/live
// Returns all live (Active) tournaments with their live/completed/upcoming matches,
// a dedicated flat `liveBroadcastMatches` list (ONLY `in-progress` matches) for Live TV Broadcast,
// plus recently completed tournaments with their Champion.
export async function GET() {
    try {
        await connectDB();

        const liveTournaments = await Tournament.find({ status: 'Active' })
            .select('title slug game format event ageCategory eligibilityCategory status startDate endDate maxParticipants academy createdAt')
            .populate('academy', 'name slug location logo mapLink')
            .sort({ updatedAt: -1 })
            .limit(12)
            .lean();
        await ensureTournamentSlugs(Tournament, liveTournaments);

        const liveIds = liveTournaments.map((t) => t._id);

        const [allLiveTournamentMatches, inProgressMatches] = await Promise.all([
            liveIds.length > 0
                ? Match.find({ tournament: { $in: liveIds } })
                    .select('tournament matchNumber courtNumber team1 team2 targetScore status winner round group type scoreHistory startedAt endedAt elapsedSeconds timerRunning timerStartedAt autoPaused autoPausedAt updatedAt')
                    .sort({ status: 1, round: -1, matchNumber: 1 })
                    .lean()
                : Promise.resolve([]),
            Match.find({ status: 'in-progress', isBye: { $ne: true } })
                .select('tournament referee matchNumber courtNumber team1 team2 targetScore status winner round group type scoreHistory startedAt endedAt elapsedSeconds timerRunning timerStartedAt autoPaused autoPausedAt updatedAt')
                .populate({
                    path: 'tournament',
                    select: 'title slug game format event ageCategory eligibilityCategory status academy',
                    populate: { path: 'academy', select: 'name slug location logo' }
                })
                .populate('referee', 'name')
                .sort({ timerRunning: -1, updatedAt: -1 })
                .limit(24)
                .lean()
        ]);

        await Promise.all([
            autoPauseStaleMatches(inProgressMatches),
            autoPauseStaleMatches(allLiveTournamentMatches)
        ]);

        // Fetch registrations for in-progress match tournaments so TV cards can show player names (e.g. Doubles partners)
        const broadcastTournamentIds = Array.from(
            new Set(
                inProgressMatches
                    .map((m) => m.tournament?._id)
                    .filter(Boolean)
                    .map((id) => String(id))
            )
        );
        const broadcastRegs = broadcastTournamentIds.length > 0
            ? await Registration.find({
                tournament: { $in: broadcastTournamentIds },
                status: { $ne: 'rejected' }
            })
                .select('tournament teamName teamMembers.name')
                .lean()
            : [];

        const regMapByTourAndTeam = new Map();
        for (const r of broadcastRegs) {
            const key = `${String(r.tournament)}::${(r.teamName || '').trim().toLowerCase()}`;
            regMapByTourAndTeam.set(
                key,
                (r.teamMembers || []).map((tm) => tm.name).filter(Boolean)
            );
        }

        const liveBroadcastMatches = inProgressMatches
            .filter((m) => m.tournament)
            .map((m) => {
                const tId = String(m.tournament._id);
                const t1Key = `${tId}::${(m.team1?.name || '').trim().toLowerCase()}`;
                const t2Key = `${tId}::${(m.team2?.name || '').trim().toLowerCase()}`;
                const lastEvent = Array.isArray(m.scoreHistory) && m.scoreHistory.length > 0
                    ? m.scoreHistory[m.scoreHistory.length - 1]
                    : null;

                return {
                    _id: m._id,
                    matchNumber: m.matchNumber,
                    courtNumber: m.courtNumber || null,
                    round: m.round,
                    group: m.group,
                    type: m.type,
                    status: m.status,
                    targetScore: m.targetScore || 21,
                    team1: m.team1,
                    team2: m.team2,
                    team1Members: regMapByTourAndTeam.get(t1Key) || [],
                    team2Members: regMapByTourAndTeam.get(t2Key) || [],
                    lastPointTeam: lastEvent?.team || null,
                    lastPointAt: lastEvent?.timestamp || m.updatedAt,
                    startedAt: m.startedAt,
                    elapsedSeconds: m.elapsedSeconds || 0,
                    timerRunning: Boolean(m.timerRunning),
                    timerStartedAt: m.timerStartedAt || null,
                    autoPaused: Boolean(m.autoPaused),
                    autoPausedAt: m.autoPausedAt || null,
                    referee: m.referee || null,
                    tournament: m.tournament,
                    updatedAt: m.updatedAt
                };
            });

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
            .select('title slug game format event ageCategory status startDate endDate academy updatedAt')
            .populate('academy', 'name slug location')
            .sort({ updatedAt: -1 })
            .limit(6)
            .lean();
        await ensureTournamentSlugs(Tournament, completedTournaments);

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
            liveBroadcastMatches,
            recentResults
        });
    } catch (error) {
        console.error('Error fetching public live scoreboard:', error);
        return NextResponse.json({ message: 'Failed to load live scoreboard' }, { status: 500 });
    }
}
