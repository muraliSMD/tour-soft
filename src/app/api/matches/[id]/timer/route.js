import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Match from '@/models/Match';
import { protect } from '@/lib/auth';
import { resolveTenantContext, assertTenantAccess, TenantError } from '@/lib/tenant';
import { startOrResumeTimer, pauseTimer } from '@/lib/matchTimer';
import { autoPauseStaleMatches } from '@/lib/autoPauseMatches';
import { emitLiveUpdate } from '@/lib/liveEvents';

// Ensure models are registered
import '@/models/Tournament';
import '@/models/User';

// PUT /api/matches/[id]/timer - Start, Pause, or Resume match timer
export async function PUT(req, { params }) {
    try {
        const user = await protect(req);
        await connectDB();

        const tenantCtx = await resolveTenantContext(req, user, { required: user.role !== 'owner' });
        const { id } = await params;

        const match = await Match.findById(id);
        assertTenantAccess(match, tenantCtx);

        if (!['owner', 'admin', 'referee'].includes(user.role)) {
            return NextResponse.json({ message: 'Not authorized to control match timer' }, { status: 403 });
        }
        if (user.role === 'referee' && match.referee?.toString() !== user.id) {
            return NextResponse.json({ message: 'You are not assigned to this match' }, { status: 403 });
        }

        if (match.status === 'completed') {
            return NextResponse.json({ message: 'Cannot change timer on a completed match' }, { status: 400 });
        }

        const body = await req.json();
        const action = body?.action;
        const requestedTarget = body?.targetScore !== undefined ? Number(body.targetScore) : null;

        if (!['start', 'pause', 'resume'].includes(action)) {
            return NextResponse.json({ message: 'Invalid timer action (expected start, pause, or resume)' }, { status: 400 });
        }

        const now = new Date();
        await autoPauseStaleMatches(match, now);
        if (action === 'start' || action === 'resume') {
            if (match.status === 'pending') {
                if (requestedTarget !== null) {
                    if (![21, 30].includes(requestedTarget)) {
                        return NextResponse.json(
                            { message: 'Winning points must be 21 or 30' },
                            { status: 400 }
                        );
                    }
                    match.targetScore = requestedTarget;
                    match.targetScoreConfirmed = true;
                }
                if (!match.targetScoreConfirmed) {
                    return NextResponse.json(
                        { message: 'Please select winning points (21 or 30) before starting the match timer' },
                        { status: 400 }
                    );
                }
                match.status = 'in-progress';
            }
            startOrResumeTimer(match, now);
        } else if (action === 'pause') {
            pauseTimer(match, now);
        }

        await match.save();

        const populatedMatch = await Match.findById(match._id)
            .populate('referee', 'name email')
            .populate('tournament', 'title');

        emitLiveUpdate({
            type: `timer-${action}`,
            tournamentId: match.tournament,
            matchId: match._id
        });

        return NextResponse.json(populatedMatch);
    } catch (error) {
        console.error('Error updating match timer:', error);
        const status = error instanceof TenantError ? error.status : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
