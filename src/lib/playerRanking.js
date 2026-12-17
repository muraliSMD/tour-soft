import PlayerProfile from '@/models/PlayerProfile';
import Tournament from '@/models/Tournament';
import Registration from '@/models/Registration';
import Match from '@/models/Match';
import { isDoublesOrJumbledEvent } from '@/lib/playerMatchStats';

export const PLACEMENT_POINTS = {
    champion: 10000,
    runnerUp: 8000,
    semifinalist: 5000
};

export const PLACEMENT_LABELS = {
    champion: 'Champion (1st)',
    runnerUp: 'Runner-Up (2nd)',
    semifinalist: 'Semi-Finalist (3rd–4th)'
};

function isByeMatch(m) {
    if (!m) return true;
    if (m.isBye) return true;
    const t1 = (m.team1?.name || '').trim().toUpperCase();
    const t2 = (m.team2?.name || '').trim().toUpperCase();
    return t1 === 'BYE' || t2 === 'BYE';
}

/**
 * Pure helper: extract Champion (10,000), Runner-Up (8,000), and Semi-Finalist (5,000)
 * team placements from a tournament's matches.
 */
export function extractTournamentPlacements(tournament, tournamentMatches = []) {
    const completed = tournamentMatches.filter(
        (m) => !isByeMatch(m) && m.status === 'completed' && (m.winner === 'team1' || m.winner === 'team2')
    );
    if (completed.length === 0) return [];

    // 1. Identify the Final match
    let finalMatch = completed.find((m) => /^final$/i.test((m.group || '').trim()));

    if (!finalMatch) {
        const knockoutCompleted = completed.filter((m) => m.type === 'Knockout' || !m.type);
        if (knockoutCompleted.length > 0) {
            const maxRound = knockoutCompleted.reduce((max, m) => Math.max(max, m.round || 1), 1);
            const topRoundMatches = knockoutCompleted.filter((m) => (m.round || 1) === maxRound);
            // Treat as Final if tournament is Completed OR there is a single match in the highest round (>1 or 2-team final)
            if (topRoundMatches.length === 1 && (tournament?.status === 'Completed' || maxRound >= 2)) {
                finalMatch = topRoundMatches[0];
            }
        }
    }

    if (!finalMatch) return [];

    const championName = finalMatch.winner === 'team1' ? finalMatch.team1?.name : finalMatch.team2?.name;
    const runnerUpName = finalMatch.winner === 'team1' ? finalMatch.team2?.name : finalMatch.team1?.name;

    const placements = [];
    const awardedTeams = new Set();

    if (championName && championName !== 'TBD') {
        placements.push({
            teamName: championName.trim(),
            placement: 'champion',
            teamPoints: PLACEMENT_POINTS.champion
        });
        awardedTeams.add(championName.trim().toLowerCase());
    }

    if (runnerUpName && runnerUpName !== 'TBD') {
        placements.push({
            teamName: runnerUpName.trim(),
            placement: 'runnerUp',
            teamPoints: PLACEMENT_POINTS.runnerUp
        });
        awardedTeams.add(runnerUpName.trim().toLowerCase());
    }

    // 2. Identify Semi-Finalists (losers of Semi-Final matches)
    const semiMatches = completed.filter((m) => {
        if (String(m._id) === String(finalMatch._id)) return false;
        if (/semi/i.test(m.group || '')) return true;
        if ((finalMatch.round || 1) >= 2 && (m.round || 1) === (finalMatch.round || 1) - 1 && (m.type === 'Knockout' || !m.type)) {
            return true;
        }
        return false;
    });

    for (const sm of semiMatches) {
        const loserName = sm.winner === 'team1' ? sm.team2?.name : sm.team1?.name;
        const normLoser = (loserName || '').trim().toLowerCase();
        if (loserName && loserName !== 'TBD' && !awardedTeams.has(normLoser)) {
            awardedTeams.add(normLoser);
            placements.push({
                teamName: loserName.trim(),
                placement: 'semifinalist',
                teamPoints: PLACEMENT_POINTS.semifinalist
            });
        }
    }

    return placements;
}

