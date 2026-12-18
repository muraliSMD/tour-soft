
import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Registration from '@/models/Registration';
import Tournament from '@/models/Tournament';
import User from '@/models/User';
import PlayerProfile from '@/models/PlayerProfile';
import { protect } from '@/lib/auth';
import { findTournamentByIdOrSlug } from '@/lib/tournamentSlug';

// POST /api/public/registrations
export async function POST(req) {
    try {
        await connectDB();
        const body = await req.json();
        const { tournamentId, teamName, teamMembers, city, phone, email, password } = body;

        if (!tournamentId || !teamName || !teamMembers || teamMembers.length === 0) {
            return NextResponse.json({ message: 'Missing required fields' }, { status: 400 });
        }

        // Require logged-in player account — registrations must happen from authenticated dashboard
        let authedUser;
        try {
            authedUser = await protect(req);
        } catch {
            return NextResponse.json(
                { message: 'Please register as a player and log in to register for a tournament.' },
                { status: 401 }
            );
        }
        const userId = authedUser._id;


        const tournament = await findTournamentByIdOrSlug(Tournament, String(tournamentId));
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

        // Enforce tournament capacity
        if (tournament.maxParticipants) {
            const currentCount = await Registration.countDocuments({
                tournament: tournament._id,
                status: { $ne: 'rejected' }
            });
            if (currentCount >= tournament.maxParticipants) {
                return NextResponse.json({ message: 'This tournament is full. No spots remaining.' }, { status: 400 });
            }
        }

        // Check if team name exists in this tournament
        const existingTeam = await Registration.findOne({ tournament: tournament._id, teamName: teamName });
        if (existingTeam) {
            return NextResponse.json({ message: 'Team name already registered' }, { status: 400 });
        }

        const registration = await Registration.create({
            tenantId: tournament.tenantId,
            tournament: tournament._id,
            teamName,
            teamMembers, // Expecting [{ name, phone, email }]
            city,
            paymentAmount: tournament.entryFee || 0,
            paymentStatus: 'pending',
            status: 'pending', 
            user: userId
        });

        // Sync lead player into dedicated `players` collection so they appear in Players Directory
        try {
            const lead = teamMembers[0];
            if (lead?.name) {
                const leadEmail = (email || lead.email)?.toLowerCase();
                const existingProfile = await PlayerProfile.findOne({
                    $or: [
                        ...(userId ? [{ user: userId }] : []),
                        ...(leadEmail ? [{ email: leadEmail }] : [])
                    ]
                });
                if (!existingProfile) {
                    await PlayerProfile.create({
                        user: userId || undefined,
                        academy: tournament.academy || null,
                        tenantId: tournament.tenantId || null,
                        name: lead.name,
                        email: leadEmail || undefined,
                        phone: phone || lead.phone || '',
                        city: city || '',
                        sports: tournament.game ? [tournament.game] : ['Badminton']
                    });
                }
            }
        } catch (syncErr) {
            console.warn('PlayerProfile sync skipped:', syncErr.message);
        }

        return NextResponse.json(registration, { status: 201 });
    } catch (error) {
        console.error('Error in public registration:', error);
        return NextResponse.json({ message: error.message || 'Server error' }, { status: 500 });
    }
}
