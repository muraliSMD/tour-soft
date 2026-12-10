import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Match from '@/models/Match';
import Tournament from '@/models/Tournament';
import { protect } from '@/lib/auth';
import { resolveTenantContext, assertTenantAccess, TenantError } from '@/lib/tenant';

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

        // Verify referee assignment (unless owner/admin)
        if (user.role === 'referee' && match.referee?.toString() !== user.id) {
            return NextResponse.json({ message: 'You are not assigned to this match' }, { status: 403 });
        }

        // Update status to in-progress if it's pending
        if (match.status === 'pending') {
            match.status = 'in-progress';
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
        } else if (match.team2.score >= match.targetScore) {
            match.status = 'completed';
            match.winner = 'team2';
        }

        await match.save();

        // Auto-complete tournament when the Final match finishes
        if (match.status === 'completed' && match.group === 'Final') {
            await Tournament.updateOne(
                { _id: match.tournament },
                { $set: { status: 'Completed' } }
            );
        }

        return NextResponse.json(match);
    } catch (error) {
        console.error('Error updating score:', error);
        const status = error instanceof TenantError ? error.status : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
