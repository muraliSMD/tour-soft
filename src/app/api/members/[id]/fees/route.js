import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Member from '@/models/Member';
import { protect, requireAdmin } from '@/lib/auth';
import { resolveTenantContext, assertTenantAccess, TenantError } from '@/lib/tenant';
import { findModelByIdOrSlug } from '@/lib/slugs';
import { emitLiveUpdate } from '@/lib/liveEvents';

const ALLOWED_METHODS = new Set(['cash', 'upi', 'card', 'bank_transfer', 'other']);
const ALLOWED_STATUSES = new Set(['paid', 'partial', 'pending']);

export async function POST(req, { params }) {
    try {
        const user = await protect(req);
        requireAdmin(user);
        await connectDB();

        const tenantCtx = await resolveTenantContext(req, user, { required: user.role !== 'owner' });
        const { id } = await params;
        const scopeFilter = tenantCtx.tenantId ? { tenantId: tenantCtx.tenantId } : {};
        const member = await findModelByIdOrSlug(Member, id, {
            scopeFilter,
            scopeKey: 'tenantId',
            fallback: 'member'
        });

        assertTenantAccess(member, tenantCtx);

        const body = await req.json();
        const {
            month,
            amount,
            paidAmount,
            status = 'paid',
            paymentMethod = 'cash',
            paidDate,
            remarks = '',
            saveAsMonthlyFee = false
        } = body;

        if (!month || !/^\d{4}-\d{2}$/.test(month)) {
            return NextResponse.json({ message: 'Valid month (YYYY-MM) is required' }, { status: 400 });
        }

        const totalAmount = Number(amount);
        if (!Number.isFinite(totalAmount) || totalAmount < 0) {
            return NextResponse.json({ message: 'Valid fee amount is required' }, { status: 400 });
        }

        const safeStatus = ALLOWED_STATUSES.has(status) ? status : 'pending';
        const safeMethod = ALLOWED_METHODS.has(paymentMethod) ? paymentMethod : 'cash';

        let resolvedPaidAmount = 0;
        if (safeStatus === 'paid') {
            resolvedPaidAmount = totalAmount;
        } else if (safeStatus === 'partial') {
            const parsedPaid = Number(paidAmount);
            resolvedPaidAmount =
                Number.isFinite(parsedPaid) && parsedPaid > 0
                    ? Math.min(parsedPaid, totalAmount)
                    : 0;
        }

        const resolvedPaidDate =
            safeStatus === 'pending'
                ? null
                : paidDate
                ? new Date(paidDate)
                : new Date();

        const feeIndex = member.fees.findIndex((f) => f.month === month);

        if (feeIndex > -1) {
            member.fees[feeIndex].amount = totalAmount;
            member.fees[feeIndex].paidAmount = resolvedPaidAmount;
            member.fees[feeIndex].status = safeStatus;
            member.fees[feeIndex].paymentMethod = safeMethod;
            member.fees[feeIndex].paidDate = resolvedPaidDate;
            member.fees[feeIndex].remarks = String(remarks || '').trim();
        } else {
            member.fees.push({
                month,
                amount: totalAmount,
                paidAmount: resolvedPaidAmount,
                status: safeStatus,
                paymentMethod: safeMethod,
                paidDate: resolvedPaidDate,
                remarks: String(remarks || '').trim()
            });
        }

        if (saveAsMonthlyFee && totalAmount > 0) {
            member.monthlyFee = totalAmount;
        }

        await member.save();
        emitLiveUpdate({ type: 'fees-updated' });
        return NextResponse.json(member);
    } catch (error) {
        console.error('Error recording fee:', error);
        const status = error instanceof TenantError ? error.status : 500;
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
        const scopeFilter = tenantCtx.tenantId ? { tenantId: tenantCtx.tenantId } : {};
        const member = await findModelByIdOrSlug(Member, id, {
            scopeFilter,
            scopeKey: 'tenantId',
            fallback: 'member'
        });

        assertTenantAccess(member, tenantCtx);

        const { searchParams } = new URL(req.url);
        const month = searchParams.get('month');

        if (!month) {
            return NextResponse.json({ message: 'Month query parameter is required' }, { status: 400 });
        }

        member.fees = member.fees.filter((f) => f.month !== month);
        await member.save();

        return NextResponse.json(member);
    } catch (error) {
        console.error('Error deleting fee:', error);
        const status = error instanceof TenantError ? error.status : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
