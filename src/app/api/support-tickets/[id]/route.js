import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import SupportTicket from '@/models/SupportTicket';
import Notification from '@/models/Notification';
import { protect } from '@/lib/auth';
import { resolveTenantContext, TenantError } from '@/lib/tenant';
import { emitLiveUpdate } from '@/lib/liveEvents';

async function authorizeTicketAccess(ticket, req, user) {
    if (!ticket) return false;
    if (user.role === 'owner') return true;
    if (String(ticket.createdBy) === String(user._id)) return true;

    if (user.role === 'admin' || user.role === 'referee') {
        const tenantCtx = await resolveTenantContext(req, user, { required: false });
        if (tenantCtx.tenantId && ticket.tenantId === tenantCtx.tenantId) {
            return true;
        }
    }
    return false;
}

export async function GET(req, { params }) {
    try {
        const user = await protect(req);
        await connectDB();

        const { id } = await params;
        const ticket = await SupportTicket.findById(id).lean();
        if (!ticket) {
            return NextResponse.json({ message: 'Support ticket not found' }, { status: 404 });
        }

        const allowed = await authorizeTicketAccess(ticket, req, user);
        if (!allowed) {
            return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
        }

        return NextResponse.json({ success: true, data: ticket });
    } catch (error) {
        console.error('Error loading support ticket:', error);
        const status = error instanceof TenantError ? error.status : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}

// PATCH /api/support-tickets/[id]
// Add a reply message and/or update status (Super Admin can update status & reply; ticket creator/admin can reply or close)
export async function PATCH(req, { params }) {
    try {
        const user = await protect(req);
        await connectDB();

        const { id } = await params;
        const ticket = await SupportTicket.findById(id);
        if (!ticket) {
            return NextResponse.json({ message: 'Support ticket not found' }, { status: 404 });
        }

        const allowed = await authorizeTicketAccess(ticket, req, user);
        if (!allowed) {
            return NextResponse.json({ message: 'Forbidden' }, { status: 403 });
        }

        const body = await req.json();
        const replyMessage = typeof body?.replyMessage === 'string' ? body.replyMessage.trim() : '';
        const nextStatus = body?.status;

        let changed = false;

        if (replyMessage) {
            ticket.messages.push({
                sender: user._id,
                senderName: user.name,
                senderRole: user.role,
                message: replyMessage
            });
            ticket.lastReplyByRole = user.role;
            ticket.lastReplyAt = new Date();
            if (user.role === 'owner' && ticket.status === 'open') {
                ticket.status = 'in_progress';
            }
            changed = true;
        }

        if (nextStatus && ['open', 'in_progress', 'resolved', 'closed'].includes(nextStatus)) {
            if (user.role === 'owner' || nextStatus === 'closed' || nextStatus === 'open') {
                ticket.status = nextStatus;
                if (nextStatus === 'resolved' || nextStatus === 'closed') {
                    ticket.resolvedAt = new Date();
                } else {
                    ticket.resolvedAt = null;
                }
                changed = true;
            }
        }

        if (!changed) {
            return NextResponse.json({ message: 'Nothing to update' }, { status: 400 });
        }

        await ticket.save();

        // Send dynamic notification to the other party
        try {
            if (user.role === 'owner') {
                await Notification.create({
                    type: 'support_reply',
                    title: `Support Update: ${ticket.ticketNumber}`,
                    message: replyMessage
                        ? `Super Admin replied on "${ticket.subject}": ${replyMessage}`
                        : `Ticket "${ticket.subject}" status changed to ${ticket.status.replace('_', ' ')}`,
                    href: '/dashboard/support',
                    targetUsers: [ticket.createdBy],
                    targetTenantId: ticket.tenantId || null
                });
            } else {
                await Notification.create({
                    type: 'support_ticket',
                    title: `Ticket Reply: ${ticket.ticketNumber}`,
                    message: `${user.name} (${ticket.academyName || user.role}) replied on "${ticket.subject}"`,
                    href: '/dashboard/support',
                    targetRoles: ['owner']
                });
            }
            emitLiveUpdate({ type: 'support-ticket-updated' });
        } catch (notifErr) {
            console.warn('Support ticket reply notification failed:', notifErr.message);
        }

        return NextResponse.json({
            success: true,
            data: ticket
        });
    } catch (error) {
        console.error('Error updating support ticket:', error);
        const status = error instanceof TenantError ? error.status : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
