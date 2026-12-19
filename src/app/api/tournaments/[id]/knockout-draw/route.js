import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Tournament from '@/models/Tournament';
import Registration from '@/models/Registration';
import Match from '@/models/Match';
import KnockoutDraw from '@/models/KnockoutDraw';
import { protect, requireAdmin } from '@/lib/auth';
import { resolveTenantContext, assertTenantAccess, TenantError } from '@/lib/tenant';
import { emitLiveUpdate } from '@/lib/liveEvents';
import { findTournamentByIdOrSlug } from '@/lib/tournamentSlug';
import { getAcademyCourtCount, allocateCourtNumber } from '@/lib/courts';
import {
    generateKnockoutDraw,
    insertPlayerIntoLastBye,
    swapDrawSlots,
    findLastAvailableBye
} from '@/lib/knockoutDraw';
import { computeGlobalPlayerRankings, calculateCombinedPairPoints } from '@/lib/playerRanking';

/**
 * Sync live Match collection statuses/scores onto a draw's matches array
 * so the Knockout Draw UI always reflects real-time match progress.
 */
async function hydrateDrawWithLiveMatches(drawDoc) {
    if (!drawDoc) return { draw: null, hasStartedMatches: false, liveMatchMap: new Map() };
    const draw = typeof drawDoc.toObject === 'function' ? drawDoc.toObject() : { ...drawDoc };

    const matchIds = (draw.matches || []).map((m) => m.matchId).filter(Boolean);
    const liveMatches = matchIds.length > 0
        ? await Match.find({ _id: { $in: matchIds } }).lean()
        : [];

    const liveMatchMap = new Map(liveMatches.map((m) => [String(m._id), m]));
    let hasStartedMatches = false;

    const hydratedMatches = (draw.matches || []).map((m) => {
        const live = m.matchId ? liveMatchMap.get(String(m.matchId)) : null;
        if (!live) return m;

        if (!live.isBye && (live.status === 'in-progress' || live.status === 'completed')) {
            hasStartedMatches = true;
        }

        const qualifiedPlayer = live.status === 'completed' && live.winner
            ? {
                participantId: live.winner === 'team1' ? m.team1?.participantId || null : m.team2?.participantId || null,
                name: live.winner === 'team1' ? live.team1?.name : live.team2?.name
            }
            : m.qualifiedPlayer;

        return {
            ...m,
            status: live.isBye ? 'bye' : live.status,
            winner: live.winner,
            team1Score: live.team1?.score ?? 0,
            team2Score: live.team2?.score ?? 0,
            qualifiedPlayer
        };
    });

    return {
        draw: { ...draw, matches: hydratedMatches },
        hasStartedMatches,
        liveMatchMap
    };
}

/**
 * Check if any match affected by a given 1-based Round 1 slot number has already started.
 */
function isSlotAffectedMatchStarted(draw, slotNumber, liveMatchMap) {
    const r1Pos = Math.ceil(slotNumber / 2);
    const r2Pos = Math.ceil(r1Pos / 2);

    for (const m of draw.matches || []) {
        const isAffectedR1 = m.round === 1 && m.positionInRound === r1Pos;
        const isAffectedR2 = m.round === 2 && m.positionInRound === r2Pos;
        if (!isAffectedR1 && !isAffectedR2) continue;

        const live = m.matchId ? liveMatchMap.get(String(m.matchId)) : null;
        if (live && !live.isBye && (live.status === 'in-progress' || live.status === 'completed')) {
            return true;
        }
    }
    return false;
}

/**
 * Persist all draw matches into the MongoDB Match collection (on publish or admin-approved revision).
 */
async function syncDrawToMatchCollection(drawDoc, tournament) {
    // Delete previous matches created for this tournament & category
    await Match.deleteMany({
        tournament: tournament._id,
        $or: [
            { drawCategory: drawDoc.category },
            { drawCategory: null }
        ]
    });

    const numberOfCourts = await getAcademyCourtCount(tournament);
    let courtSeq = 0;
    const createdDocs = [];
    for (const m of drawDoc.matches) {
        const isBye = Boolean(m.isByeMatch);
        const created = await Match.create({
            tenantId: tournament.tenantId,
            tournament: tournament._id,
            matchNumber: m.matchNumber,
            courtNumber: isBye ? null : allocateCourtNumber(courtSeq++, numberOfCourts),
            round: m.round,
            group: m.roundName,
            type: 'Knockout',
            team1: { name: m.team1?.name || 'TBD', score: 0 },
            team2: { name: m.team2?.name || 'TBD', score: 0 },
            status: m.isByeMatch ? 'completed' : 'pending',
            winner: m.isByeMatch ? m.winner : null,
            isBye: Boolean(m.isByeMatch),
            drawCategory: drawDoc.category,
            drawPosition: m.positionInRound,
            targetScore: 21
        });
        createdDocs.push(created);
    }

    // Link Match._ids back onto drawDoc.matches
    drawDoc.matches = drawDoc.matches.map((m, idx) => ({
        ...m.toObject ? m.toObject() : m,
        matchId: createdDocs[idx]?._id || null
    }));
}

