import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Member from '@/models/Member';
import Academy from '@/models/Academy';
import { protect, requireAdmin } from '@/lib/auth';
import { resolveTenantContext, assertTenantAccess, TenantError } from '@/lib/tenant';
import { sendWhatsAppFeeReminder } from '@/lib/whatsapp';

// POST /api/fees/notify
// Triggers a WhatsApp fee payment reminder for an unpaid/partial member for a specific month.
export async function POST(req) {
    try {
        const user = await protect(req);
        requireAdmin(user);
        await connectDB();

        const tenantCtx = await resolveTenantContext(req, user, { required: user.role !== 'owner' });
        const body = await req.json();
        const { memberId, month, customPhone, savePhone = false } = body;

        if (!memberId) {
            return NextResponse.json({ message: 'Member ID is required' }, { status: 400 });
        }

        if (!month || !/^\d{4}-\d{2}$/.test(month)) {
            return NextResponse.json({ message: 'Valid month (YYYY-MM) is required' }, { status: 400 });
        }

        const member = await Member.findById(memberId);
        assertTenantAccess(member, tenantCtx);

        // Check fee status for the requested month
        let feeRec = (member.fees || []).find((f) => f.month === month);
        if (feeRec && feeRec.status === 'paid') {
            return NextResponse.json(
                { message: `${member.name} has already paid the fee for ${month}.` },
                { status: 400 }
            );
        }

        const targetPhone = (customPhone || member.parentWhatsapp || member.phone || '').trim();
        if (!targetPhone) {
            return NextResponse.json(
                {
                    code: 'NO_PHONE',
                    message: `No WhatsApp or phone number saved for ${member.name}. Please add a parent WhatsApp number first.`
                },
                { status: 400 }
            );
        }

        const totalFee = feeRec ? Number(feeRec.amount) || 0 : Number(member.monthlyFee) || 0;
        const paidAmount = feeRec ? Number(feeRec.paidAmount) || 0 : 0;
        const dueAmount = Math.max(0, totalFee - paidAmount);
        const isPartial = feeRec?.status === 'partial';

        let academyName = '';
        if (member.academy) {
            const academyDoc = await Academy.findById(member.academy).select('name').lean();
            academyName = academyDoc?.name || '';
        }

        const result = await sendWhatsAppFeeReminder({
            to: targetPhone,
            studentName: member.name,
            parentName: member.parentName || '',
            month,
            dueAmount,
            academyName,
            isPartial
        });

        if (!result.ok) {
            return NextResponse.json(
                { code: result.code || 'WHATSAPP_ERROR', message: result.error },
                { status: 400 }
            );
        }

        // Save parent WhatsApp number if admin supplied one and asked to save
        if (customPhone && savePhone) {
            member.parentWhatsapp = customPhone.trim();
        }

        // Record notification timestamp & count on the month's fee subdocument
        const now = new Date();
        if (feeRec) {
            feeRec.lastNotifiedAt = now;
            feeRec.notifyCount = (Number(feeRec.notifyCount) || 0) + 1;
        } else {
            member.fees.push({
                month,
                amount: totalFee,
                paidAmount: 0,
                status: 'pending',
                paymentMethod: 'cash',
                paidDate: null,
                remarks: '',
                lastNotifiedAt: now,
                notifyCount: 1
            });
            feeRec = member.fees[member.fees.length - 1];
        }

        await member.save();

        return NextResponse.json({
            mode: result.mode,
            sent: result.sent,
            messageId: result.messageId || null,
            to: result.to,
            message: result.message,
            waMeUrl: result.waMeUrl,
            warning: result.error || null,
            lastNotifiedAt: feeRec.lastNotifiedAt,
            notifyCount: feeRec.notifyCount
        });
    } catch (error) {
        console.error('Error sending fee WhatsApp notification:', error);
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
