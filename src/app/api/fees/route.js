import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Member from '@/models/Member';
import { protect, requireAdmin } from '@/lib/auth';
import { resolveTenantContext, withTenantFilter, TenantError } from '@/lib/tenant';
import { isWhatsAppCloudConfigured } from '@/lib/whatsapp';
import { ensureModelSlugs } from '@/lib/slugs';
import { emitLiveUpdate } from '@/lib/liveEvents';

function getMonthEndDate(monthStr) {
    const [year, month] = monthStr.split('-').map(Number);
    // End of the selected month in UTC
    return new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));
}

function resolveMemberFeeForMonth(member, month) {
    const record = (member.fees || []).find((f) => f.month === month);
    const defaultFee = Number(member.monthlyFee) || 0;

    if (!record) {
        return {
            month,
            amount: defaultFee,
            paidAmount: 0,
            dueAmount: defaultFee,
            status: 'pending',
            paymentMethod: 'cash',
            paidDate: null,
            remarks: '',
            lastNotifiedAt: null,
            notifyCount: 0,
            hasRecord: false
        };
    }

    const amount = Number(record.amount) || 0;
    let paidAmount = Number(record.paidAmount);
    if (!Number.isFinite(paidAmount) || (record.status === 'paid' && paidAmount === 0 && amount > 0)) {
        // Backward compatibility for legacy records where paidAmount wasn't stored
        paidAmount = record.status === 'paid' ? amount : 0;
    }

    const dueAmount = Math.max(0, amount - paidAmount);

    return {
        month: record.month,
        amount,
        paidAmount,
        dueAmount,
        status: record.status || 'pending',
        paymentMethod: record.paymentMethod || 'cash',
        paidDate: record.paidDate || null,
        remarks: record.remarks || '',
        lastNotifiedAt: record.lastNotifiedAt || null,
        notifyCount: Number(record.notifyCount) || 0,
        hasRecord: true
    };
}

// GET /api/fees?month=YYYY-MM&type=all|training|player&status=all|paid|partial|pending
export async function GET(req) {
    try {
        const user = await protect(req);
        requireAdmin(user);
        await connectDB();

        const tenantCtx = await resolveTenantContext(req, user, { required: user.role !== 'owner' });
        const { searchParams } = new URL(req.url);

        const now = new Date();
        const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        const month = searchParams.get('month') || defaultMonth;

        if (!/^\d{4}-\d{2}$/.test(month)) {
            return NextResponse.json({ message: 'Invalid month format (expected YYYY-MM)' }, { status: 400 });
        }

        const typeParam = searchParams.get('type') || 'all';
        const statusParam = searchParams.get('status') || 'all';
        const includeInactive = searchParams.get('includeInactive') === 'true';

        let filter = withTenantFilter(tenantCtx.tenantId, {});
        if (!includeInactive) {
            filter.status = 'active';
        }

        const monthEnd = getMonthEndDate(month);
        filter.joiningDate = { $lte: monthEnd };

        const members = await Member.find(filter).sort({ name: 1 }).lean();
        await ensureModelSlugs(Member, members, {
            scopeKey: 'tenantId',
            reserved: new Set(['add', 'attendance', 'new', 'edit']),
            fallback: 'member'
        });

        const summary = {
            month,
            totalMembers: 0,
            totalExpected: 0,
            totalCollected: 0,
            totalPending: 0,
            paidCount: 0,
            partialCount: 0,
            pendingCount: 0,
            training: { total: 0, expected: 0, collected: 0, pending: 0, paidCount: 0, pendingCount: 0 },
            player: { total: 0, expected: 0, collected: 0, pending: 0, paidCount: 0, pendingCount: 0 }
        };

        const rows = [];

        for (const member of members) {
            const fee = resolveMemberFeeForMonth(member, month);

            // Always accumulate overall + type breakdowns across all eligible members for the month
            summary.totalMembers += 1;
            summary.totalExpected += fee.amount;
            summary.totalCollected += fee.paidAmount;
            summary.totalPending += fee.dueAmount;

            if (fee.status === 'paid') summary.paidCount += 1;
            else if (fee.status === 'partial') summary.partialCount += 1;
            else summary.pendingCount += 1;

            const bucket = member.type === 'training' ? summary.training : summary.player;
            bucket.total += 1;
            bucket.expected += fee.amount;
            bucket.collected += fee.paidAmount;
            bucket.pending += fee.dueAmount;
            if (fee.status === 'paid') bucket.paidCount += 1;
            else bucket.pendingCount += 1;

            if (typeParam !== 'all' && member.type !== typeParam) continue;
            if (statusParam !== 'all' && fee.status !== statusParam) continue;

            rows.push({
                _id: member._id,
                slug: member.slug || '',
                name: member.name,
                phone: member.phone || '',
                parentName: member.parentName || '',
                parentWhatsapp: member.parentWhatsapp || '',
                email: member.email || '',
                type: member.type,
                batch: member.batch,
                category: member.category,
                status: member.status,
                joiningDate: member.joiningDate,
                monthlyFee: Number(member.monthlyFee) || 0,
                fee
            });
        }

        return NextResponse.json({
            month,
            whatsappMode: isWhatsAppCloudConfigured() ? 'cloud_api' : 'wa_me',
            summary,
            records: rows
        });
    } catch (error) {
        console.error('Error fetching fees:', error);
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

// POST /api/fees
// Bulk operations: generate monthly dues for active members who don't have a record yet
export async function POST(req) {
    try {
        const user = await protect(req);
        requireAdmin(user);
        await connectDB();

        const tenantCtx = await resolveTenantContext(req, user, { required: true });
        const body = await req.json();
        const { action, month, defaultTrainingFee = 0, defaultPlayerFee = 0 } = body;

        if (action !== 'generate_dues') {
            return NextResponse.json({ message: 'Unsupported action' }, { status: 400 });
        }

        if (!month || !/^\d{4}-\d{2}$/.test(month)) {
            return NextResponse.json({ message: 'Valid month (YYYY-MM) is required' }, { status: 400 });
        }

        const trainingFallback = Math.max(0, Number(defaultTrainingFee) || 0);
        const playerFallback = Math.max(0, Number(defaultPlayerFee) || 0);
        const monthEnd = getMonthEndDate(month);

        const members = await Member.find({
            tenantId: tenantCtx.tenantId,
            status: 'active',
            joiningDate: { $lte: monthEnd }
        });

        let createdCount = 0;

        for (const member of members) {
            const exists = member.fees.some((f) => f.month === month);
            if (exists) continue;

            const fallback = member.type === 'training' ? trainingFallback : playerFallback;
            const amount = Number(member.monthlyFee) > 0 ? Number(member.monthlyFee) : fallback;

            if (amount <= 0) continue;

            if (!member.monthlyFee || member.monthlyFee <= 0) {
                member.monthlyFee = amount;
            }

            member.fees.push({
                month,
                amount,
                paidAmount: 0,
                status: 'pending',
                paymentMethod: 'cash',
                paidDate: null,
                remarks: 'Monthly fee generated'
            });

            await member.save();
            createdCount += 1;
        }

        if (createdCount > 0) {
            emitLiveUpdate({ type: 'fees-updated' });
        }

        return NextResponse.json({
            message: `Generated monthly dues for ${createdCount} member${createdCount === 1 ? '' : 's'}.`,
            createdCount
        });
    } catch (error) {
        console.error('Error generating dues:', error);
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
