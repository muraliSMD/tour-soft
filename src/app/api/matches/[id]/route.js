import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Match from '@/models/Match';
import { protect, requireAdmin } from '@/lib/auth';
import { resolveTenantContext, assertTenantAccess, TenantError } from '@/lib/tenant';
import { emitLiveUpdate } from '@/lib/liveEvents';
import { startOrResumeTimer, pauseTimer, stopTimerOnComplete } from '@/lib/matchTimer';
import { autoPauseStaleMatches } from '@/lib/autoPauseMatches';

// Ensure models are registered
import '@/models/Tournament';
import '@/models/User';

export async function GET(req, { params }) {
    try {
        const user = await protect(req);
        await connectDB();
        
        const tenantCtx = await resolveTenantContext(req, user, { required: user.role === 'admin' || user.role === 'referee' });
        const { id } = await params;
        
        const match = await Match.findById(id)
            .populate('referee', 'name email')
            .populate('tournament', 'title game');

        if (!match) {
            return NextResponse.json({ message: 'Match not found' }, { status: 404 });
        }

        if (user.role === 'admin' || user.role === 'referee' || (user.role === 'owner' && tenantCtx.tenantId)) {
            assertTenantAccess(match, tenantCtx);
        }

        await autoPauseStaleMatches(match);
        return NextResponse.json(match);
    } catch (error) {
        console.error('Error fetching match:', error);
        const status = error instanceof TenantError ? error.status : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}

export async function PUT(req, { params }) {
    try {
        const user = await protect(req);
        await connectDB();
        
        const tenantCtx = await resolveTenantContext(req, user, { required: user.role !== 'owner' });
        const { id } = await params;
        
        const match = await Match.findById(id);
        assertTenantAccess(match, tenantCtx);

        // Check permissions: Owner/Admin or Assigned Referee
        const canEdit = 
            user.role === 'owner' || 
            user.role === 'admin' || 
            (user.role === 'referee' && match.referee?.toString() === user.id);

        if (!canEdit) {
            return NextResponse.json({ message: 'Not authorized to update this match' }, { status: 403 });
        }

        const body = await req.json();
        const { status, winner, targetScore, courtNumber } = body;

        if (courtNumber !== undefined) {
            if (courtNumber === null || courtNumber === '') {
                match.courtNumber = null;
            } else {
                const parsedCourt = Math.floor(Number(courtNumber));
                if (!Number.isFinite(parsedCourt) || parsedCourt < 1 || parsedCourt > 50) {
                    return NextResponse.json(
                        { message: 'Court number must be between 1 and 50' },
                        { status: 400 }
                    );
                }
                match.courtNumber = parsedCourt;
            }
        }

        if (targetScore !== undefined) {
            const parsedTarget = Number(targetScore);
            if (![21, 30].includes(parsedTarget)) {
                return NextResponse.json(
                    { message: 'Target winning points must be either 21 or 30' },
                    { status: 400 }
                );
            }
            const hasPoints =
                (match.team1?.score || 0) > 0 ||
                (match.team2?.score || 0) > 0 ||
                (match.scoreHistory?.length || 0) > 0;
            if (match.status !== 'pending' || hasPoints) {
                return NextResponse.json(
                    { message: 'Winning points can only be changed before the match starts' },
                    { status: 400 }
                );
            }
            match.targetScore = parsedTarget;
            match.targetScoreConfirmed = true;
        }

        if (status) {
            if (status === 'in-progress' && match.status === 'pending' && !match.targetScoreConfirmed) {
                return NextResponse.json(
                    { message: 'Please select winning points (21 or 30) before starting the match' },
                    { status: 400 }
                );
            }
            match.status = status;
            if (status === 'in-progress') {
                startOrResumeTimer(match, new Date());
            } else if (status === 'completed') {
                stopTimerOnComplete(match, new Date());
            } else if (status === 'pending') {
                pauseTimer(match, new Date());
            }
        }
        if (winner) match.winner = winner;

        await match.save();
        const populatedMatch = await Match.findById(match._id)
            .populate('referee', 'name email')
            .populate('tournament', 'title game');
        emitLiveUpdate({ type: 'match-updated', tournamentId: match.tournament, matchId: match._id });
        return NextResponse.json(populatedMatch);
    } catch (error) {
        console.error('Error updating match:', error);
        const status = error instanceof TenantError ? error.status : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}

export async function DELETE(req, { params }) {
    try {
        const user = await protect(req);
        requireAdmin(user);
        await connectDB();
        
        const tenantCtx = await resolveTenantContext(req, user, { required: user.role !== 'owner' });
        const { id } = await params;
        
        const match = await Match.findById(id);
        assertTenantAccess(match, tenantCtx);

        const tournamentId = match.tournament;
        await match.deleteOne();
        emitLiveUpdate({ type: 'match-deleted', tournamentId, matchId: id });
        return NextResponse.json({ message: 'Match deleted successfully' });
    } catch (error) {
        console.error('Error deleting match:', error);
        const status = error instanceof TenantError ? error.status : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
