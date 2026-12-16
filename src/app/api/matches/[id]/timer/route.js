import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Match from '@/models/Match';
import { protect } from '@/lib/auth';
import { resolveTenantContext, assertTenantAccess, TenantError } from '@/lib/tenant';
import { startOrResumeTimer, pauseTimer } from '@/lib/matchTimer';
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

        if (!['start', 'pause', 'resume'].includes(action)) {
            return NextResponse.json({ message: 'Invalid timer action (expected start, pause, or resume)' }, { status: 400 });
        }

        const now = new Date();
        if (action === 'start' || action === 'resume') {
            if (match.status === 'pending') {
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
