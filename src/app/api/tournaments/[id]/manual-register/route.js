import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Registration from '@/models/Registration';
import Tournament from '@/models/Tournament';
import { protect, requireAdmin } from '@/lib/auth';
import { resolveTenantContext, assertTenantAccess, TenantError } from '@/lib/tenant';

export async function POST(req, { params }) {
    try {
        const user = await protect(req);
        requireAdmin(user);
        await connectDB();
        
        const tenantCtx = await resolveTenantContext(req, user, { required: user.role !== 'owner' });
        const { id: tournamentId } = await params;
        const tournament = await Tournament.findById(tournamentId);
        assertTenantAccess(tournament, tenantCtx);

        const body = await req.json();
        const { teamName, teamMembers, paymentAmount, city } = body;

        if (!teamName || !teamMembers) {
            return NextResponse.json({ message: 'Please provide team name and members' }, { status: 400 });
        }

        const registration = await Registration.create({
            tenantId: tournament.tenantId,
            tournament: tournamentId,
            // User is optional for manual entry
            teamName,
            teamMembers,
            city,
            paymentAmount: paymentAmount || 0,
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
