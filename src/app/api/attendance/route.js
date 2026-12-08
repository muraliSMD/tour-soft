import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Attendance from '@/models/Attendance';
import Member from '@/models/Member'; // Ensure Member is registered
import { protect } from '@/lib/auth';
import { resolveTenantContext, withTenantFilter, TenantError } from '@/lib/tenant';

export async function GET(req) {
    try {
        const user = await protect(req);
        await connectDB();

        const tenantCtx = await resolveTenantContext(req, user, { required: user.role !== 'owner' });

        const { searchParams } = new URL(req.url);
        const date = searchParams.get('date');
        const month = searchParams.get('month');
        const batch = searchParams.get('batch');
        
        if (month) {
            // Fetch for entire month scoped to tenant
            const [year, monthNum] = month.split('-');
            const startDate = new Date(year, monthNum - 1, 1);
            const endDate = new Date(year, monthNum, 0, 23, 59, 59);

            const filter = withTenantFilter(tenantCtx.tenantId, {
                date: { $gte: startDate, $lte: endDate },
                ...(batch ? { batch } : {})
            });

            const attendance = await Attendance.find(filter).populate('records.member', 'name type');
            return NextResponse.json(attendance);
        }

        if (!date) {
            return NextResponse.json({ message: 'Date or Month parameter is required' }, { status: 400 });
        }

        // Default: Single Date fetch
        const queryDate = new Date(date);
        
        // Validate Date
        if (isNaN(queryDate.getTime())) {
            return NextResponse.json({ message: 'Invalid Date format' }, { status: 400 });
        }

        queryDate.setHours(0, 0, 0, 0);
        const nextDay = new Date(queryDate);
        nextDay.setDate(nextDay.getDate() + 1);

        const attendance = await Attendance.findOne(
            withTenantFilter(tenantCtx.tenantId, {
                date: { $gte: queryDate, $lt: nextDay },
                batch
            })
        ).populate('records.member', 'name type');

        if (!attendance) {
            return NextResponse.json({ date, batch, records: [] });
        }

        return NextResponse.json(attendance);
    } catch (error) {
        console.error('Error fetching attendance:', error);
        const status = error instanceof TenantError ? error.status : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}

export async function POST(req) {
    try {
        const user = await protect(req);
        await connectDB();

        const tenantCtx = await resolveTenantContext(req, user, { required: true });

        const body = await req.json();
        const { date, batch, records } = body;

        // Verify all member IDs belong to this tenant
        if (Array.isArray(records) && records.length > 0) {
            const memberIds = records.map(r => r.member).filter(Boolean);
            const validCount = await Member.countDocuments({
                _id: { $in: memberIds },
                tenantId: tenantCtx.tenantId
            });
            if (validCount !== memberIds.length) {
                return NextResponse.json({ message: 'One or more members do not belong to your academy tenant' }, { status: 403 });
            }
        }

        const queryDate = new Date(date);
        queryDate.setHours(0, 0, 0, 0);
        const nextDay = new Date(queryDate);
        nextDay.setDate(nextDay.getDate() + 1);

        let attendance = await Attendance.findOne({
            tenantId: tenantCtx.tenantId,
            date: { $gte: queryDate, $lt: nextDay },
            batch
        });

        if (attendance) {
            attendance.records = records;
            await attendance.save();
        } else {
            attendance = await Attendance.create({
                tenantId: tenantCtx.tenantId,
                date: queryDate,
                batch,
                records
            });
        }

        return NextResponse.json(attendance);
    } catch (error) {
        console.error('Error saving attendance:', error);
        const status = error instanceof TenantError ? error.status : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