/**
 * Pure helper: calculate split points per player for a placement.
 * Doubles / Mixed Doubles / Jumbled divide equally by player count (e.g. 10000 / 2 = 5000).
 */
export function calculateSplitPoints(teamPoints, isPartnerEvent, memberCount = 1) {
    const divisor = isPartnerEvent ? Math.max(2, memberCount || 2) : 1;
    return {
        divisor,
        playerPoints: Math.round(teamPoints / divisor)
    };
}

/**
 * Pure helper: calculate combined ranking points for a team/pair in a new event.
 * When a player pairs with a different partner in another event, their individual points are summed.
 */
export function calculateCombinedPairPoints(teamMembers = [], lookupMaps = {}) {
    const { byEmail = new Map(), byUserId = new Map(), byName = new Map() } = lookupMaps;
    const seenPlayerKeys = new Set();
    let totalPoints = 0;
    const memberBreakdown = [];

    for (const member of teamMembers) {
        const normEmail = (member?.email || '').trim().toLowerCase();
        const normName = (member?.name || '').trim().toLowerCase();
        const userIdStr = member?.userId ? String(member.userId) : '';

        const matched =
            (normEmail && byEmail.get(normEmail)) ||
            (userIdStr && byUserId.get(userIdStr)) ||
            (normName && byName.get(normName)) ||
            null;

        const dedupeKey = matched?._id ? String(matched._id) : (normEmail || normName);
        if (dedupeKey && seenPlayerKeys.has(dedupeKey)) continue;
        if (dedupeKey) seenPlayerKeys.add(dedupeKey);

        const pts = matched?.rankingPoints || 0;
        totalPoints += pts;
        memberBreakdown.push({
            name: member?.name || matched?.name || 'Player',
            email: normEmail || matched?.email || '',
            points: pts,
            rank: matched?.rank || null
        });
    }

    return {
        totalPoints,
        memberBreakdown
    };
}

/**
 * Computes live global ranking points, placement breakdowns, and 1-based rank
 * for every PlayerProfile across all tournaments.
 */
