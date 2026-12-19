import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Match from '@/models/Match';
import Tournament from '@/models/Tournament';
import { findTournamentByIdOrSlug } from '@/lib/tournamentSlug';
import { autoPauseStaleMatches } from '@/lib/autoPauseMatches';

// Ensure models are registered
import '@/models/User';

export async function GET(req, { params }) {
    try {
        // Public endpoint for live scores (supports both slug and ObjectId)
        await connectDB();
        
        const { id } = await params;
        const tournament = await findTournamentByIdOrSlug(Tournament, id, { select: '_id slug title' });
        if (!tournament) {
            return NextResponse.json([], { status: 200 });
        }
        
        // Fetch matches for specific tournament
        const matches = await Match.find({ tournament: tournament._id })
            .populate('referee', 'name')
            .populate('tournament', 'title slug');

        await autoPauseStaleMatches(matches);
        return NextResponse.json(matches);
    } catch (error) {
        console.error('Error fetching tournament matches:', error);
        return NextResponse.json({ message: error.message || 'Server error' }, { status: 500 });
    }
}
