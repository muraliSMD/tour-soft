import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Tournament from '@/models/Tournament';
import Registration from '@/models/Registration';
import { protect } from '@/lib/auth';
import { findTournamentByIdOrSlug } from '@/lib/tournamentSlug';

export async function GET(req, { params }) {
    try {
        try {
            await protect(req);
        } catch {
            return NextResponse.json(
                { success: false, message: 'Please sign in as a player to view tournament participants.' },
                { status: 401 }
            );
        }

        await connectDB();
        
        const { id } = await params;
        const tournament = await findTournamentByIdOrSlug(Tournament, id, { select: '_id slug title' });
        if (!tournament) {
            return NextResponse.json({ success: false, message: 'Tournament not found' }, { status: 404 });
        }

        const registrations = await Registration.find({
            tournament: tournament._id,
            status: { $ne: 'rejected' }
        }).select('teamName teamMembers.name');
            
        return NextResponse.json({ success: true, data: registrations });
    } catch (error) {
        console.error('Error fetching tournament teams:', error);
        return NextResponse.json({ success: false, message: error.message || 'Server error' }, { status: 500 });
    }
}
