import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Batch from '@/models/Batch';
import { protect, requireAdmin } from '@/lib/auth';
import { resolveTenantContext, withTenantFilter, TenantError } from '@/lib/tenant';
import { formatBatchLabel } from '@/lib/batches';

// GET /api/batches - List custom batches for the active tenant
export async function GET(req) {
    try {
        const user = await protect(req);
        requireAdmin(user);
        await connectDB();

        const tenantCtx = await resolveTenantContext(req, user, { required: user.role !== 'owner' });
        const filter = withTenantFilter(tenantCtx.tenantId, {});
        const batches = await Batch.find(filter).sort({ createdAt: 1 }).lean();

        return NextResponse.json(batches);
    } catch (error) {
        console.error('Error fetching batches:', error);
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

// POST /api/batches - Create a new custom batch (name + start/end time)
export async function POST(req) {
    try {
        const user = await protect(req);
        requireAdmin(user);
        await connectDB();

        const tenantCtx = await resolveTenantContext(req, user, { required: true });
        const body = await req.json();
        const { name, startTime, endTime } = body || {};

        const cleanName = typeof name === 'string' ? name.trim() : '';
        const cleanStart = typeof startTime === 'string' ? startTime.trim() : '';
        const cleanEnd = typeof endTime === 'string' ? endTime.trim() : '';

        if (!cleanName || !cleanStart || !cleanEnd) {
            return NextResponse.json(
                { message: 'Batch name, start time, and end time are required' },
                { status: 400 }
            );
        }

        const label = formatBatchLabel(cleanName, cleanStart, cleanEnd);

        const existing = await Batch.findOne({ tenantId: tenantCtx.tenantId, label });
        if (existing) {
            return NextResponse.json(
                { message: 'A batch with this name and timing already exists' },
                { status: 400 }
            );
        }

        const batch = await Batch.create({
            tenantId: tenantCtx.tenantId,
            academy: tenantCtx.academy?._id,
            name: cleanName,
            startTime: cleanStart,
            endTime: cleanEnd,
            label,
            createdBy: user._id
        });

        return NextResponse.json(batch, { status: 201 });
    } catch (error) {
        console.error('Error creating batch:', error);
        if (error.code === 11000) {
            return NextResponse.json(
                { message: 'A batch with this name and timing already exists' },
                { status: 400 }
            );
        }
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
