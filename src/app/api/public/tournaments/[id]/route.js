import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Tournament from '@/models/Tournament';
import Registration from '@/models/Registration';
import { findTournamentByIdOrSlug } from '@/lib/tournamentSlug';
import '@/models/Academy';

// GET /api/public/tournaments/[id] (supports both slug and ObjectId)
export async function GET(req, { params }) {
    try {
        await connectDB();
        const { id } = await params;

        const tournament = await findTournamentByIdOrSlug(Tournament, id, {
            select: 'title slug game format event ageCategory ageCutoffDate eligibilityCategory registrationScope allowedCity status startDate endDate startTime endTime maxParticipants entryFee termsAndConditions currency academy tenantId',
            populate: { path: 'academy', select: 'name slug tenantId location logo mapLink' }
        });

        if (!tournament) {
            return NextResponse.json({ message: 'Tournament not found' }, { status: 404 });
        }

        const registeredCount = await Registration.countDocuments({
            tournament: tournament._id,
            status: { $ne: 'rejected' }
        });

        return NextResponse.json({
            ...tournament.toObject(),
            registeredCount
        });
    } catch (error) {
        console.error('Error fetching public tournament:', error);
        return NextResponse.json({ message: 'Server error' }, { status: 500 });
    }
}
