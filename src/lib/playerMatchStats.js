import Registration from '@/models/Registration';
import Match from '@/models/Match';
import '@/models/Tournament';

function escapeRegex(value = '') {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function isDoublesOrJumbledEvent(tournament, reg) {
    const label = `${tournament?.event || ''} ${tournament?.format || ''}`.toLowerCase();
    if (label.includes('double') || label.includes('mixed') || label.includes('jumbled')) {
        return true;
    }
    return Array.isArray(reg?.teamMembers) && reg.teamMembers.length > 1;
}

export function extractPartnerName(reg, playerEmail, playerName) {
    const members = Array.isArray(reg?.teamMembers) ? reg.teamMembers : [];
    if (members.length <= 1) return null;

    const normEmail = (playerEmail || '').trim().toLowerCase();
    const normName = (playerName || '').trim().toLowerCase();

    const hasEmailMatch = Boolean(
        normEmail && members.some((m) => (m?.email || '').trim().toLowerCase() === normEmail)
    );

    let removedSelf = false;
    const partners = [];

    for (const member of members) {
        const mEmail = (member?.email || '').trim().toLowerCase();
        const mName = (member?.name || '').trim();
        const mNameNorm = mName.toLowerCase();

        const isSelfByEmail = Boolean(normEmail && mEmail && mEmail === normEmail);
        const isSelfByName = Boolean(!hasEmailMatch && !mEmail && normName && mNameNorm && mNameNorm === normName);

        if (!removedSelf && (isSelfByEmail || isSelfByName)) {
            removedSelf = true;
            continue;
        }
        if (mName) {
            partners.push(mName);
        }
    }

    return partners.length > 0 ? partners.join(', ') : null;
}

/**
 * Computes live match stats, recent matches, and partner attribution for a player
 * across Singles, Doubles, Mixed Doubles, and Jumbled events.
 * Both players listed in a team registration receive credit (Played / Won / Lost)
 * and see the name of the partner they played with.
 */
export async function computePlayerMatchStats(profile, userId = null) {
    const playerEmail = (profile?.email || '').trim().toLowerCase();
    const playerName = (profile?.name || '').trim();
    const normPlayerName = playerName.toLowerCase();
    const effectiveUserId = profile?.user || userId || null;

    const regQuery = [];
    if (effectiveUserId) regQuery.push({ user: effectiveUserId });
    if (playerEmail) {
        regQuery.push({
            'teamMembers.email': { $regex: new RegExp(`^${escapeRegex(playerEmail)}$`, 'i') }
        });
    }
    // Only fall back to name matching for legacy profiles that have neither email nor user ID
    if (regQuery.length === 0 && playerName) {
        regQuery.push({
            'teamMembers.name': { $regex: new RegExp(`^${escapeRegex(playerName)}$`, 'i') }
        });
    }

    const registrations = regQuery.length > 0
        ? await Registration.find({
            status: { $ne: 'rejected' },
            $or: regQuery
        })
            .populate('tournament', 'title game event format startDate status')
            .sort({ createdAt: -1 })
            .lean()
        : [];

    // Build lookup by tournamentId + normalized teamName
    const regLookup = new Map();
    const teamNameRegexes = [];
    const seenTeamNames = new Set();
    const tournamentIdSet = new Set();

    for (const reg of registrations) {
        const tId = reg.tournament?._id ? String(reg.tournament._id) : null;
        const rawTeam = (reg.teamName || '').trim();
        const normTeam = rawTeam.toLowerCase();

        if (tId) tournamentIdSet.add(tId);
        if (tId && normTeam) {
            const partnerEvent = isDoublesOrJumbledEvent(reg.tournament, reg);
            const partnerName = partnerEvent
                ? extractPartnerName(reg, playerEmail, playerName)
                : null;
            regLookup.set(`${tId}::${normTeam}`, {
                reg,
                teamName: rawTeam,
                isPartnerMatch: partnerEvent,
                partnerName
            });
        }
        if (rawTeam && !seenTeamNames.has(normTeam)) {
            seenTeamNames.add(normTeam);
            teamNameRegexes.push(new RegExp(`^${escapeRegex(rawTeam)}$`, 'i'));
        }
    }

    // Only use raw playerName fallback for legacy profiles with no email/user ID
    const allowNameFallback = !playerEmail && !effectiveUserId && Boolean(playerName);
    if (allowNameFallback && !seenTeamNames.has(normPlayerName)) {
        seenTeamNames.add(normPlayerName);
        teamNameRegexes.push(new RegExp(`^${escapeRegex(playerName)}$`, 'i'));
    }

    const tournamentIds = Array.from(tournamentIdSet);

    const matches = tournamentIds.length > 0 && teamNameRegexes.length > 0
        ? await Match.find({
            tournament: { $in: tournamentIds },
            isBye: { $ne: true },
            $or: [
                { 'team1.name': { $in: teamNameRegexes } },
                { 'team2.name': { $in: teamNameRegexes } }
            ]
        })
            .populate('tournament', 'title game event format')
            .sort({ updatedAt: -1 })
            .limit(50)
            .lean()
        : [];

    let played = 0;
    let won = 0;
    let lost = 0;

    // Strictly exclude BYE matches from player statistics & W/L history
    const nonByeMatches = matches.filter((m) => {
        if (m.isBye) return false;
        const t1 = (m.team1?.name || '').trim().toUpperCase();
        const t2 = (m.team2?.name || '').trim().toUpperCase();
        return t1 !== 'BYE' && t2 !== 'BYE';
    });

    const recentMatches = nonByeMatches.map((m) => {
        const tId = m.tournament?._id ? String(m.tournament._id) : '';
        const t1Norm = (m.team1?.name || '').trim().toLowerCase();
        const t2Norm = (m.team2?.name || '').trim().toLowerCase();

        const team1Info = regLookup.get(`${tId}::${t1Norm}`) || null;
        const team2Info = regLookup.get(`${tId}::${t2Norm}`) || null;

        const isTeam1 = Boolean(team1Info) || (allowNameFallback && t1Norm === normPlayerName);
        const isTeam2 = Boolean(team2Info) || (allowNameFallback && t2Norm === normPlayerName);
        const matchedInfo = isTeam1 ? team1Info : (isTeam2 ? team2Info : null);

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

        return {
            ...m,
            result,
            myTeamName: matchedInfo?.teamName || (isTeam1 ? m.team1?.name : m.team2?.name) || '',
            partnerName: matchedInfo?.partnerName || null,
            isPartnerMatch: Boolean(matchedInfo?.isPartnerMatch),
            eventType: m.tournament?.event || m.tournament?.format || ''
        };
    });

    const matchesPlayed = Math.max(profile?.matchesPlayed || 0, played);
    const matchesWon = Math.max(profile?.matchesWon || 0, won);
    const matchesLost = Math.max(profile?.matchesLost || 0, lost);
    const tournamentsPlayed = Math.max(profile?.tournamentsPlayed || 0, tournamentIds.length);
    const winRate = matchesPlayed > 0 ? Math.round((matchesWon / matchesPlayed) * 100) : 0;

    return {
        registrations,
        recentMatches,
        stats: {
            matchesPlayed,
            matchesWon,
            matchesLost,
            tournamentsPlayed,
            winRate
        }
    };
}
