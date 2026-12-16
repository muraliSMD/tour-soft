import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Match from '@/models/Match';
import Tournament from '@/models/Tournament';
import { protect } from '@/lib/auth';
import { resolveTenantContext, assertTenantAccess, TenantError } from '@/lib/tenant';
import { emitLiveUpdate } from '@/lib/liveEvents';
import { startOrResumeTimer, pauseTimer } from '@/lib/matchTimer';

// PUT /api/matches/[id]/undo - Undo the last scored point
export async function PUT(req, { params }) {
    try {
        const user = await protect(req);
        await connectDB();

        const tenantCtx = await resolveTenantContext(req, user, { required: user.role !== 'owner' });
        const { id } = await params;

        const match = await Match.findById(id);
        assertTenantAccess(match, tenantCtx);

        // Verify referee assignment (unless owner/admin)
        if (user.role === 'referee' && match.referee?.toString() !== user.id) {
            return NextResponse.json({ message: 'You are not assigned to this match' }, { status: 403 });
        }
        if (!['owner', 'admin', 'referee'].includes(user.role)) {
            return NextResponse.json({ message: 'Not authorized to score this match' }, { status: 403 });
        }

        if (!match.scoreHistory || match.scoreHistory.length === 0) {
            return NextResponse.json({ message: 'No points to undo' }, { status: 400 });
        }

        const lastPoint = match.scoreHistory.pop();
        if (lastPoint.team === 'team1' && match.team1.score > 0) {
            match.team1.score -= 1;
        } else if (lastPoint.team === 'team2' && match.team2.score > 0) {
            match.team2.score -= 1;
        }

        // If match was completed, reopen it to in-progress & resume timer
        if (match.status === 'completed') {
            match.status = 'in-progress';
            match.winner = null;
            startOrResumeTimer(match, new Date());
            if (match.group === 'Final') {
                await Tournament.updateOne({ _id: match.tournament }, { $set: { status: 'Active' } });
            }
        } else if (match.team1.score === 0 && match.team2.score === 0) {
            match.status = 'pending';
            pauseTimer(match, new Date());
        }

        await match.save();
        const populatedMatch = await Match.findById(match._id)
            .populate('referee', 'name email')
            .populate('tournament', 'title');

        emitLiveUpdate({
            type: 'score-undo',
            tournamentId: match.tournament,
            matchId: match._id
        });

        return NextResponse.json(populatedMatch);
    } catch (error) {
        console.error('Error undoing score:', error);
        const status = error instanceof TenantError ? error.status : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
