import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Match from '@/models/Match';
import Tournament from '@/models/Tournament';
import { protect, requireAdmin } from '@/lib/auth';
import { resolveTenantContext, assertTenantAccess, TenantError } from '@/lib/tenant';
import { emitLiveUpdate } from '@/lib/liveEvents';
import { findTournamentByIdOrSlug } from '@/lib/tournamentSlug';
import { getAcademyCourtCount, allocateCourtNumber } from '@/lib/courts';

function getKnockoutRoundLabel(teamCount, roundNumber) {
    if (teamCount === 2) return 'Final';
    if (teamCount <= 4) return 'Semi Final';
    if (teamCount <= 8) return 'Quarter Final';
    return `Round ${roundNumber}`;
}

export async function POST(req, { params }) {
    try {
        const user = await protect(req);
        requireAdmin(user);
        await connectDB();

        const tenantCtx = await resolveTenantContext(req, user, { required: user.role !== 'owner' });
        const { id: rawId } = await params;
        const tournament = await findTournamentByIdOrSlug(Tournament, rawId);
        assertTenantAccess(tournament, tenantCtx);
        const id = String(tournament._id);

        const allMatches = await Match.find({ tournament: id }).sort({ round: 1, matchNumber: 1 });
        if (allMatches.length === 0) {
            return NextResponse.json({ message: 'No matches found. Start the tournament first.' }, { status: 400 });
        }

        const hasLeagueMatches = allMatches.some(m => m.type === 'League');
        const existingFinal = allMatches.find(m => m.group === 'Final');

        if (existingFinal) {
            if (existingFinal.status === 'completed' && existingFinal.winner) {
                if (tournament.status !== 'Completed') {
                    tournament.status = 'Completed';
                    await tournament.save();
                }
                const champion = existingFinal.winner === 'team1' ? existingFinal.team1.name : existingFinal.team2.name;
                return NextResponse.json({ message: `Tournament completed! Champion: ${champion}`, champion });
            }
            return NextResponse.json({ message: 'Final match already generated.' }, { status: 400 });
        }

        const numberOfCourts = await getAcademyCourtCount(tournament);
        const maxMatchNumber = allMatches.reduce((max, m) => Math.max(max, m.matchNumber || 0), 0);
        let nextMatchNum = maxMatchNumber + 1;

        // ============================================================
        // BRANCH 1: PURE KNOCKOUT PROGRESSION (including Multi-Pool Knockout)
        // ============================================================
        if (!hasLeagueMatches) {
            const isPoolKnockoutMatch = (m) => /^Pool\s+[A-Z0-9]+$/i.test((m.group || '').trim());
            const poolMatches = allMatches.filter(isPoolKnockoutMatch);
            const interPoolPlayoffMatches = allMatches.filter((m) => !isPoolKnockoutMatch(m));

            // SUB-BRANCH 1A: MULTI-POOL KNOCKOUT STAGE (Pool A, Pool B, ... -> Inter-Pool Playoffs)
            if (poolMatches.length > 0 && interPoolPlayoffMatches.length === 0) {
                const poolsMap = new Map();
                for (const m of poolMatches) {
                    const pName = (m.group || '').trim();
                    if (!poolsMap.has(pName)) poolsMap.set(pName, []);
                    poolsMap.get(pName).push(m);
                }

                const sortedPoolNames = Array.from(poolsMap.keys()).sort((a, b) =>
                    a.localeCompare(b, undefined, { numeric: true })
                );

                // Verify all latest-round matches across every pool are completed
                let incompleteCount = 0;
                const poolWinnersByPool = new Map();

                for (const pName of sortedPoolNames) {
                    const pMatches = poolsMap.get(pName);
                    const maxPoolRound = pMatches.reduce((max, m) => Math.max(max, m.round || 1), 1);
                    const latestPoolMatches = pMatches.filter((m) => (m.round || 1) === maxPoolRound);
                    const incomplete = latestPoolMatches.filter((m) => m.status !== 'completed' || !m.winner);
                    incompleteCount += incomplete.length;

                    const winners = latestPoolMatches.map((m) =>
                        m.winner === 'team1' ? m.team1.name : m.team2.name
                    );
                    poolWinnersByPool.set(pName, winners);
                }

                if (incompleteCount > 0) {
                    return NextResponse.json(
                        { message: `${incompleteCount} pool match(es) are not completed yet. Complete all current pool matches before advancing.` },
                        { status: 400 }
                    );
                }

                const latestOverallRound = poolMatches.reduce((max, m) => Math.max(max, m.round || 1), 1);
                const nextRound = latestOverallRound + 1;
                const anyPoolNeedsMoreRounds = Array.from(poolWinnersByPool.values()).some((w) => w.length >= 2);

                if (anyPoolNeedsMoreRounds) {
                    // Advance each pool that still has >= 2 teams remaining to the next pool knockout round
                    const nextPoolMatches = [];
                    let courtSeq = 0;

                    for (const pName of sortedPoolNames) {
                        const winners = poolWinnersByPool.get(pName) || [];
                        if (winners.length < 2) continue; // Pool already has its single Pool Winner waiting

                        for (let i = 0; i < winners.length; i += 2) {
                            if (i + 1 < winners.length) {
                                nextPoolMatches.push({
                                    tenantId: tournament.tenantId,
                                    tournament: id,
                                    matchNumber: nextMatchNum++,
                                    courtNumber: allocateCourtNumber(courtSeq++, numberOfCourts),
                                    team1: { name: winners[i], score: 0 },
                                    team2: { name: winners[i + 1], score: 0 },
                                    targetScore: 21,
                                    status: 'pending',
                                    round: nextRound,
                                    type: 'Knockout',
                                    group: pName
                                });
                            } else {
                                nextPoolMatches.push({
                                    tenantId: tournament.tenantId,
                                    tournament: id,
                                    matchNumber: nextMatchNum++,
                                    team1: { name: winners[i], score: 21 },
                                    team2: { name: 'BYE', score: 0 },
                                    targetScore: 21,
                                    status: 'completed',
                                    winner: 'team1',
                                    isBye: true,
                                    round: nextRound,
                                    type: 'Knockout',
                                    group: pName
                                });
                            }
                        }
                    }

                    const created = await Match.insertMany(nextPoolMatches);
                    emitLiveUpdate({ type: 'bracket-advanced', tournamentId: id });
                    return NextResponse.json({
                        message: `Pool Knockout Round ${nextRound} generated!`,
                        matches: created
                    });
                }

                // ALL pools are down to 1 Pool Winner each -> Launch Inter-Pool Knockout Playoffs!
                const poolChampions = sortedPoolNames
                    .map((pName) => (poolWinnersByPool.get(pName) || [])[0])
                    .filter(Boolean);

                if (poolChampions.length < 2) {
                    tournament.status = 'Completed';
                    await tournament.save();
                    return NextResponse.json({
                        message: `Tournament completed! Champion: ${poolChampions[0]}`,
                        champion: poolChampions[0]
                    });
                }

                const playoffLabel = getKnockoutRoundLabel(poolChampions.length, nextRound);
                const playoffMatches = [];
                let courtSeq = 0;

                for (let i = 0; i < poolChampions.length; i += 2) {
                    if (i + 1 < poolChampions.length) {
                        playoffMatches.push({
                            tenantId: tournament.tenantId,
                            tournament: id,
                            matchNumber: nextMatchNum++,
                            courtNumber: playoffLabel === 'Final' ? 1 : allocateCourtNumber(courtSeq++, numberOfCourts),
                            team1: { name: poolChampions[i], score: 0 },
                            team2: { name: poolChampions[i + 1], score: 0 },
                            targetScore: 21,
                            status: 'pending',
                            round: nextRound,
                            type: 'Knockout',
                            group: playoffLabel === 'Final' ? 'Final' : `${playoffLabel}${poolChampions.length > 2 ? ` ${Math.floor(i / 2) + 1}` : ''}`
                        });
                    } else {
                        playoffMatches.push({
                            tenantId: tournament.tenantId,
                            tournament: id,
                            matchNumber: nextMatchNum++,
                            team1: { name: poolChampions[i], score: 21 },
                            team2: { name: 'BYE', score: 0 },
                            targetScore: 21,
                            status: 'completed',
                            winner: 'team1',
                            isBye: true,
                            round: nextRound,
                            type: 'Knockout',
                            group: `${playoffLabel} (BYE)`
                        });
                    }
                }

                const created = await Match.insertMany(playoffMatches);
                emitLiveUpdate({ type: 'playoffs-generated', tournamentId: id });
                return NextResponse.json({
                    message: `Inter-Pool ${playoffLabel} generated from ${poolChampions.length} Pool Winners!`,
                    matches: created
                });
            }

            // SUB-BRANCH 1B: STANDARD KNOCKOUT OR INTER-POOL PLAYOFF PROGRESSION (Round N -> Round N+1)
            const progressionPool = interPoolPlayoffMatches.length > 0 ? interPoolPlayoffMatches : allMatches;
            const latestRound = progressionPool.reduce((max, m) => Math.max(max, m.round || 1), 1);
            const currentRoundMatches = progressionPool.filter(m => (m.round || 1) === latestRound);

            const incomplete = currentRoundMatches.filter(m => m.status !== 'completed' || !m.winner);
            if (incomplete.length > 0) {
                return NextResponse.json(
                    { message: `${incomplete.length} match(es) in Round ${latestRound} are not completed yet.` },
                    { status: 400 }
                );
            }

            const winners = currentRoundMatches.map(m =>
                m.winner === 'team1' ? m.team1.name : m.team2.name
            );

            if (winners.length < 2) {
                tournament.status = 'Completed';
                await tournament.save();
                return NextResponse.json({
                    message: `Tournament completed! Champion: ${winners[0]}`,
                    champion: winners[0]
                });
            }

            const nextRound = latestRound + 1;
            const roundLabel = getKnockoutRoundLabel(winners.length, nextRound);
            const nextMatches = [];
            let courtSeq = 0;

            for (let i = 0; i < winners.length; i += 2) {
                if (i + 1 < winners.length) {
                    nextMatches.push({
                        tenantId: tournament.tenantId,
                        tournament: id,
                        matchNumber: nextMatchNum++,
                        courtNumber: roundLabel === 'Final' ? 1 : allocateCourtNumber(courtSeq++, numberOfCourts),
                        team1: { name: winners[i], score: 0 },
                        team2: { name: winners[i + 1], score: 0 },
                        targetScore: 21,
                        status: 'pending',
                        round: nextRound,
                        type: 'Knockout',
                        group: roundLabel === 'Final' ? 'Final' : `${roundLabel}${winners.length > 2 ? ` ${Math.floor(i / 2) + 1}` : ''}`
                    });
                } else {
                    // Auto-BYE for odd winner count
                    nextMatches.push({
                        tenantId: tournament.tenantId,
                        tournament: id,
                        matchNumber: nextMatchNum++,
                        team1: { name: winners[i], score: 21 },
                        team2: { name: 'BYE', score: 0 },
                        targetScore: 21,
                        status: 'completed',
                        winner: 'team1',
                        isBye: true,
                        round: nextRound,
                        type: 'Knockout',
                        group: `${roundLabel} (BYE)`
                    });
                }
            }

            const created = await Match.insertMany(nextMatches);
            emitLiveUpdate({ type: 'bracket-advanced', tournamentId: id });
            return NextResponse.json({
                message: `${roundLabel} generated successfully!`,
                matches: created
            });
        }

        // ============================================================
        // BRANCH 2: LEAGUE -> SEMI-FINALS -> FINAL PROGRESSION
        // ============================================================
        const semiFinals = allMatches.filter(m => m.type === 'Knockout' && m.round === 2);

        if (semiFinals.length > 0) {
            const completedSemis = semiFinals.filter(m => m.status === 'completed' && m.winner);
            if (completedSemis.length < semiFinals.length) {
                return NextResponse.json({ message: 'All Semi-Final matches must be completed before generating the Final.' }, { status: 400 });
            }

            const finalMatch = await Match.create({
                tenantId: tournament.tenantId,
                tournament: id,
                matchNumber: nextMatchNum,
                courtNumber: 1,
                team1: { name: completedSemis[0].winner === 'team1' ? completedSemis[0].team1.name : completedSemis[0].team2.name, score: 0 },
                team2: { name: completedSemis[1].winner === 'team1' ? completedSemis[1].team1.name : completedSemis[1].team2.name, score: 0 },
                targetScore: 21,
                status: 'pending',
                round: 3,
                type: 'Knockout',
                group: 'Final'
            });

            emitLiveUpdate({ type: 'final-generated', tournamentId: id });
            return NextResponse.json({ message: 'Final match generated!', matches: [finalMatch] });
        }

        // Group stage -> Playoffs
        const leagueMatches = allMatches.filter(m => m.type === 'League');
        const completedLeague = leagueMatches.filter(m => m.status === 'completed' && m.winner);

        if (completedLeague.length < leagueMatches.length) {
            const remaining = leagueMatches.length - completedLeague.length;
            return NextResponse.json(
                { message: `${remaining} league match(es) are not completed yet. Complete all league matches before generating playoffs.` },
                { status: 400 }
            );
        }

        // Calculate standings per group (points, wins, score differential)
        const groups = {};
        completedLeague.forEach(match => {
            const groupName = match.group || 'Group A';
            if (!groups[groupName]) groups[groupName] = {};

            const processTeam = (teamName, isWinner, scored, conceded) => {
                if (!groups[groupName][teamName]) {
                    groups[groupName][teamName] = { name: teamName, points: 0, won: 0, played: 0, diff: 0 };
                }
                groups[groupName][teamName].played += 1;
                groups[groupName][teamName].diff += (scored - conceded);
                if (isWinner) {
                    groups[groupName][teamName].points += 2;
                    groups[groupName][teamName].won += 1;
                }
            };

            processTeam(match.team1.name, match.winner === 'team1', match.team1.score, match.team2.score);
            processTeam(match.team2.name, match.winner === 'team2', match.team2.score, match.team1.score);
        });

        const sortStandings = (a, b) => b.points - a.points || b.won - a.won || b.diff - a.diff;
        const poolWinners = [];
        const poolRunnersUp = [];

        Object.keys(groups).forEach(groupName => {
            const standings = Object.values(groups[groupName]).sort(sortStandings);
            if (standings.length > 0) poolWinners.push({ ...standings[0], group: groupName });
            if (standings.length > 1) poolRunnersUp.push({ ...standings[1], group: groupName });
        });

        // If 1 or 2 pools with < 4 total qualifiers, generate direct Final between top 2
        let qualifiers = [...poolWinners];
        if (qualifiers.length < 4 && poolRunnersUp.length > 0) {
            poolRunnersUp.sort(sortStandings);
            while (qualifiers.length < 4 && poolRunnersUp.length > 0) {
                qualifiers.push(poolRunnersUp.shift());
            }
        }
        qualifiers.sort(sortStandings);

        if (qualifiers.length < 2) {
            return NextResponse.json({ message: 'Need at least 2 ranked teams to generate playoffs.' }, { status: 400 });
        }

        // Direct Final if only 2 or 3 teams qualified
        if (qualifiers.length < 4) {
            const finalMatch = await Match.create({
                tenantId: tournament.tenantId,
                tournament: id,
                matchNumber: nextMatchNum,
                courtNumber: 1,
                team1: { name: qualifiers[0].name, score: 0 },
                team2: { name: qualifiers[1].name, score: 0 },
                targetScore: 21,
                status: 'pending',
                round: 3,
                type: 'Knockout',
                group: 'Final'
            });
            emitLiveUpdate({ type: 'final-generated', tournamentId: id });
            return NextResponse.json({ message: 'Final match generated!', matches: [finalMatch] });
        }

        // Standard 4-team Semi-Finals (Seed 1 vs Seed 3, Seed 2 vs Seed 4)
        const top4 = qualifiers.slice(0, 4);
        const sfMatches = [
            {
                tenantId: tournament.tenantId,
                tournament: id,
                matchNumber: nextMatchNum++,
                courtNumber: allocateCourtNumber(0, numberOfCourts),
                team1: { name: top4[0].name, score: 0 },
                team2: { name: top4[2].name, score: 0 },
                targetScore: 21,
                status: 'pending',
                round: 2,
                type: 'Knockout',
                group: 'Semi Final 1'
            },
            {
                tenantId: tournament.tenantId,
                tournament: id,
                matchNumber: nextMatchNum++,
                courtNumber: allocateCourtNumber(1, numberOfCourts),
                team1: { name: top4[1].name, score: 0 },
                team2: { name: top4[3].name, score: 0 },
                targetScore: 21,
                status: 'pending',
                round: 2,
                type: 'Knockout',
                group: 'Semi Final 2'
            }
        ];

        const created = await Match.insertMany(sfMatches);
        emitLiveUpdate({ type: 'playoffs-generated', tournamentId: id });
        return NextResponse.json({ message: 'Semi-Finals generated!', matches: created });
    } catch (error) {
        console.error('Error generating playoffs:', error);
        const status = error instanceof TenantError ? error.status : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