// GET /api/tournaments/[id]/knockout-draw?category=...
export async function GET(req, { params }) {
    try {
        const user = await protect(req);
        await connectDB();

        const tenantCtx = await resolveTenantContext(req, user, { required: false });
        const { id: rawId } = await params;

        const tournamentDoc = await findTournamentByIdOrSlug(Tournament, rawId);
        if (!tournamentDoc) {
            return NextResponse.json({ message: 'Tournament not found' }, { status: 404 });
        }
        const tournament = tournamentDoc.toObject();
        const id = String(tournament._id);
        if (user.role === 'admin') {
            assertTenantAccess(tournament, tenantCtx);
        }

        const { searchParams } = new URL(req.url);
        const requestedCategory = searchParams.get('category')?.trim() || tournament.event || "Men's Singles";

        const [registrations, allDraws, globalRankings] = await Promise.all([
            Registration.find({
                tournament: id,
                status: { $ne: 'rejected' }
            })
                .sort({ createdAt: 1 })
                .lean(),
            KnockoutDraw.find({ tournament: id }).sort({ updatedAt: -1 }).lean(),
            computeGlobalPlayerRankings()
        ]);

        // Enrich every registration with its combined team/pair ranking points for this event
        const enrichedRegistrations = registrations.map((reg) => {
            const members = Array.isArray(reg.teamMembers) && reg.teamMembers.length > 0
                ? reg.teamMembers.map((m, idx) => ({
                    ...m,
                    userId: idx === 0 ? reg.user : null
                }))
                : [{ name: reg.teamName, userId: reg.user || null }];

            const { totalPoints, memberBreakdown } = calculateCombinedPairPoints(
                members,
                globalRankings.lookupMaps
            );
            return {
                ...reg,
                rankingPoints: totalPoints,
                memberPointsBreakdown: memberBreakdown
            };
        });

        const rawDraw = allDraws.find((d) => d.category === requestedCategory) || null;
        const { draw, hasStartedMatches } = await hydrateDrawWithLiveMatches(rawDraw);
        const nextByeInfo = draw ? findLastAvailableBye(draw.slots) : null;

        return NextResponse.json({
            tournament: {
                _id: tournament._id,
                title: tournament.title,
                game: tournament.game,
                event: tournament.event,
                format: tournament.format,
                status: tournament.status
            },
            category: requestedCategory,
            registrations: enrichedRegistrations,
            availableCategories: allDraws.map((d) => ({
                category: d.category,
                status: d.status,
                playerCount: d.playerCount,
                byeCount: d.byeCount,
                bracketSize: d.bracketSize
            })),
            draw,
            nextByeInfo,
            hasStartedMatches
        });
    } catch (error) {
        console.error('Error fetching knockout draw:', error);
        const status = error instanceof TenantError
            ? error.status
            : error.message?.includes('Not authorized') ? 401 : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}

// POST /api/tournaments/[id]/knockout-draw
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

        const body = await req.json();
        const action = body?.action;
        const category = (body?.category || tournament.event || "Men's Singles").trim();
        const adminApproved = Boolean(body?.adminApproved);

        const existingDraw = await KnockoutDraw.findOne({ tournament: id, category });

        // ------------------------------------------------------------------
        // ACTION 1: GENERATE (or Regenerate) KNOCKOUT DRAW
        // ------------------------------------------------------------------
        if (action === 'generate') {
            const participants = Array.isArray(body?.participants) ? body.participants : [];
            const seedByPoints = body?.seedByPoints !== false;
            if (participants.length < 2) {
                return NextResponse.json(
                    { message: 'Select at least 2 registered players/teams to generate a knockout draw.' },
                    { status: 400 }
                );
            }

            if (existingDraw && existingDraw.status === 'published') {
                const { hasStartedMatches } = await hydrateDrawWithLiveMatches(existingDraw);
                if (hasStartedMatches) {
                    return NextResponse.json(
                        { message: 'Cannot regenerate draw because one or more matches have already started or completed.' },
                        { status: 400 }
                    );
                }
                if (!adminApproved) {
                    return NextResponse.json(
                        {
                            requiresAdminApproval: true,
                            message: 'This draw is already published. Admin approval is required to regenerate it.'
                        },
                        { status: 409 }
                    );
                }
            }

            // Compute live combined ranking points for every participant/pair so seeding is always accurate
            const [regs, globalRankings] = await Promise.all([
                Registration.find({ tournament: id, status: { $ne: 'rejected' } }).lean(),
                computeGlobalPlayerRankings()
            ]);
            const regById = new Map(regs.map((r) => [String(r._id), r]));

            const enrichedParticipants = participants.map((p) => {
                const reg = p.participantId ? regById.get(String(p.participantId)) : null;
                const members = reg && Array.isArray(reg.teamMembers) && reg.teamMembers.length > 0
                    ? reg.teamMembers.map((m, idx) => ({ ...m, userId: idx === 0 ? reg.user : null }))
                    : [{ name: p.name, userId: reg?.user || null }];
                const { totalPoints } = calculateCombinedPairPoints(members, globalRankings.lookupMaps);
                return {
                    ...p,
                    rankingPoints: totalPoints
                };
            });

            const generated = generateKnockoutDraw(enrichedParticipants, { seedByPoints });

            const revisionEntry = {
                action: existingDraw ? 'regenerate' : 'generate',
                summary: `Generated ${generated.bracketSize}-slot knockout draw (${generated.playerCount} players, ${generated.byeCount} BYEs bottom-to-top${seedByPoints ? ', seeded by ranking points' : ''}).`,
                approvedBy: user._id,
                approvedByName: user.name || 'Admin',
                timestamp: new Date()
            };

            let saved;
            if (existingDraw) {
                existingDraw.status = 'draft';
                existingDraw.bracketSize = generated.bracketSize;
                existingDraw.totalRounds = generated.totalRounds;
                existingDraw.playerCount = generated.playerCount;
                existingDraw.byeCount = generated.byeCount;
                existingDraw.slots = generated.slots;
                existingDraw.matches = generated.matches;
                existingDraw.publishedAt = null;
                existingDraw.revisionHistory.push(revisionEntry);
                saved = await existingDraw.save();
            } else {
                saved = await KnockoutDraw.create({
                    tenantId: tournament.tenantId,
                    tournament: tournament._id,
                    category,
                    status: 'draft',
                    ...generated,
                    revisionHistory: [revisionEntry]
                });
            }

            const { draw, hasStartedMatches } = await hydrateDrawWithLiveMatches(saved);
            return NextResponse.json({
                message: `Generated ${generated.bracketSize}-slot draw with ${generated.byeCount} BYE(s) allocated bottom-to-top.`,
                draw,
                nextByeInfo: findLastAvailableBye(draw.slots),
                hasStartedMatches
            }, { status: 201 });
        }

        // All other actions require an existing draw
        if (!existingDraw) {
            return NextResponse.json(
                { message: 'No knockout draw exists for this category yet. Generate a draw first.' },
                { status: 404 }
            );
        }

        const { liveMatchMap, hasStartedMatches } = await hydrateDrawWithLiveMatches(existingDraw);

        // ------------------------------------------------------------------
        // ACTION 2: DYNAMICALLY ADD PLAYER INTO LAST AVAILABLE BYE
        // ------------------------------------------------------------------
        if (action === 'add-player') {
            const participant = body?.participant;
            if (!participant?.name?.trim()) {
                return NextResponse.json({ message: 'Player/team name is required.' }, { status: 400 });
            }

            const lastBye = findLastAvailableBye(existingDraw.slots);
            if (!lastBye) {
                return NextResponse.json(
                    {
                        message: `All BYEs in this ${existingDraw.bracketSize}-slot draw are filled. Regenerate the draw to expand to ${existingDraw.bracketSize * 2} slots.`
                    },
                    { status: 400 }
                );
            }

            if (existingDraw.status === 'published') {
                if (isSlotAffectedMatchStarted(existingDraw, lastBye.slot.slotNumber, liveMatchMap)) {
                    return NextResponse.json(
                        {
                            message: `Cannot replace BYE #${lastBye.slot.byeOrder} (Match #${lastBye.matchNumber}) because the affected match or Round 2 match has already started.`
                        },
                        { status: 400 }
                    );
                }
                if (!adminApproved) {
                    return NextResponse.json(
                        {
                            requiresAdminApproval: true,
                            message: `Draw is published. Admin approval is required to insert "${participant.name.trim()}" into BYE #${lastBye.slot.byeOrder} (Match #${lastBye.matchNumber} vs ${lastBye.opponentSlot?.name || 'TBD'}).`
                        },
                        { status: 409 }
                    );
                }
            }

            const result = insertPlayerIntoLastBye(existingDraw, participant);
            existingDraw.playerCount = result.drawData.playerCount;
            existingDraw.byeCount = result.drawData.byeCount;
            existingDraw.slots = result.drawData.slots;
            existingDraw.matches = result.drawData.matches;
            existingDraw.revisionHistory.push({
                action: 'replace-bye',
                summary: `Inserted ${participant.name.trim()} into BYE #${result.replacedByeOrder} (Slot #${result.replacedSlotNumber}, Match #${result.matchNumber} vs ${result.opponentName}). Existing positions unchanged.`,
                approvedBy: user._id,
                approvedByName: user.name || 'Admin',
                timestamp: new Date()
            });

            // If published (and admin approved), update the affected live Match documents in MongoDB
            if (existingDraw.status === 'published') {
                const r1Match = existingDraw.matches.find(
                    (m) => m.round === 1 && m.positionInRound === result.matchNumber
                );
                if (r1Match?.matchId) {
                    await Match.findByIdAndUpdate(r1Match.matchId, {
                        team1: { name: r1Match.team1.name, score: 0 },
                        team2: { name: r1Match.team2.name, score: 0 },
                        isBye: false,
                        status: 'pending',
                        winner: null
                    });
                }
                const r2Pos = Math.ceil(result.matchNumber / 2);
                const r2Match = existingDraw.matches.find(
                    (m) => m.round === 2 && m.positionInRound === r2Pos
                );
                if (r2Match?.matchId) {
                    await Match.findByIdAndUpdate(r2Match.matchId, {
                        team1: { name: r2Match.team1.name, score: 0 },
                        team2: { name: r2Match.team2.name, score: 0 }
                    });
                }
                emitLiveUpdate({ type: 'bracket_updated', tournamentId: String(tournament._id) });
            }

            await existingDraw.save();
            const hydrated = await hydrateDrawWithLiveMatches(existingDraw);

            return NextResponse.json({
                message: `${participant.name.trim()} replaced BYE #${result.replacedByeOrder} in Match #${result.matchNumber} and will play against ${result.opponentName}.`,
                draw: hydrated.draw,
                nextByeInfo: findLastAvailableBye(hydrated.draw.slots),
                hasStartedMatches: hydrated.hasStartedMatches
            });
        }

        // ------------------------------------------------------------------
        // ACTION 3: MANUAL ADMIN SLOT SWAP
        // ------------------------------------------------------------------
        if (action === 'swap-slots') {
            const { slotNumberA, slotNumberB } = body;

            if (existingDraw.status === 'published') {
                if (
                    isSlotAffectedMatchStarted(existingDraw, Number(slotNumberA), liveMatchMap) ||
                    isSlotAffectedMatchStarted(existingDraw, Number(slotNumberB), liveMatchMap)
                ) {
                    return NextResponse.json(
                        { message: 'Cannot swap these slots because one of the affected matches has already started.' },
                        { status: 400 }
                    );
                }
                if (!adminApproved) {
                    return NextResponse.json(
                        {
                            requiresAdminApproval: true,
                            message: `Draw is published. Admin approval is required to swap Slot #${slotNumberA} and Slot #${slotNumberB}.`
                        },
                        { status: 409 }
                    );
                }
            }

            const rebuilt = swapDrawSlots(existingDraw, slotNumberA, slotNumberB);
            existingDraw.slots = rebuilt.slots;
            existingDraw.matches = rebuilt.matches;
            existingDraw.revisionHistory.push({
                action: 'swap-slots',
                summary: `Manually swapped Bracket Slot #${slotNumberA} with Slot #${slotNumberB}.`,
                approvedBy: user._id,
                approvedByName: user.name || 'Admin',
                timestamp: new Date()
            });

            if (existingDraw.status === 'published') {
                // Update affected Round 1 & Round 2 Match documents
                const affectedR1 = new Set([Math.ceil(Number(slotNumberA) / 2), Math.ceil(Number(slotNumberB) / 2)]);
                const affectedR2 = new Set([...affectedR1].map((p) => Math.ceil(p / 2)));

                for (const m of existingDraw.matches) {
                    if (!m.matchId) continue;
                    if ((m.round === 1 && affectedR1.has(m.positionInRound)) || (m.round === 2 && affectedR2.has(m.positionInRound))) {
                        await Match.findByIdAndUpdate(m.matchId, {
                            team1: { name: m.team1.name, score: 0 },
                            team2: { name: m.team2.name, score: 0 },
                            isBye: Boolean(m.isByeMatch),
                            status: m.isByeMatch ? 'completed' : 'pending',
                            winner: m.isByeMatch ? m.winner : null
                        });
                    }
                }
                emitLiveUpdate({ type: 'bracket_updated', tournamentId: String(tournament._id) });
            }

            await existingDraw.save();
            const hydrated = await hydrateDrawWithLiveMatches(existingDraw);

            return NextResponse.json({
                message: `Swapped Slot #${slotNumberA} and Slot #${slotNumberB}.`,
                draw: hydrated.draw,
                nextByeInfo: findLastAvailableBye(hydrated.draw.slots),
                hasStartedMatches: hydrated.hasStartedMatches
            });
        }

        // ------------------------------------------------------------------
        // ACTION 4: PUBLISH DRAW (Lock & Create Live Matches)
        // ------------------------------------------------------------------
        if (action === 'publish') {
            if (existingDraw.status === 'published') {
                return NextResponse.json({ message: 'Draw is already published.' }, { status: 400 });
            }

            await syncDrawToMatchCollection(existingDraw, tournament);
            existingDraw.status = 'published';
            existingDraw.publishedAt = new Date();
            existingDraw.publishedBy = user._id;
            existingDraw.revisionHistory.push({
                action: 'publish',
                summary: `Published ${existingDraw.bracketSize}-slot draw (${existingDraw.playerCount} players, ${existingDraw.byeCount} BYEs) to live matches.`,
                approvedBy: user._id,
                approvedByName: user.name || 'Admin',
                timestamp: new Date()
            });
            await existingDraw.save();

            if (tournament.status === 'Draft') {
                tournament.status = 'Active';
                await tournament.save();
            }

            emitLiveUpdate({ type: 'tournament_started', tournamentId: String(tournament._id) });

            const hydrated = await hydrateDrawWithLiveMatches(existingDraw);
            return NextResponse.json({
                message: 'Knockout draw published! Live matches have been created and automatic modifications are now locked.',
                draw: hydrated.draw,
                nextByeInfo: findLastAvailableBye(hydrated.draw.slots),
                hasStartedMatches: hydrated.hasStartedMatches
            });
        }

        // ------------------------------------------------------------------
        // ACTION 5: UNPUBLISH (Revert to Draft with Admin Approval)
        // ------------------------------------------------------------------
        if (action === 'unpublish') {
            if (hasStartedMatches) {
                return NextResponse.json(
                    { message: 'Cannot unpublish draw because one or more matches have already started.' },
                    { status: 400 }
                );
            }
            if (!adminApproved) {
                return NextResponse.json(
                    {
                        requiresAdminApproval: true,
                        message: 'Admin approval is required to unlock and revert this published draw to Draft.'
                    },
                    { status: 409 }
                );
            }

            existingDraw.status = 'draft';
            existingDraw.publishedAt = null;
            existingDraw.revisionHistory.push({
                action: 'unpublish',
                summary: 'Unlocked draw back to Draft mode for admin edits.',
                approvedBy: user._id,
                approvedByName: user.name || 'Admin',
                timestamp: new Date()
            });
            await existingDraw.save();

            const hydrated = await hydrateDrawWithLiveMatches(existingDraw);
            return NextResponse.json({
                message: 'Draw unlocked back to Draft mode.',
                draw: hydrated.draw,
                nextByeInfo: findLastAvailableBye(hydrated.draw.slots),
                hasStartedMatches: hydrated.hasStartedMatches
            });
        }

        return NextResponse.json({ message: 'Unsupported action' }, { status: 400 });
    } catch (error) {
        console.error('Error updating knockout draw:', error);
        const status = error instanceof TenantError
            ? error.status
            : error.message?.includes('Not authorized') ? 401
            : error.message?.includes('Access denied') ? 403
            : 400;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
