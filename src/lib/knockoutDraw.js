/**
 * Badminton Knockout Draw & Dynamic BYE Management Engine
 *
 * Rules:
 * 1. Bracket size = next power of 2 >= number of players (min 2).
 * 2. Total BYEs = bracketSize - playerCount.
 * 3. BYEs are allocated bottom-to-top (last bracket match first):
 *    - Matches 1..(M - B): normal player vs player matches (2 players each).
 *    - Matches (M - B + 1)..M: 1 player in slot1 + BYE in slot2.
 *    - Example (28 players, bracketSize 32, M = 16, B = 4):
 *        Matches 1..12: Players 1–24 (pairs)
 *        Match 13: Player 25 vs BYE #1
 *        Match 14: Player 26 vs BYE #2
 *        Match 15: Player 27 vs BYE #3
 *        Match 16: Player 28 vs BYE #4  <-- last BYE (replaced first!)
 * 4. When Player 29 registers, replace the LAST available BYE (BYE #4 in Match 16):
 *    - Match 16 becomes Player 28 vs Player 29.
 *    - Players 1–28 retain their exact existing positions.
 *    - Player 28's auto-qualification in Round 2 is cleared back to TBD.
 *    - Repeat for Players 30, 31, 32 (replacing BYE #3, BYE #2, BYE #1).
 */

export function nextPowerOfTwo(count) {
    if (!Number.isFinite(count) || count <= 2) return 2;
    let size = 2;
    while (size < count) {
        size *= 2;
    }
    return size;
}

export function getRoundName(round, totalRounds) {
    const remaining = totalRounds - round;
    if (remaining === 0) return 'Final';
    if (remaining === 1) return 'Semi-Finals';
    if (remaining === 2) return 'Quarter-Finals';
    const playersInRound = Math.pow(2, remaining + 1);
    return `Round of ${playersInRound}`;
}

/**
 * Rebuild all rounds (Round 1..Final) from a given ordered array of Round 1 slots.
 * Preserves existing live/completed match links when `existingMatchesByKey` is provided.
 */
