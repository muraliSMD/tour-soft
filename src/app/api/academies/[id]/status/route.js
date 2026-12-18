import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Academy from '@/models/Academy';
import { protect } from '@/lib/auth';

function buildAcademyLookup(id) {
    if (/^[0-9a-fA-F]{24}$/.test(id)) return { _id: id };
    if (id.startsWith('ten_')) return { tenantId: id };
    return { slug: id };
}

// PATCH /api/academies/[id]/status
// Super Admin (role === 'owner') only:
// - Deactivate an academy tenant (blocks login & API access for academy admin & internal staff)
// - Activate an academy tenant & optionally mark manual subscription payment as active
export async function PATCH(request, { params }) {
    try {
        await connectDB();

        let user;
        try {
            user = await protect(request);
        } catch {
            return NextResponse.json({ success: false, error: 'Not authorized' }, { status: 401 });
        }

        if (!user || user.role !== 'owner') {
            return NextResponse.json(
                { success: false, error: 'Forbidden: Only Super Admin can activate or deactivate academy tenants.' },
                { status: 403 }
            );
        }

        const { id } = await params;
        const academy = await Academy.findOne(buildAcademyLookup(id));
        if (!academy) {
            return NextResponse.json({ success: false, error: 'Academy not found' }, { status: 404 });
        }

        const body = await request.json();
        const action = body?.action;

        if (!['activate', 'deactivate'].includes(action)) {
            return NextResponse.json(
                { success: false, error: 'Invalid action (expected "activate" or "deactivate")' },
                { status: 400 }
            );
        }

        const now = new Date();

        if (action === 'deactivate') {
            const reason = typeof body?.reason === 'string' ? body.reason.trim() : '';
            const subStatus = ['past_due', 'expired', 'cancelled'].includes(body?.subscriptionStatus)
                ? body.subscriptionStatus
                : null;

            academy.isActive = false;
            academy.deactivatedAt = now;
            academy.deactivatedReason = reason;
            if (subStatus) {
                academy.subscription = {
                    ...(academy.subscription?.toObject ? academy.subscription.toObject() : academy.subscription || {}),
                    status: subStatus
                };
            }

            await academy.save();

            return NextResponse.json({
                success: true,
                message: `Academy "${academy.name}" (${academy.tenantId}) has been deactivated. Academy admins and internal users can no longer log in.`,
                data: academy
            });
        }

        // action === 'activate'
        const activateSubscription = body?.activateSubscription !== false;
        const plan = ['Basic', 'Pro'].includes(body?.plan) ? body.plan : (academy.subscription?.plan || 'Pro');
        const durationDays = Number(body?.durationDays);
        const paymentReference = typeof body?.paymentReference === 'string' ? body.paymentReference.trim() : '';
        const manualNotes = typeof body?.manualNotes === 'string' ? body.manualNotes.trim() : '';

        academy.isActive = true;
        academy.activatedAt = now;
        academy.deactivatedReason = '';

        if (activateSubscription) {
            const existingSub = academy.subscription?.toObject
                ? academy.subscription.toObject()
                : (academy.subscription || {});

            let currentPeriodEnd = null;
            if (Number.isFinite(durationDays) && durationDays > 0) {
                currentPeriodEnd = new Date(now.getTime() + durationDays * 24 * 60 * 60 * 1000);
            }

            academy.subscription = {
                ...existingSub,
                plan,
                status: 'active',
                provider: 'manual',
                currentPeriodEnd,
                lastPaymentId: paymentReference || existingSub.lastPaymentId || `manual_${Date.now()}`,
                manuallyActivatedBy: user._id,
                manuallyActivatedAt: now,
                manualNotes
            };
        }

        await academy.save();

        return NextResponse.json({
            success: true,
            message: `Academy "${academy.name}" (${academy.tenantId}) is now active.`,
            data: academy
        });
    } catch (error) {
        console.error('Error updating academy tenant status:', error);
        return NextResponse.json({ success: false, error: error.message || 'Server error' }, { status: 500 });
    }
}
