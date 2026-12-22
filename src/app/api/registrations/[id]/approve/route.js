import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Registration from '@/models/Registration';
import { protect, requireAdmin } from '@/lib/auth';
import { resolveTenantContext, assertTenantAccess, TenantError } from '@/lib/tenant';

export async function PUT(req, { params }) {
    try {
        const user = await protect(req);
        requireAdmin(user);
        await connectDB();
        
        const tenantCtx = await resolveTenantContext(req, user, { required: user.role !== 'owner' });
        const { id } = await params;
        
        const registration = await Registration.findById(id);
        assertTenantAccess(registration, tenantCtx);

        const pendingPartner = (registration.teamMembers || []).find((m) => m.inviteStatus === 'pending');
        if (pendingPartner) {
            return NextResponse.json(
                {
                    message: `Cannot approve yet — waiting for ${pendingPartner.name} to accept the partner invite.`
                },
                { status: 400 }
            );
        }

        registration.status = 'approved';
        await registration.save();
        return NextResponse.json(registration);
    } catch (error) {
         console.error('Error approving registration:', error);
         const status = error instanceof TenantError ? error.status : 500;
         return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
