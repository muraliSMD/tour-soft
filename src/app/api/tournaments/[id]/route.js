import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Tournament from '@/models/Tournament';
import Match from '@/models/Match';
import Registration from '@/models/Registration';
import { protect, requireAdmin } from '@/lib/auth';
import { resolveTenantContext, assertTenantAccess, TenantError } from '@/lib/tenant';
import { emitLiveUpdate } from '@/lib/liveEvents';
import { findTournamentByIdOrSlug, generateUniqueTournamentSlug } from '@/lib/tournamentSlug';

// Ensure models are registered
import '@/models/Academy'; // Ensure Academy model is registered for populate
import '@/models/User'; // Ensure User model is registered for populate

export async function GET(req, { params }) {
    try {
        // GET is public, no protect check needed. 
        // Logic doesn't use 'user' variable.
        await connectDB();
        
        const { id } = await params;

        const tournament = await findTournamentByIdOrSlug(Tournament, id, {
            populate: ['academy', { path: 'user', select: 'name role' }]
        });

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
        
        let tournament = await findTournamentByIdOrSlug(Tournament, id);

        assertTenantAccess(tournament, tenantCtx);

        const body = await req.json();
        console.log('PUT Body:', body);
        
        // Destructure only allowed fields to update
        const {
            title,
            format,
            maxParticipants,
            startDate,
            endDate,
            startTime,
            endTime,
            status,
            ageCategory,
            ageCutoffDate,
            eligibilityCategory,
            registrationScope,
            allowedCity,
            entryFee,
            termsAndConditions
        } = body;
        
        const updateData = {};
        if (title) {
            updateData.title = title;
            if (title.trim() !== tournament.title) {
                updateData.slug = await generateUniqueTournamentSlug(Tournament, title, tournament._id);
            }
        }
        if (format) updateData.format = format;
        if (maxParticipants) updateData.maxParticipants = maxParticipants;
        if (startDate) updateData.startDate = startDate;
        if (endDate) updateData.endDate = endDate;
        if (startTime !== undefined) {
            const cleanStart = typeof startTime === 'string' ? startTime.trim() : '';
            if (cleanStart && !/^([01]?\d|2[0-3]):[0-5]\d$/.test(cleanStart)) {
                return NextResponse.json({ message: 'Invalid start time format (expected HH:MM)' }, { status: 400 });
            }
            updateData.startTime = cleanStart;
        }
        if (endTime !== undefined) {
            const cleanEnd = typeof endTime === 'string' ? endTime.trim() : '';
            if (cleanEnd && !/^([01]?\d|2[0-3]):[0-5]\d$/.test(cleanEnd)) {
                return NextResponse.json({ message: 'Invalid end time format (expected HH:MM)' }, { status: 400 });
            }
            updateData.endTime = cleanEnd;
        }
        if (status) updateData.status = status;
        if (ageCategory !== undefined) {
            updateData.ageCategory = String(ageCategory).trim() || 'Open Age';
            if (updateData.ageCategory === 'Open Age') {
                updateData.ageCutoffDate = null;
            }
        }
        if (ageCutoffDate !== undefined && updateData.ageCategory !== 'Open Age') {
            if (!ageCutoffDate) {
                updateData.ageCutoffDate = null;
            } else {
                const parsedCutoff = new Date(ageCutoffDate);
                if (!Number.isNaN(parsedCutoff.getTime())) {
                    updateData.ageCutoffDate = parsedCutoff;
                }
            }
        }
        if (eligibilityCategory !== undefined) {
            updateData.eligibilityCategory = String(eligibilityCategory).trim() || 'Open';
        }
        if (registrationScope !== undefined && ['open', 'city', 'internal'].includes(registrationScope)) {
            updateData.registrationScope = registrationScope;
            if (registrationScope !== 'city') {
                updateData.allowedCity = '';
            }
        }
        if (allowedCity !== undefined && (updateData.registrationScope === 'city' || (!updateData.registrationScope && tournament.registrationScope === 'city'))) {
            updateData.allowedCity = String(allowedCity).trim();
        }
        if (entryFee !== undefined) {
            const parsedFee = entryFee === '' || entryFee === null ? 0 : Number(entryFee);
            if (Number.isNaN(parsedFee) || parsedFee < 0) {
                return NextResponse.json(
                    { message: 'Entry fee must be a valid non-negative number' },
                    { status: 400 }
                );
            }
            updateData.entryFee = parsedFee;
        }
        if (termsAndConditions !== undefined) {
            updateData.termsAndConditions = typeof termsAndConditions === 'string' ? termsAndConditions.trim() : '';
        }

        console.log('UpdateData constructed:', updateData);

        tournament = await Tournament.findByIdAndUpdate(tournament._id, updateData, {
            new: true,
            runValidators: true
        })
            .populate('academy')
            .populate('user', 'name role');

        emitLiveUpdate({ type: 'tournament-updated', tournamentId: String(tournament._id) });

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
        
        const tournament = await findTournamentByIdOrSlug(Tournament, id);

        assertTenantAccess(tournament, tenantCtx);

        // Cascade Delete
        await Match.deleteMany({ tournament: tournament._id, tenantId: tournament.tenantId });
        await Registration.deleteMany({ tournament: tournament._id, tenantId: tournament.tenantId });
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
