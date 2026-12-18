import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Registration from '@/models/Registration';
import Tournament from '@/models/Tournament';
import { protect, requireAdmin } from '@/lib/auth';
import { resolveTenantContext, assertTenantAccess, TenantError } from '@/lib/tenant';
import { findTournamentByIdOrSlug } from '@/lib/tournamentSlug';

export async function POST(req, { params }) {
    try {
        const user = await protect(req);
        requireAdmin(user);
        await connectDB();
        
        const tenantCtx = await resolveTenantContext(req, user, { required: user.role !== 'owner' });
        const { id: rawTournamentId } = await params;
        const tournament = await findTournamentByIdOrSlug(Tournament, rawTournamentId);
        assertTenantAccess(tournament, tenantCtx);
        const tournamentId = String(tournament._id);

        if (tournament.status === 'Completed') {
            return NextResponse.json({ message: 'Cannot add teams to a completed tournament' }, { status: 400 });
        }

        const body = await req.json();
        const { teamName, teamMembers, paymentAmount, city } = body;

        const cleanTeamName = typeof teamName === 'string' ? teamName.trim() : '';
        if (!cleanTeamName || !Array.isArray(teamMembers) || teamMembers.length === 0) {
            return NextResponse.json({ message: 'Please provide a valid team name and at least one team member' }, { status: 400 });
        }

        const sanitizedMembers = teamMembers
            .map((m) => ({
                name: typeof m?.name === 'string' ? m.name.trim() : '',
                phone: typeof m?.phone === 'string' ? m.phone.trim() : '',
                email: typeof m?.email === 'string' ? m.email.trim().toLowerCase() : ''
            }))
            .filter((m) => m.name.length > 0);

        if (sanitizedMembers.length === 0) {
            return NextResponse.json({ message: 'At least one team member with a valid name is required' }, { status: 400 });
        }

        if (tournament.maxParticipants) {
            const currentCount = await Registration.countDocuments({
                tournament: tournamentId,
                status: { $ne: 'rejected' }
            });
            if (currentCount >= tournament.maxParticipants) {
                return NextResponse.json({ message: 'Tournament has reached maximum participant capacity' }, { status: 400 });
            }
        }

        const duplicateTeam = await Registration.findOne({
            tournament: tournamentId,
            teamName: cleanTeamName,
            status: { $ne: 'rejected' }
        });
        if (duplicateTeam) {
            return NextResponse.json({ message: 'A team with this name is already registered' }, { status: 400 });
        }

        const registration = await Registration.create({
            tenantId: tournament.tenantId,
            tournament: tournamentId,
            // User is optional for manual entry
            teamName: cleanTeamName,
            teamMembers: sanitizedMembers,
            city: typeof city === 'string' ? city.trim() : '',
            paymentAmount: Number(paymentAmount) >= 0 ? Number(paymentAmount) : 0,
            paymentStatus: 'pending',
            status: 'approved' // Auto-approve manual adds
        });

        return NextResponse.json(registration, { status: 201 });
    } catch (error) {
        console.error('Error creating manual registration:', error);
        const status = error instanceof TenantError ? error.status : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
