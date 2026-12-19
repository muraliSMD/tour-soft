import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Match from '@/models/Match';
import Tournament from '@/models/Tournament';
import { protect } from '@/lib/auth';
import { findTournamentByIdOrSlug } from '@/lib/tournamentSlug';
import { autoPauseStaleMatches } from '@/lib/autoPauseMatches';

// Ensure models are registered
import '@/models/User';

export async function GET(req, { params }) {
    try {
        await connectDB();

        // Check if caller is authenticated; unauthenticated visitors only receive live matches
        let isAuthenticated = false;
        const authHeader = req.headers.get('authorization');
        if (authHeader && authHeader.startsWith('Bearer ')) {
            try {
                await protect(req);
                isAuthenticated = true;
            } catch {
                isAuthenticated = false;
            }
        }

        const { id } = await params;
        const tournament = await findTournamentByIdOrSlug(Tournament, id, { select: '_id slug title' });
        if (!tournament) {
            return NextResponse.json([], { status: 200 });
        }

        const query = isAuthenticated
            ? { tournament: tournament._id }
            : { tournament: tournament._id, status: 'in-progress' };

        const matches = await Match.find(query)
            .populate('referee', 'name')
            .populate('tournament', 'title slug');

        await autoPauseStaleMatches(matches);
        return NextResponse.json(matches);
    } catch (error) {
        console.error('Error fetching tournament matches:', error);
        return NextResponse.json({ message: error.message || 'Server error' }, { status: 500 });
    }
}
