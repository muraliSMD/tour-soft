import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Registration from '@/models/Registration';
import Tournament from '@/models/Tournament';
import { protect } from '@/lib/auth';

export async function POST(req, { params }) {
    try {
        const user = await protect(req);
        await connectDB();
        
        const { id: tournamentId } = await params;
        const tournament = await Tournament.findById(tournamentId);
        if (!tournament) {
            return NextResponse.json({ message: 'Tournament not found' }, { status: 404 });
        }

        if (tournament.status !== 'Draft') {
            return NextResponse.json(
                {
                    message: tournament.status === 'Active'
                        ? 'Registration is closed because this tournament has already started. Only the academy admin can add participants now.'
                        : 'Registration is closed because this tournament has ended.'
                },
                { status: 400 }
            );
        }

        if (tournament.maxParticipants) {
            const currentCount = await Registration.countDocuments({
                tournament: tournamentId,
                status: { $ne: 'rejected' }
            });
            if (currentCount >= tournament.maxParticipants) {
                return NextResponse.json({ message: 'This tournament is full. No spots remaining.' }, { status: 400 });
            }
        }

        const body = await req.json();
        const { teamName, teamMembers, city } = body;

        if (!teamName || !teamMembers || !Array.isArray(teamMembers) || teamMembers.length === 0) {
            return NextResponse.json({ message: 'Please provide all required fields' }, { status: 400 });
        }

        const existingReg = await Registration.findOne({
            tenantId: tournament.tenantId,
            tournament: tournamentId,
            user: user._id
        });

        if (existingReg) {
            return NextResponse.json({ message: 'You have already registered for this tournament' }, { status: 400 });
        }

        // Enforce server-side entry fee (prevent client-side fee tampering)
        const serverFee = typeof tournament.entryFee === 'number' && tournament.entryFee >= 0 ? tournament.entryFee : 0;

        const registration = await Registration.create({
            tenantId: tournament.tenantId,
            tournament: tournamentId,
            user: user._id,
            teamName,
            teamMembers,
            city: city || '',
            paymentAmount: serverFee,
            paymentStatus: 'pending',
            status: 'pending'
        });

        return NextResponse.json(registration, { status: 201 });
    } catch (error) {
        console.error('Error creating registration:', error);
        return NextResponse.json({ message: error.message || 'Server error' }, { status: 500 });
    }
}
