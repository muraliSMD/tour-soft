import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import SupportTicket from '@/models/SupportTicket';
import Academy from '@/models/Academy';
import Notification from '@/models/Notification';
import { protect } from '@/lib/auth';
import { resolveTenantContext, TenantError } from '@/lib/tenant';
import { emitLiveUpdate } from '@/lib/liveEvents';

// GET /api/support-tickets
// - Super Admin (owner): sees all support tickets across all academies & users
// - Academy Admin / Referee: sees tickets for their academy tenant (or created by them)
// - Player: sees tickets created by themselves
export async function GET(req) {
    try {
        const user = await protect(req);
        await connectDB();

        const { searchParams } = new URL(req.url);
        const statusFilter = searchParams.get('status') || 'all';

        const query = {};
        if (statusFilter !== 'all' && ['open', 'in_progress', 'resolved', 'closed'].includes(statusFilter)) {
            query.status = statusFilter;
        }

        if (user.role === 'owner') {
            const tenantParam = searchParams.get('tenantId')?.trim();
            if (tenantParam) query.tenantId = tenantParam;
        } else if (user.role === 'admin' || user.role === 'referee') {
            const tenantCtx = await resolveTenantContext(req, user, { required: false });
            if (tenantCtx.tenantId) {
                query.$or = [{ tenantId: tenantCtx.tenantId }, { createdBy: user._id }];
            } else {
                query.createdBy = user._id;
            }
        } else {
            query.createdBy = user._id;
        }

        const tickets = await SupportTicket.find(query)
            .sort({ updatedAt: -1 })
            .limit(100)
            .lean();

        return NextResponse.json({
            success: true,
            count: tickets.length,
            data: tickets
        });
    } catch (error) {
        console.error('Error fetching support tickets:', error);
        const status = error instanceof TenantError
            ? error.status
            : error.message?.includes('Not authorized')
                ? 401
                : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}

// POST /api/support-tickets
// Raise a new support ticket to Super Admin
export async function POST(req) {
    try {
        const user = await protect(req);
        await connectDB();

        const body = await req.json();
        const subject = typeof body?.subject === 'string' ? body.subject.trim() : '';
        const description = typeof body?.description === 'string' ? body.description.trim() : '';
        const category = typeof body?.category === 'string' ? body.category.trim() : 'Other';
        const priority = ['low', 'medium', 'high', 'urgent'].includes(body?.priority)
            ? body.priority
            : 'medium';
        const contactPhone = typeof body?.contactPhone === 'string'
            ? body.contactPhone.trim()
            : (user.phone || '');

        if (!subject || !description) {
            return NextResponse.json(
                { message: 'Subject and description are required to raise a support ticket.' },
                { status: 400 }
            );
        }

        const tenantCtx = await resolveTenantContext(req, user, { required: false });
        let academy = tenantCtx.academy || null;
        if (!academy && tenantCtx.tenantId) {
            academy = await Academy.findOne({ tenantId: tenantCtx.tenantId }).select('_id name tenantId');
        }

        const ticket = await SupportTicket.create({
            tenantId: tenantCtx.tenantId || user.tenantId || null,
            academy: academy?._id || null,
            academyName: academy?.name || user.academyName || '',
            createdBy: user._id,
            createdByName: user.name,
            createdByEmail: user.email,
            contactPhone,
            subject,
            category,
            priority,
            description,
            status: 'open',
            lastReplyByRole: user.role,
            lastReplyAt: new Date(),
            messages: [
                {
                    sender: user._id,
                    senderName: user.name,
                    senderRole: user.role,
                    message: description
                }
            ]
        });

        // Notify Super Admin dynamically
        try {
            const originLabel = ticket.academyName
                ? `${ticket.academyName} (${ticket.createdByName})`
                : ticket.createdByName;
            await Notification.create({
                type: 'support_ticket',
                title: `New Support Ticket ${ticket.ticketNumber}`,
                message: `${originLabel}: ${ticket.subject} [${ticket.priority.toUpperCase()}]`,
                href: '/dashboard/support',
                targetRoles: ['owner'],
                dedupeKey: `ticket-${ticket._id}-created`
            });
            emitLiveUpdate({ type: 'support-ticket-created', tournamentId: null });
        } catch (notifErr) {
            console.warn('Support ticket notification failed:', notifErr.message);
        }

        return NextResponse.json({
            success: true,
            message: `Support ticket ${ticket.ticketNumber} raised. Our Super Admin team will connect with you shortly.`,
            data: ticket
        }, { status: 201 });
    } catch (error) {
        console.error('Error creating support ticket:', error);
        const status = error instanceof TenantError
            ? error.status
            : error.message?.includes('Not authorized')
                ? 401
                : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
