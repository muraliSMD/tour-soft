import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Attendance from '@/models/Attendance';
import Member from '@/models/Member'; // Ensure Member is registered
import { protect, requireAdmin } from '@/lib/auth';
import { resolveTenantContext, withTenantFilter, TenantError } from '@/lib/tenant';

function parseUtcDayRange(dateStr) {
    if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
    const [y, m, d] = dateStr.split('-').map(Number);
    const start = new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
    const end = new Date(Date.UTC(y, m - 1, d + 1, 0, 0, 0, 0));
    if (isNaN(start.getTime())) return null;
    return { start, end };
}

export async function GET(req) {
    try {
        const user = await protect(req);
        requireAdmin(user);
        await connectDB();

        const tenantCtx = await resolveTenantContext(req, user, { required: user.role !== 'owner' });

        const { searchParams } = new URL(req.url);
        const date = searchParams.get('date');
        const month = searchParams.get('month');
        const batch = searchParams.get('batch');
        
        if (month) {
            if (!/^\d{4}-\d{2}$/.test(month)) {
                return NextResponse.json({ message: 'Invalid Month format (expected YYYY-MM)' }, { status: 400 });
            }
            const [year, monthNum] = month.split('-').map(Number);
            const startDate = new Date(Date.UTC(year, monthNum - 1, 1, 0, 0, 0, 0));
            const nextMonthStart = new Date(Date.UTC(year, monthNum, 1, 0, 0, 0, 0));

            const batchFilter = batch
                ? (batch === 'evening_1' ? { batch: { $in: ['evening_1', 'evening'] } } : { batch })
                : {};

            const filter = withTenantFilter(tenantCtx.tenantId, {
                date: { $gte: startDate, $lt: nextMonthStart },
                ...batchFilter
            });

            const attendance = await Attendance.find(filter).populate('records.member', 'name type joiningDate');
            return NextResponse.json(attendance);
        }

        if (!date) {
            return NextResponse.json({ message: 'Date or Month parameter is required' }, { status: 400 });
        }

        const range = parseUtcDayRange(date);
        if (!range) {
            return NextResponse.json({ message: 'Invalid Date format (expected YYYY-MM-DD)' }, { status: 400 });
        }

        const dailyBatchFilter = batch === 'evening_1'
            ? { batch: { $in: ['evening_1', 'evening'] } }
            : { batch };

        const attendance = await Attendance.findOne(
            withTenantFilter(tenantCtx.tenantId, {
                date: { $gte: range.start, $lt: range.end },
                ...dailyBatchFilter
            })
        ).populate('records.member', 'name type joiningDate');

        if (!attendance) {
            return NextResponse.json({ date, batch, records: [] });
        }

        return NextResponse.json(attendance);
    } catch (error) {
        console.error('Error fetching attendance:', error);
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

export async function POST(req) {
    try {
        const user = await protect(req);
        requireAdmin(user);
        await connectDB();

        const tenantCtx = await resolveTenantContext(req, user, { required: true });

        const body = await req.json();
        const { date, batch, records } = body;

        const range = parseUtcDayRange(date);
        if (!range) {
            return NextResponse.json({ message: 'Invalid Date format (expected YYYY-MM-DD)' }, { status: 400 });
        }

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

        let attendance = await Attendance.findOne({
            tenantId: tenantCtx.tenantId,
            date: { $gte: range.start, $lt: range.end },
            batch
        });

        if (attendance) {
            attendance.records = records;
            await attendance.save();
        } else {
            attendance = await Attendance.create({
                tenantId: tenantCtx.tenantId,
                date: range.start,
                batch,
                records
            });
        }

        return NextResponse.json(attendance);
    } catch (error) {
        console.error('Error saving attendance:', error);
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