export function buildBracketFromSlots(slots, existingMatchesByKey = new Map()) {
    const bracketSize = slots.length;
    const totalRounds = Math.max(1, Math.round(Math.log2(bracketSize)));
    const matches = [];
    let matchCounter = 1;

    // Track per-round match array for feeding BYE qualifiers into Round 2
    const roundsMap = new Map();

    // Round 1: pair slots (0,1), (2,3), ..., (S-2, S-1)
    const r1Count = bracketSize / 2;
    const r1Matches = [];

    for (let i = 0; i < r1Count; i++) {
        const s1 = slots[i * 2];
        const s2 = slots[i * 2 + 1];
        const positionInRound = i + 1;
        const key = `1::${positionInRound}`;
        const prev = existingMatchesByKey.get(key);

        const isTeam1Bye = Boolean(s1?.isBye);
        const isTeam2Bye = Boolean(s2?.isBye);
        const isByeMatch = isTeam1Bye || isTeam2Bye;

        let status = 'pending';
        let winner = null;
        let qualifiedPlayer = { participantId: null, name: null };

        if (isByeMatch) {
            status = 'bye';
            if (isTeam2Bye && !isTeam1Bye) {
                winner = 'team1';
                qualifiedPlayer = { participantId: s1.participantId || null, name: s1.name };
            } else if (isTeam1Bye && !isTeam2Bye) {
                winner = 'team2';
                qualifiedPlayer = { participantId: s2.participantId || null, name: s2.name };
            }
        } else if (prev && !prev.isByeMatch) {
            // Preserve non-BYE match progress if same teams
            const sameTeams =
                prev.team1?.name === s1.name &&
                prev.team2?.name === s2.name;
            if (sameTeams) {
                status = prev.status || 'pending';
                winner = prev.winner || null;
                qualifiedPlayer = prev.qualifiedPlayer || { participantId: null, name: null };
            }
        }

        const matchObj = {
            matchNumber: matchCounter++,
            round: 1,
            roundName: getRoundName(1, totalRounds),
            positionInRound,
            slot1Number: s1.slotNumber,
            slot2Number: s2.slotNumber,
            team1: {
                participantId: s1.participantId || null,
                name: s1.name,
                rankingPoints: s1.rankingPoints || 0,
                seed: s1.seed || null,
                isBye: isTeam1Bye
            },
            team2: {
                participantId: s2.participantId || null,
                name: s2.name,
                rankingPoints: s2.rankingPoints || 0,
                seed: s2.seed || null,
                isBye: isTeam2Bye
            },
            isByeMatch,
            status,
            winner,
            qualifiedPlayer,
            matchId: prev?.matchId || null
        };

        r1Matches.push(matchObj);
        matches.push(matchObj);
    }
    roundsMap.set(1, r1Matches);

    // Subsequent rounds (Round 2 .. Final)
    for (let round = 2; round <= totalRounds; round++) {
        const prevRoundMatches = roundsMap.get(round - 1) || [];
        const matchCount = prevRoundMatches.length / 2;
        const currRoundMatches = [];

        for (let i = 0; i < matchCount; i++) {
            const feeder1 = prevRoundMatches[i * 2];
            const feeder2 = prevRoundMatches[i * 2 + 1];
            const positionInRound = i + 1;
            const key = `${round}::${positionInRound}`;
            const prev = existingMatchesByKey.get(key);

            // Auto-populate Round 2+ sides from BYE qualifiers or completed feeder winners
            const side1 = feeder1?.qualifiedPlayer?.name
                ? {
                    participantId: feeder1.qualifiedPlayer.participantId || null,
                    name: feeder1.qualifiedPlayer.name,
                    isBye: false
                }
                : { participantId: null, name: 'TBD', isBye: false };

            const side2 = feeder2?.qualifiedPlayer?.name
                ? {
                    participantId: feeder2.qualifiedPlayer.participantId || null,
                    name: feeder2.qualifiedPlayer.name,
                    isBye: false
                }
                : { participantId: null, name: 'TBD', isBye: false };

            const preserveStatus =
                prev &&
                prev.team1?.name === side1.name &&
                prev.team2?.name === side2.name &&
                side1.name !== 'TBD' &&
                side2.name !== 'TBD';

            const matchObj = {
                matchNumber: matchCounter++,
                round,
                roundName: getRoundName(round, totalRounds),
                positionInRound,
                slot1Number: null,
                slot2Number: null,
                team1: side1,
                team2: side2,
                isByeMatch: false,
                status: preserveStatus ? prev.status : 'pending',
                winner: preserveStatus ? prev.winner : null,
                qualifiedPlayer: preserveStatus
                    ? (prev.qualifiedPlayer || { participantId: null, name: null })
                    : { participantId: null, name: null },
                matchId: prev?.matchId || null
            };

            currRoundMatches.push(matchObj);
            matches.push(matchObj);
        }
        roundsMap.set(round, currRoundMatches);
    }

    const playerCount = slots.filter((s) => !s.isBye).length;
    const byeCount = slots.filter((s) => s.isBye).length;

    return {
        bracketSize,
        totalRounds,
        playerCount,
        byeCount,
        slots,
        matches
    };
}

/**
 * Seed participants by combined ranking points (highest first) when `seedByPoints` is true.
 * Assigns 1-based seed numbers to participants with > 0 points (or all participants when seeded).
 */
export function sortParticipantsByRankingPoints(participants = [], seedByPoints = true) {
    const list = participants.map((p, idx) => ({
        ...p,
        rankingPoints: Number(p.rankingPoints) || 0,
        _origIdx: idx
    }));

    if (seedByPoints) {
        list.sort((a, b) => b.rankingPoints - a.rankingPoints || a._origIdx - b._origIdx);
    }

    return list.map((p, idx) => ({
        participantId: p.participantId ? String(p.participantId) : null,
        name: p.name,
        rankingPoints: p.rankingPoints,
        seed: seedByPoints && p.rankingPoints > 0 ? idx + 1 : null
    }));
}

/**
 * Generate a fresh Knockout Draw with bottom-to-top BYE allocation.
 * @param {Array<{ participantId?: string, name: string, rankingPoints?: number, seed?: number | null }>} participants
 * @param {{ seedByPoints?: boolean }} [options]
 */
