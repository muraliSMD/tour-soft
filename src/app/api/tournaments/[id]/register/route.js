import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Registration from '@/models/Registration';
import Tournament from '@/models/Tournament';
import PlayerProfile from '@/models/PlayerProfile';
import User from '@/models/User';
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

        const cleanTeamName = typeof teamName === 'string' ? teamName.trim() : '';
        if (!cleanTeamName || !teamMembers || !Array.isArray(teamMembers) || teamMembers.length === 0) {
            return NextResponse.json({ message: 'Please provide all required fields' }, { status: 400 });
        }

        const normalizedMembers = teamMembers
            .map((m) => ({
                name: typeof m?.name === 'string' ? m.name.trim() : '',
                email: typeof m?.email === 'string' ? m.email.trim().toLowerCase() : '',
                phone: typeof m?.phone === 'string' ? m.phone.trim() : ''
            }))
            .filter((m) => m.name.length > 0);

        if (normalizedMembers.length === 0) {
            return NextResponse.json({ message: 'At least one player name is required' }, { status: 400 });
        }

        // Ensure partner email (if provided) is not the same as the lead player's email
        const leadEmail = (user.email || normalizedMembers[0]?.email || '').trim().toLowerCase();
        const partnerEmails = normalizedMembers
            .slice(1)
            .map((m) => m.email)
            .filter(Boolean);

        if (leadEmail && partnerEmails.includes(leadEmail)) {
            return NextResponse.json(
                { message: 'Partner email cannot be the same as your own email.' },
                { status: 400 }
            );
        }

        // Prevent duplicate registration as lead user or partner email
        const dupConditions = [{ user: user._id }];
        if (user.email) {
            dupConditions.push({
                'teamMembers.email': { $regex: new RegExp(`^${user.email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }
            });
        }
        const existingReg = await Registration.findOne({
            tenantId: tournament.tenantId,
            tournament: tournamentId,
            status: { $ne: 'rejected' },
            $or: dupConditions
        });

        if (existingReg) {
            return NextResponse.json({ message: 'You are already registered for this tournament' }, { status: 400 });
        }

        // Also check if partner email is already registered in this tournament
        for (const pEmail of partnerEmails) {
            const partnerExisting = await Registration.findOne({
                tenantId: tournament.tenantId,
                tournament: tournamentId,
                status: { $ne: 'rejected' },
                'teamMembers.email': { $regex: new RegExp(`^${pEmail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }
            });
            if (partnerExisting) {
                return NextResponse.json(
                    { message: `Partner (${pEmail}) is already registered in this tournament.` },
                    { status: 400 }
                );
            }
        }

        // Prevent duplicate team name in the same tournament
        const existingTeam = await Registration.findOne({
            tournament: tournamentId,
            status: { $ne: 'rejected' },
            teamName: { $regex: new RegExp(`^${cleanTeamName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }
        });
        if (existingTeam) {
            return NextResponse.json({ message: 'This team name is already registered in this tournament' }, { status: 400 });
        }

        // Enforce server-side entry fee (prevent client-side fee tampering)
        const serverFee = typeof tournament.entryFee === 'number' && tournament.entryFee >= 0 ? tournament.entryFee : 0;

        const registration = await Registration.create({
            tenantId: tournament.tenantId,
            tournament: tournamentId,
            user: user._id,
            teamName: cleanTeamName,
            teamMembers: normalizedMembers,
            city: typeof city === 'string' ? city.trim() : '',
            paymentAmount: serverFee,
            paymentStatus: 'pending',
            status: 'pending'
        });

        // Pre-link / sync PlayerProfile for all team members (including 2nd player partner by email)
        // Does NOT create a User account so the partner can still sign up with this email later and auto-claim all matches & wins.
        try {
            for (const member of normalizedMembers) {
                if (!member.email) continue;
                const emailRegex = new RegExp(`^${member.email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
                const existingMemberUser = await User.findOne({ email: emailRegex }).select('_id');
                const existingProfile = await PlayerProfile.findOne({
                    $or: [
                        ...(existingMemberUser ? [{ user: existingMemberUser._id }] : []),
                        { email: emailRegex }
                    ]
                });
                if (!existingProfile) {
                    await PlayerProfile.create({
                        user: existingMemberUser?._id || undefined,
                        academy: tournament.academy || null,
                        tenantId: tournament.tenantId || null,
                        name: member.name,
                        email: member.email,
                        phone: member.phone || '',
                        city: typeof city === 'string' ? city.trim() : '',
                        sports: ['Badminton']
                    });
                } else if (existingMemberUser && !existingProfile.user) {
                    existingProfile.user = existingMemberUser._id;
                    await existingProfile.save();
                }
            }
        } catch (syncErr) {
            console.warn('Partner PlayerProfile sync skipped:', syncErr.message);
        }

        return NextResponse.json(registration, { status: 201 });
    } catch (error) {
        console.error('Error creating registration:', error);
        return NextResponse.json({ message: error.message || 'Server error' }, { status: 500 });
    }
}