export async function computeGlobalPlayerRankings() {
    const [players, tournaments, registrations, matches] = await Promise.all([
        PlayerProfile.find({ isActive: { $ne: false } }).lean(),
        Tournament.find({}).select('title game event format status endDate updatedAt').lean(),
        Registration.find({ status: { $ne: 'rejected' } })
            .select('user tournament teamName teamMembers')
            .lean(),
        Match.find({ status: 'completed', isBye: { $ne: true } })
            .select('tournament round group type team1 team2 winner status isBye updatedAt')
            .lean()
    ]);

    // Index PlayerProfiles by _id, user, email, and name
    const byId = new Map();
    const byUserId = new Map();
    const byEmail = new Map();
    const byName = new Map();

    const statsByProfileId = new Map();

    for (const p of players) {
        const idStr = String(p._id);
        byId.set(idStr, p);
        if (p.user) byUserId.set(String(p.user), p);
        if (p.email) byEmail.set(p.email.trim().toLowerCase(), p);
        if (p.name) {
            const norm = p.name.trim().toLowerCase();
            if (!byName.has(norm)) byName.set(norm, p);
        }
        statsByProfileId.set(idStr, {
            profileId: idStr,
            rankingPoints: 0,
            championships: 0,
            runnerUps: 0,
            semifinals: 0,
            pointsHistory: [],
            rank: null
        });
    }

    // Group matches & registrations by tournament
    const matchesByTournament = new Map();
    for (const m of matches) {
        const tId = String(m.tournament);
        if (!matchesByTournament.has(tId)) matchesByTournament.set(tId, []);
        matchesByTournament.get(tId).push(m);
    }

    const regByTournamentTeam = new Map();
    for (const r of registrations) {
        const tId = String(r.tournament);
        const normTeam = (r.teamName || '').trim().toLowerCase();
        if (tId && normTeam) {
            regByTournamentTeam.set(`${tId}::${normTeam}`, r);
        }
    }

    // Award placement points per tournament
    for (const tournament of tournaments) {
        const tId = String(tournament._id);
        const tMatches = matchesByTournament.get(tId) || [];
        const placements = extractTournamentPlacements(tournament, tMatches);

        for (const pInfo of placements) {
            const reg = regByTournamentTeam.get(`${tId}::${pInfo.teamName.toLowerCase()}`);
            const isPartner = isDoublesOrJumbledEvent(tournament, reg);
            const members = Array.isArray(reg?.teamMembers) && reg.teamMembers.length > 0
                ? reg.teamMembers
                : [{ name: pInfo.teamName, userId: reg?.user || null }];

            const { divisor, playerPoints } = calculateSplitPoints(pInfo.teamPoints, isPartner, members.length);

            const creditedProfiles = new Set();

            for (const member of members) {
                const normEmail = (member?.email || '').trim().toLowerCase();
                const normName = (member?.name || '').trim().toLowerCase();

                let matchedProfile =
                    (normEmail && byEmail.get(normEmail)) ||
                    (normName && byName.get(normName)) ||
                    null;

                // Fallback to registration's lead user if member is first member
                if (!matchedProfile && reg?.user && member === members[0]) {
                    matchedProfile = byUserId.get(String(reg.user)) || null;
                }

                if (!matchedProfile) continue;
                const profId = String(matchedProfile._id);
                if (creditedProfiles.has(profId)) continue;
                creditedProfiles.add(profId);

                const otherMembers = members
                    .filter((om) => om !== member && om?.name)
                    .map((om) => om.name.trim());

                const bucket = statsByProfileId.get(profId);
                bucket.rankingPoints += playerPoints;
                if (pInfo.placement === 'champion') bucket.championships += 1;
                if (pInfo.placement === 'runnerUp') bucket.runnerUps += 1;
                if (pInfo.placement === 'semifinalist') bucket.semifinals += 1;

                bucket.pointsHistory.push({
                    tournamentId: tId,
                    tournamentTitle: tournament.title,
                    event: tournament.event || tournament.format || 'Badminton',
                    placement: pInfo.placement,
                    placementLabel: PLACEMENT_LABELS[pInfo.placement],
                    teamName: pInfo.teamName,
                    teamPoints: pInfo.teamPoints,
                    splitCount: divisor,
                    playerPoints,
                    partnerName: isPartner && otherMembers.length > 0 ? otherMembers.join(', ') : null,
                    awardedAt: tournament.endDate || tournament.updatedAt || null
                });
            }
        }
    }

    // Sort all players by rankingPoints DESC, championships DESC, name ASC to assign ranks
    const rankedList = players.map((p) => {
        const idStr = String(p._id);
        const r = statsByProfileId.get(idStr);
        return {
            _id: idStr,
            user: p.user ? String(p.user) : null,
            name: p.name || '',
            email: (p.email || '').trim().toLowerCase(),
            ...r
        };
    });

    rankedList.sort((a, b) =>
        b.rankingPoints - a.rankingPoints ||
        b.championships - a.championships ||
        b.runnerUps - a.runnerUps ||
        a.name.localeCompare(b.name)
    );

    // Assign 1-based ranks (equal points share the same rank!)
    let currentRank = 1;
    for (let i = 0; i < rankedList.length; i++) {
        if (i > 0 && rankedList[i].rankingPoints < rankedList[i - 1].rankingPoints) {
            currentRank = i + 1;
        }
        rankedList[i].rank = currentRank;
        statsByProfileId.get(rankedList[i]._id).rank = currentRank;
    }

    // Build quick lookup maps enriched with rankingPoints & rank
    const lookupByEmail = new Map();
    const lookupByUserId = new Map();
    const lookupByName = new Map();

    for (const item of rankedList) {
        if (item.email) lookupByEmail.set(item.email, item);
        if (item.user) lookupByUserId.set(item.user, item);
        if (item.name) {
            const norm = item.name.trim().toLowerCase();
            if (!lookupByName.has(norm)) lookupByName.set(norm, item);
        }
    }

    return {
        statsByProfileId,
        rankedList,
        lookupMaps: {
            byEmail: lookupByEmail,
            byUserId: lookupByUserId,
            byName: lookupByName
        }
    };
}