export function generateKnockoutDraw(participants, options = {}) {
    if (!Array.isArray(participants) || participants.length < 2) {
        throw new Error('At least 2 players/teams are required to generate a knockout draw.');
    }

    const ordered = options.seedByPoints
        ? sortParticipantsByRankingPoints(participants, true)
        : participants.map((p) => ({
            participantId: p.participantId ? String(p.participantId) : null,
            name: p.name,
            rankingPoints: Number(p.rankingPoints) || 0,
            seed: p.seed || null
        }));

    const n = ordered.length;
    const bracketSize = nextPowerOfTwo(n);
    const byeCount = bracketSize - n;
    const totalR1Matches = bracketSize / 2;
    const fullMatchCount = totalR1Matches - byeCount; // Matches with 2 real players

    const slots = [];
    let pIdx = 0;

    // 1. Top matches: full player vs player pairs
    for (let m = 0; m < fullMatchCount; m++) {
        const p1 = ordered[pIdx++];
        const p2 = ordered[pIdx++];
        slots.push({
            slotNumber: slots.length + 1,
            participantId: p1.participantId ? String(p1.participantId) : null,
            name: p1.name.trim(),
            rankingPoints: p1.rankingPoints || 0,
            seed: p1.seed || null,
            isBye: false,
            byeOrder: null
        });
        slots.push({
            slotNumber: slots.length + 1,
            participantId: p2.participantId ? String(p2.participantId) : null,
            name: p2.name.trim(),
            rankingPoints: p2.rankingPoints || 0,
            seed: p2.seed || null,
            isBye: false,
            byeOrder: null
        });
    }

    // 2. Bottom matches: 1 player + 1 BYE each (BYE #1 .. BYE #B from top of BYE zone to bottom)
    //    BYE #B sits at the very last bracket slot (bracketSize) and is replaced FIRST when a new player joins.
    for (let b = 0; b < byeCount; b++) {
        const p = ordered[pIdx++];
        slots.push({
            slotNumber: slots.length + 1,
            participantId: p.participantId ? String(p.participantId) : null,
            name: p.name.trim(),
            rankingPoints: p.rankingPoints || 0,
            seed: p.seed || null,
            isBye: false,
            byeOrder: null
        });
        slots.push({
            slotNumber: slots.length + 1,
            participantId: null,
            name: 'BYE',
            rankingPoints: 0,
            seed: null,
            isBye: true,
            byeOrder: b + 1 // 1..byeCount; highest byeOrder is bottom-most
        });
    }

    return buildBracketFromSlots(slots);
}

/**
 * Find the last (bottom-most) available BYE slot in a draw.
 * Returns { slotIndex, slot, matchIndex, opponentSlot } or null if no BYEs remain.
 */
export function findLastAvailableBye(slots = []) {
    for (let i = slots.length - 1; i >= 0; i--) {
        if (slots[i]?.isBye) {
            const matchIndex = Math.floor(i / 2);
            const opponentIndex = i % 2 === 0 ? i + 1 : i - 1;
            return {
                slotIndex: i,
                slot: slots[i],
                matchNumber: matchIndex + 1,
                opponentSlot: slots[opponentIndex] || null
            };
        }
    }
    return null;
}

/**
 * Insert a newly registered player into the LAST available BYE slot (bottom-to-top)
 * WITHOUT altering any existing player's bracket position.
 */
