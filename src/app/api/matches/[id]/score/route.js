import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Match from '@/models/Match';
import Tournament from '@/models/Tournament';
import { protect } from '@/lib/auth';
import { resolveTenantContext, assertTenantAccess, TenantError } from '@/lib/tenant';
import { emitLiveUpdate } from '@/lib/liveEvents';
import { startOrResumeTimer, stopTimerOnComplete } from '@/lib/matchTimer';

export async function PUT(req, { params }) {
    try {
        const user = await protect(req);
        await connectDB();
        
        const tenantCtx = await resolveTenantContext(req, user, { required: user.role !== 'owner' });
        const { id } = await params;
        const body = await req.json();
        const { team } = body; // 'team1' or 'team2'

        const match = await Match.findById(id);
        assertTenantAccess(match, tenantCtx);

        if (match.status === 'completed') {
            return NextResponse.json({ message: 'Cannot score a completed match' }, { status: 400 });
        }

        // Verify role and referee assignment
        if (!['owner', 'admin', 'referee'].includes(user.role)) {
            return NextResponse.json({ message: 'Not authorized to score this match' }, { status: 403 });
        }
        if (user.role === 'referee' && match.referee?.toString() !== user.id) {
            return NextResponse.json({ message: 'You are not assigned to this match' }, { status: 403 });
        }

        // Update status to in-progress and ensure timer is running
        if (match.status === 'pending') {
            match.status = 'in-progress';
        }
        if (!match.timerRunning) {
            startOrResumeTimer(match, new Date());
        }

        // Increment score
        if (team === 'team1') {
            match.team1.score += 1;
        } else if (team === 'team2') {
            match.team2.score += 1;
        } else {
            return NextResponse.json({ message: 'Invalid team specified' }, { status: 400 });
        }

        // Add to score history
        match.scoreHistory.push({
            team,
            score: match[team].score,
            timestamp: new Date()
        });

        // Check if target score reached
        if (match.team1.score >= match.targetScore) {
            match.status = 'completed';
            match.winner = 'team1';
            stopTimerOnComplete(match, new Date());
        } else if (match.team2.score >= match.targetScore) {
            match.status = 'completed';
            match.winner = 'team2';
            stopTimerOnComplete(match, new Date());
        }

        await match.save();

        // Auto-complete tournament when the Final match finishes
        if (match.status === 'completed' && match.group === 'Final') {
            await Tournament.updateOne(
                { _id: match.tournament },
                { $set: { status: 'Completed' } }
            );
        }

        const populatedMatch = await Match.findById(match._id)
            .populate('referee', 'name email')
            .populate('tournament', 'title');

        emitLiveUpdate({
            type: match.status === 'completed' ? 'match-completed' : 'score',
            tournamentId: match.tournament,
            matchId: match._id
        });

        return NextResponse.json(populatedMatch);
    } catch (error) {
        console.error('Error updating score:', error);
        const status = error instanceof TenantError ? error.status : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
