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

        const body = await req.json();
        const { notes } = body;

        registration.paymentStatus = 'completed';
        registration.paymentMethod = 'manual';
        registration.paidBy = user.name;
        registration.paidAt = new Date();
        if (notes) registration.notes = notes;

        await registration.save();
        return NextResponse.json(registration);
    } catch (error) {
         console.error('Error marking payment as paid:', error);
         const status = error instanceof TenantError ? error.status : 500;
         return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
