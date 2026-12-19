import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Match from '@/models/Match';
import Registration from '@/models/Registration';
import Tournament from '@/models/Tournament';
import Academy from '@/models/Academy';
import { protect } from '@/lib/auth';
import { resolveTenantContext, withTenantFilter, TenantError } from '@/lib/tenant';
import { ensureTournamentSlugs } from '@/lib/tournamentSlug';
import { autoPauseStaleMatches } from '@/lib/autoPauseMatches';
import '@/models/User';

// GET /api/matches/live
// Tenant-scoped Live TV feed for the Academy Admin Dashboard.
// Strictly returns ONLY `in-progress` matches belonging to the active academy tenant.
export async function GET(req) {
    try {
        const user = await protect(req);
        if (!['owner', 'admin', 'referee'].includes(user.role)) {
            return NextResponse.json(
                { message: 'Not authorized to access Academy Live TV feed' },
                { status: 403 }
            );
        }

        await connectDB();

        const tenantCtx = await resolveTenantContext(req, user, {
            required: user.role !== 'owner'
        });

        const matchFilter = withTenantFilter(tenantCtx.tenantId, {
            status: 'in-progress',
            isBye: { $ne: true }
        });

        const inProgressMatches = await Match.find(matchFilter)
            .select(
                'tenantId tournament referee matchNumber courtNumber team1 team2 targetScore status winner round group type scoreHistory startedAt endedAt elapsedSeconds timerRunning timerStartedAt autoPaused autoPausedAt updatedAt'
            )
            .populate({
                path: 'tournament',
                select: 'title slug game format event ageCategory eligibilityCategory status academy tenantId',
                populate: { path: 'academy', select: 'name slug location logo tenantId' }
            })
            .populate('referee', 'name')
            .sort({ timerRunning: -1, updatedAt: -1 })
            .limit(24)
            .lean();

        await autoPauseStaleMatches(inProgressMatches);

        const tournamentsToEnsure = inProgressMatches
            .map((m) => m.tournament)
            .filter(Boolean);
        await ensureTournamentSlugs(Tournament, tournamentsToEnsure);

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

        let academyName = tenantCtx.academy?.name || '';
        if (!academyName && tenantCtx.tenantId) {
            const acc = await Academy.findOne({ tenantId: tenantCtx.tenantId }).select('name').lean();
            academyName = acc?.name || '';
        }

        return NextResponse.json({
            updatedAt: new Date().toISOString(),
            tenantId: tenantCtx.tenantId || null,
            academyName,
            liveBroadcastMatches
        });
    } catch (error) {
        console.error('Error fetching academy live TV matches:', error);
        const status = error instanceof TenantError
            ? error.status
            : error.message?.includes('Not authorized')
                ? 401
                : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