export function insertPlayerIntoLastBye(draw, newParticipant) {
    if (!draw || !Array.isArray(draw.slots) || draw.slots.length < 2) {
        throw new Error('Invalid knockout draw.');
    }
    if (!newParticipant?.name?.trim()) {
        throw new Error('New player/team name is required.');
    }

    // Prevent duplicate participant
    const newId = newParticipant.participantId ? String(newParticipant.participantId) : null;
    const newNameNorm = newParticipant.name.trim().toLowerCase();
    const alreadyInDraw = draw.slots.some(
        (s) => !s.isBye && ((newId && s.participantId === newId) || s.name.trim().toLowerCase() === newNameNorm)
    );
    if (alreadyInDraw) {
        throw new Error(`${newParticipant.name.trim()} is already in this knockout draw.`);
    }

    const lastBye = findLastAvailableBye(draw.slots);
    if (!lastBye) {
        throw new Error(
            `All BYEs in this ${draw.bracketSize}-slot bracket are already filled. Regenerate the draw to expand to ${draw.bracketSize * 2} slots.`
        );
    }

    // Clone slots and replace ONLY the last BYE slot
    const updatedSlots = draw.slots.map((s, idx) => {
        if (idx === lastBye.slotIndex) {
            return {
                slotNumber: s.slotNumber,
                participantId: newId,
                name: newParticipant.name.trim(),
                rankingPoints: Number(newParticipant.rankingPoints) || 0,
                seed: newParticipant.seed || null,
                isBye: false,
                byeOrder: null
            };
        }
        return {
            slotNumber: s.slotNumber,
            participantId: s.participantId || null,
            name: s.name,
            rankingPoints: s.rankingPoints || 0,
            seed: s.seed || null,
            isBye: Boolean(s.isBye),
            byeOrder: s.byeOrder ?? null
        };
    });

    // Preserve unaffected matches
    const existingMap = new Map();
    for (const m of draw.matches || []) {
        existingMap.set(`${m.round}::${m.positionInRound}`, m);
    }

    const rebuilt = buildBracketFromSlots(updatedSlots, existingMap);

    return {
        drawData: rebuilt,
        replacedSlotNumber: lastBye.slot.slotNumber,
        replacedByeOrder: lastBye.slot.byeOrder,
        matchNumber: lastBye.matchNumber,
        opponentName: lastBye.opponentSlot?.name || 'TBD'
    };
}

/**
 * Swap two Round 1 slots (1-based slot numbers) for manual admin adjustment.
 */
export function swapDrawSlots(draw, slotNumberA, slotNumberB) {
    if (!draw || !Array.isArray(draw.slots)) {
        throw new Error('Invalid knockout draw.');
    }
    const idxA = draw.slots.findIndex((s) => s.slotNumber === Number(slotNumberA));
    const idxB = draw.slots.findIndex((s) => s.slotNumber === Number(slotNumberB));

    if (idxA === -1 || idxB === -1) {
        throw new Error('Invalid slot numbers selected.');
    }
    if (idxA === idxB) {
        throw new Error('Please choose two different slots to swap.');
    }

    const updatedSlots = draw.slots.map((s) => ({
        slotNumber: s.slotNumber,
        participantId: s.participantId || null,
        name: s.name,
        rankingPoints: s.rankingPoints || 0,
        seed: s.seed || null,
        isBye: Boolean(s.isBye),
        byeOrder: s.byeOrder ?? null
    }));

    // Swap contents while keeping slotNumber fixed
    const temp = {
        participantId: updatedSlots[idxA].participantId,
        name: updatedSlots[idxA].name,
        rankingPoints: updatedSlots[idxA].rankingPoints,
        seed: updatedSlots[idxA].seed,
        isBye: updatedSlots[idxA].isBye,
        byeOrder: updatedSlots[idxA].byeOrder
    };

    updatedSlots[idxA] = {
        ...updatedSlots[idxA],
        participantId: updatedSlots[idxB].participantId,
        name: updatedSlots[idxB].name,
        rankingPoints: updatedSlots[idxB].rankingPoints,
        seed: updatedSlots[idxB].seed,
        isBye: updatedSlots[idxB].isBye,
        byeOrder: updatedSlots[idxB].byeOrder
    };

    updatedSlots[idxB] = {
        ...updatedSlots[idxB],
        ...temp
    };

    // Guard: never allow BYE vs BYE in the same Round 1 match
    for (let i = 0; i < updatedSlots.length; i += 2) {
        if (updatedSlots[i].isBye && updatedSlots[i + 1].isBye) {
            throw new Error('Cannot place two BYEs in the same Round 1 match.');
        }
    }

    const existingMap = new Map();
    for (const m of draw.matches || []) {
        existingMap.set(`${m.round}::${m.positionInRound}`, m);
    }

    return buildBracketFromSlots(updatedSlots, existingMap);
}
