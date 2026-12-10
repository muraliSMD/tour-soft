import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import connectDB from '@/lib/db';
import Tournament from '@/models/Tournament';
import Registration from '@/models/Registration';
import '@/models/Academy';

// GET /api/public/tournaments/[id]
export async function GET(req, { params }) {
    try {
        await connectDB();
        const { id } = await params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return NextResponse.json({ message: 'Invalid tournament link' }, { status: 400 });
        }

        const tournament = await Tournament.findById(id)
            .select('title game format event status startDate endDate maxParticipants entryFee currency academy tenantId')
            .populate('academy', 'name slug tenantId location logo');

        if (!tournament) {
            return NextResponse.json({ message: 'Tournament not found' }, { status: 404 });
        }

        const registeredCount = await Registration.countDocuments({
            tournament: id,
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
