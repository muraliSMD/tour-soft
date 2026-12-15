import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Tournament from '@/models/Tournament';
import Match from '@/models/Match';
import Registration from '@/models/Registration';
import { protect, requireAdmin } from '@/lib/auth';
import { resolveTenantContext, assertTenantAccess, TenantError } from '@/lib/tenant';
import { emitLiveUpdate } from '@/lib/liveEvents';
import mongoose from 'mongoose';

// Ensure models are registered
import '@/models/Academy'; // Ensure Academy model is registered for populate

export async function GET(req, { params }) {
    try {
        // GET is public, no protect check needed. 
        // Logic doesn't use 'user' variable.
        await connectDB();
        
        const { id } = await params;

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return NextResponse.json({ message: 'Invalid tournament ID format' }, { status: 400 });
        }
        
        const tournament = await Tournament.findById(id).populate('academy');

        if (!tournament) {
            return NextResponse.json({ success: false, message: 'Tournament not found' }, { status: 404 });
        }

        return NextResponse.json({ success: true, data: tournament });
    } catch (error) {
        console.error('Error fetching tournament:', error);
        return NextResponse.json({ message: error.message || 'Server error' }, { status: 500 });
    }
}

export async function PUT(req, { params }) {
    try {
        const user = await protect(req);
        requireAdmin(user);
        await connectDB();
        
        const tenantCtx = await resolveTenantContext(req, user, { required: user.role !== 'owner' });
        const { id } = await params;
        
        let tournament = await Tournament.findById(id);

        assertTenantAccess(tournament, tenantCtx);

        const body = await req.json();
        console.log('PUT Body:', body);
        
        // Destructure only allowed fields to update
        const { title, format, maxParticipants, startDate, endDate, status } = body;
        
        const updateData = {};
        if (title) updateData.title = title;
        if (format) updateData.format = format;
        if (maxParticipants) updateData.maxParticipants = maxParticipants;
        if (startDate) updateData.startDate = startDate;
        if (endDate) updateData.endDate = endDate;
        if (status) updateData.status = status;

        console.log('UpdateData constructed:', updateData);

        tournament = await Tournament.findByIdAndUpdate(id, updateData, {
            new: true,
            runValidators: true
        }).populate('academy');

        emitLiveUpdate({ type: 'tournament-updated', tournamentId: id });

        return NextResponse.json({ success: true, data: tournament });
    } catch (error) {
         console.error('Error updating tournament:', error);
         const status = error instanceof TenantError
            ? error.status
            : error.message?.includes('Not authorized as an admin')
                ? 403
                : error.message?.includes('Not authorized')
                    ? 401
                    : 500;
         return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}

export async function DELETE(req, { params }) {
    try {
        const user = await protect(req);
        requireAdmin(user);
        await connectDB();
        
        const tenantCtx = await resolveTenantContext(req, user, { required: user.role !== 'owner' });
        const { id } = await params;
        
        const tournament = await Tournament.findById(id);

        assertTenantAccess(tournament, tenantCtx);

        // Cascade Delete
        await Match.deleteMany({ tournament: id, tenantId: tournament.tenantId });
        await Registration.deleteMany({ tournament: id, tenantId: tournament.tenantId });
        await tournament.deleteOne();

        return NextResponse.json({ message: 'Tournament deleted successfully' });
    } catch (error) {
        console.error('Error deleting tournament:', error);
        const status = error instanceof TenantError
            ? error.status
            : error.message?.includes('Not authorized as an admin')
                ? 403
                : error.message?.includes('Not authorized')
                    ? 401
                    : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
