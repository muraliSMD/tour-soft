import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Registration from '@/models/Registration';
import Match from '@/models/Match';
import Member from '@/models/Member';
import DemoRequest from '@/models/DemoRequest';
import Tournament from '@/models/Tournament';
import SupportTicket from '@/models/SupportTicket';
import Notification from '@/models/Notification';
import NotificationState from '@/models/NotificationState';
import '@/models/Academy';
import { protect } from '@/lib/auth';
import { resolveTenantContext, withTenantFilter, TenantError } from '@/lib/tenant';
import { ensureTournamentSlugs } from '@/lib/tournamentSlug';

// GET /api/notifications - Dynamic, role- & tournament-admin-scoped actionable notifications
export async function GET(req) {
    try {
        const user = await protect(req);
        await connectDB();

        const userState = await NotificationState.findOne({ user: user._id }).lean();
        const readSet = new Set(userState?.readIds || []);
        const clearedSet = new Set(userState?.clearedIds || []);

        const notifications = [];
        const seenIds = new Set();
        const pushUnique = (item) => {
            if (!item?.id || seenIds.has(item.id) || clearedSet.has(item.id)) return;
            seenIds.add(item.id);
            const { _persistedRead, ...cleanItem } = item;
            notifications.push({
                ...cleanItem,
                isRead: Boolean(_persistedRead || readSet.has(item.id))
            });
        };

        if (user.role === 'owner') {
            // ------------------------------------------------------------------
            // SUPER ADMIN ONLY: Demo Requests & Support Tickets (no academy fees/matches/regs)
            // ------------------------------------------------------------------
            const [newDemos, openTickets, persistedOwnerNotifs] = await Promise.all([
                DemoRequest.find({ status: 'new' }).sort({ createdAt: -1 }).limit(5).lean(),
                SupportTicket.find({ status: { $in: ['open', 'in_progress'] } })
                    .sort({ updatedAt: -1 })
                    .limit(10)
                    .lean(),
                Notification.find({
                    $or: [{ targetUsers: user._id }, { targetRoles: 'owner' }],
                    type: { $in: ['support_ticket', 'support_reply', 'demo'] }
                })
                    .sort({ createdAt: -1 })
                    .limit(15)
                    .lean()
            ]);

            for (const tkt of openTickets) {
                const who = tkt.academyName
                    ? `${tkt.academyName} (${tkt.createdByName || 'Admin'})`
                    : (tkt.createdByName || 'User');
                pushUnique({
                    id: `support-${tkt._id}`,
                    type: 'support_ticket',
                    title: `Support Ticket ${tkt.ticketNumber} (${tkt.priority})`,
                    message: `${who}: ${tkt.subject}`,
                    href: '/dashboard/support',
                    createdAt: tkt.updatedAt || tkt.createdAt
                });
            }

            for (const d of newDemos) {
                pushUnique({
                    id: `demo-${d._id}`,
                    type: 'demo',
                    title: `New ${d.plan} Demo Request`,
                    message: `${d.name} (${d.academyName}, ${d.city}) requested a demo`,
                    href: '/dashboard/demo-requests',
                    createdAt: d.createdAt
                });
            }

            for (const pn of persistedOwnerNotifs) {
                pushUnique({
                    id: pn.dedupeKey || `notif-${pn._id}`,
                    notificationDocId: String(pn._id),
                    _persistedRead: Array.isArray(pn.readBy) && pn.readBy.some((r) => String(r) === String(user._id)),
                    type: pn.type,
                    title: pn.title,
                    message: pn.message,
                    href: pn.href || '/dashboard/support',
                    createdAt: pn.createdAt
                });
            }
        } else if (user.role === 'admin') {
            const tenantCtx = await resolveTenantContext(req, user, { required: true });

            // ------------------------------------------------------------------
            // B. PARTICULAR TOURNAMENT ADMIN SCOPED NOTIFICATIONS
            // Only send tournament registrations & live match alerts to THAT tournament's admin
            // (plus academy admins when the tournament was created by the platform owner)
            // ------------------------------------------------------------------
            const tournamentFilter = withTenantFilter(tenantCtx.tenantId, {});
            const tenantTournaments = await Tournament.find(tournamentFilter)
                .select('_id title slug user tenantId status')
                .populate('user', 'role')
                .lean();
            await ensureTournamentSlugs(Tournament, tenantTournaments);

            const managedTournamentIds = [];
            const tournamentById = new Map();
            for (const t of tenantTournaments) {
                tournamentById.set(String(t._id), t);
                const creatorId = t.user?._id ? String(t.user._id) : String(t.user || '');
                const creatorRole = t.user?.role || '';
                const isParticularAdmin =
                    creatorId === String(user._id) ||
                    creatorRole === 'owner';
                if (isParticularAdmin) {
                    managedTournamentIds.push(t._id);
                }
            }

            if (managedTournamentIds.length > 0) {
                const [pendingRegs, liveMatches] = await Promise.all([
                    Registration.find({
                        tournament: { $in: managedTournamentIds },
                        status: 'pending'
                    })
                        .sort({ createdAt: -1 })
                        .limit(8)
                        .lean(),
                    Match.find({
                        tournament: { $in: managedTournamentIds },
                        status: 'in-progress'
                    })
                        .sort({ updatedAt: -1 })
                        .limit(5)
                        .lean()
                ]);

                for (const reg of pendingRegs) {
                    const tour = tournamentById.get(String(reg.tournament));
                    const tKey = tour?.slug || reg.tournament;
                    pushUnique({
                        id: `reg-${reg._id}`,
                        type: 'registration',
                        title: 'Pending Team Registration',
                        message: `${reg.teamName} registered for ${tour?.title || 'your tournament'}`,
                        href: `/dashboard/tournaments/${tKey}/registrations`,
                        createdAt: reg.createdAt
                    });
                }

                for (const match of liveMatches) {
                    const tour = tournamentById.get(String(match.tournament));
                    pushUnique({
                        id: `match-${match._id}`,
                        type: 'match',
                        title: 'Match In Progress',
                        message: `${match.team1?.name} vs ${match.team2?.name} (${match.team1?.score ?? 0}-${match.team2?.score ?? 0}) • ${tour?.title || ''}`,
                        href: `/dashboard/matches/${match._id}/score`,
                        createdAt: match.updatedAt
                    });
                }
            }

            // ------------------------------------------------------------------
            // C. UNPAID MONTHLY FEES FOR ACADEMY OWNER / ADMIN
            // Notifies academy admin (or owner inside a tenant) about members/students
            // who have not paid the current month's fee
            // ------------------------------------------------------------------
            if (tenantCtx.tenantId) {
                const currentMonth = new Date().toISOString().slice(0, 7);
                const nowEnd = new Date(Date.UTC(
                    Number(currentMonth.slice(0, 4)),
                    Number(currentMonth.slice(5, 7)),
                    0, 23, 59, 59, 999
                ));

                const activeMembers = await Member.find({
                    tenantId: tenantCtx.tenantId,
                    status: 'active',
                    joiningDate: { $lte: nowEnd }
                })
                    .select('name slug type monthlyFee fees')
                    .lean();

                const unpaidMembers = [];
                for (const m of activeMembers) {
                    const feeRec = (m.fees || []).find((f) => f.month === currentMonth);
                    const totalFee = feeRec ? (Number(feeRec.amount) || 0) : (Number(m.monthlyFee) || 0);
                    const paidAmount = feeRec ? (Number(feeRec.paidAmount) || 0) : 0;
                    const status = feeRec?.status || 'pending';

                    const isUnpaid =
                        status === 'partial' ||
                        (status === 'pending' && (Boolean(feeRec) || totalFee > 0));

                    if (isUnpaid) {
                        const dueAmount = Math.max(0, totalFee - paidAmount);
                        unpaidMembers.push({
                            ...m,
                            feeStatus: status,
                            dueAmount
                        });
                    }
                }

                if (unpaidMembers.length > 0) {
                    const totalDue = unpaidMembers.reduce((sum, u) => sum + u.dueAmount, 0);
                    pushUnique({
                        id: `fee-summary-${tenantCtx.tenantId}-${currentMonth}`,
                        type: 'fee_unpaid',
                        title: `Unpaid Fees (${unpaidMembers.length} ${unpaidMembers.length === 1 ? 'Member' : 'Members'})`,
                        message: `${unpaidMembers.length} member${unpaidMembers.length === 1 ? '' : 's'} have unpaid fees for ${currentMonth}${totalDue > 0 ? ` (₹${totalDue.toLocaleString('en-IN')} due)` : ''}. Send WhatsApp reminders.`,
                        href: '/dashboard/fees',
                        createdAt: new Date()
                    });

                    for (const m of unpaidMembers.slice(0, 4)) {
                        pushUnique({
                            id: `fee-${m._id}-${currentMonth}`,
                            type: 'fee_unpaid',
                            title: `Fee ${m.feeStatus === 'partial' ? 'Partial' : 'Pending'}: ${m.name}`,
                            message: `${m.name} (${m.type === 'training' ? 'Training Student' : 'Member'}) has not paid ${currentMonth}${m.dueAmount > 0 ? ` • ₹${m.dueAmount.toLocaleString('en-IN')} due` : ''}`,
                            href: '/dashboard/fees',
                            createdAt: new Date()
                        });
                    }
                }
            }

            // ------------------------------------------------------------------
            // D. CROSS-ACADEMY NEW TOURNAMENTS (Broadcast to ALL Academies)
            // ------------------------------------------------------------------
            const otherAcademyFilter = {
                status: { $in: ['Draft', 'Active'] },
                ...(tenantCtx.tenantId ? { tenantId: { $ne: tenantCtx.tenantId } } : {})
            };

            const partnerTournaments = await Tournament.find(otherAcademyFilter)
                .populate('academy', 'name')
                .sort({ createdAt: -1 })
                .limit(6)
                .lean();
            await ensureTournamentSlugs(Tournament, partnerTournaments);

            for (const t of partnerTournaments) {
                const hostName = t.academy?.name || 'Partner Academy';
                const tKey = t.slug || t._id;
                pushUnique({
                    id: `partner-tour-${t._id}`,
                    type: 'community_tournament',
                    title: `New Tournament by ${hostName}`,
                    message: `${t.title} (${t.game}${t.event ? ` · ${t.event}` : ''}) — Share registration link with your players`,
                    href: '/dashboard/community-tournaments',
                    sharePath: `/register/${tKey}`,
                    tournamentTitle: t.title,
                    academyName: hostName,
                    startDate: t.startDate,
                    createdAt: t.createdAt
                });
            }

            // ------------------------------------------------------------------
            // E. PERSISTED EVENT NOTIFICATIONS (Unread for this user)
            // Covers targeted tournament registrations, all-academy new tournament blasts,
            // and Super Admin support ticket replies
            // ------------------------------------------------------------------
            const persistedOr = [
                { targetUsers: user._id },
                {
                    targetRoles: user.role,
                    $and: [
                        {
                            $or: [
                                { targetTenantId: null },
                                ...(tenantCtx.tenantId ? [{ targetTenantId: tenantCtx.tenantId }] : [])
                            ]
                        },
                        {
                            $or: [
                                { excludeTenantId: null },
                                ...(tenantCtx.tenantId ? [{ excludeTenantId: { $ne: tenantCtx.tenantId } }] : [])
                            ]
                        }
                    ]
                }
            ];

            const persistedNotifs = await Notification.find({
                $or: persistedOr
            })
                .sort({ createdAt: -1 })
                .limit(20)
                .lean();

            for (const pn of persistedNotifs) {
                pushUnique({
                    id: pn.dedupeKey || `notif-${pn._id}`,
                    notificationDocId: String(pn._id),
                    _persistedRead: Array.isArray(pn.readBy) && pn.readBy.some((r) => String(r) === String(user._id)),
                    type: pn.type,
                    title: pn.title,
                    message: pn.message,
                    href: pn.href || '/dashboard',
                    sharePath: pn.sharePath || undefined,
                    tournamentTitle: pn.tournamentTitle || undefined,
                    academyName: pn.academyName || undefined,
                    createdAt: pn.createdAt
                });
            }
        } else if (user.role === 'referee') {
            const tenantCtx = await resolveTenantContext(req, user, { required: false });
            const assignedMatches = await Match.find(
                withTenantFilter(tenantCtx.tenantId, {
                    referee: user._id,
                    status: { $in: ['pending', 'in-progress'] }
                })
            )
                .populate('tournament', 'title')
                .sort({ updatedAt: -1 })
                .limit(8)
                .lean();

            for (const match of assignedMatches) {
                pushUnique({
                    id: `ref-match-${match._id}`,
                    type: 'match',
                    title: match.status === 'in-progress' ? 'Live Assigned Match' : 'Upcoming Assigned Match',
                    message: `${match.team1?.name} vs ${match.team2?.name} — ${match.tournament?.title || 'Tournament'}`,
                    href: `/dashboard/matches/${match._id}/score`,
                    createdAt: match.updatedAt
                });
            }

            const persistedNotifs = await Notification.find({
                targetUsers: user._id
            })
                .sort({ createdAt: -1 })
                .limit(10)
                .lean();

            for (const pn of persistedNotifs) {
                pushUnique({
                    id: `notif-${pn._id}`,
                    notificationDocId: String(pn._id),
                    _persistedRead: Array.isArray(pn.readBy) && pn.readBy.some((r) => String(r) === String(user._id)),
                    type: pn.type,
                    title: pn.title,
                    message: pn.message,
                    href: pn.href || '/dashboard/support',
                    createdAt: pn.createdAt
                });
            }
        } else {
            // Player notifications: active tournament alerts, matches to play, registration updates, and support replies
            const regQuery = user.email
                ? {
                    $or: [
                        { user: user._id },
                        { 'teamMembers.email': { $regex: new RegExp(`^${user.email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') } }
                    ]
                }
                : { user: user._id };

            const myRegs = await Registration.find(regQuery)
                .populate('tournament', 'title slug status startDate')
                .sort({ updatedAt: -1 })
                .limit(10)
                .lean();

            const activeRegs = myRegs.filter(
                (r) => r.tournament && r.tournament.status === 'Active' && r.status !== 'rejected'
            );

            for (const reg of activeRegs) {
                const tId = reg.tournament._id;
                const tKey = reg.tournament.slug || tId;
                pushUnique({
                    id: `player-active-tour-${reg._id}`,
                    type: 'tournament',
                    title: 'Tournament is LIVE!',
                    message: `${reg.tournament.title} has started. Tap to view your matches, pools & brackets.`,
                    href: `/dashboard/player/${tKey}`,
                    createdAt: reg.updatedAt
                });

                const teamMatches = await Match.find({
                    tournament: tId,
                    status: { $in: ['in-progress', 'pending'] },
                    $or: [
                        { 'team1.name': reg.teamName },
                        { 'team2.name': reg.teamName }
                    ]
                })
                    .sort({ status: 1, round: 1, matchNumber: 1 })
                    .limit(4)
                    .lean();

                for (const m of teamMatches) {
                    const opponent = m.team1?.name === reg.teamName ? m.team2?.name : m.team1?.name;
                    pushUnique({
                        id: `player-match-${m._id}`,
                        type: 'match',
                        title: m.status === 'in-progress' ? 'Your Match is LIVE!' : 'Match to Play',
                        message: `${reg.teamName} vs ${opponent || 'TBD'} (${m.group || `Round ${m.round || 1}`}) — ${reg.tournament.title}`,
                        href: `/dashboard/player/${tKey}`,
                        createdAt: m.updatedAt
                    });
                }
            }

            for (const reg of myRegs.slice(0, 5)) {
                const regTKey = reg.tournament?.slug || reg.tournament?._id;
                pushUnique({
                    id: `player-reg-${reg._id}`,
                    type: 'registration',
                    title: `Registration ${reg.status}`,
                    message: `${reg.teamName} in ${reg.tournament?.title || 'Tournament'} is ${reg.status}`,
                    href: regTKey ? `/dashboard/player/${regTKey}` : '/dashboard/player',
                    createdAt: reg.updatedAt
                });
            }

            const persistedNotifs = await Notification.find({
                targetUsers: user._id
            })
                .sort({ createdAt: -1 })
                .limit(10)
                .lean();

            for (const pn of persistedNotifs) {
                pushUnique({
                    id: `notif-${pn._id}`,
                    notificationDocId: String(pn._id),
                    _persistedRead: Array.isArray(pn.readBy) && pn.readBy.some((r) => String(r) === String(user._id)),
                    type: pn.type,
                    title: pn.title,
                    message: pn.message,
                    href: pn.href || '/dashboard/support',
                    createdAt: pn.createdAt
                });
            }
        }

        // Sort unread first, then newest first
        notifications.sort((a, b) => {
            if (Boolean(a.isRead) !== Boolean(b.isRead)) {
                return a.isRead ? 1 : -1;
            }
            return new Date(b.createdAt || 0) - new Date(a.createdAt || 0);
        });

        const unreadCount = notifications.filter((n) => !n.isRead).length;

        return NextResponse.json({
            count: unreadCount,
            unreadCount,
            totalCount: notifications.length,
            data: notifications
        });
    } catch (error) {
        console.error('Error fetching notifications:', error);
        const status = error instanceof TenantError
            ? error.status
            : error.message?.includes('Not authorized')
                ? 401
                : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}

// PATCH /api/notifications - Read All, Read One, Clear All, or Clear One for current user
export async function PATCH(req) {
    try {
        const user = await protect(req);
        await connectDB();

        const body = await req.json();
        const {
            action,
            id,
            ids,
            notificationDocId,
            markAll = false
        } = body || {};

        const resolvedAction = action || (markAll ? 'read_all' : notificationDocId ? 'read_one' : null);

        if (!resolvedAction) {
            return NextResponse.json({ message: 'Nothing to update' }, { status: 400 });
        }

        const cleanIds = Array.isArray(ids)
            ? ids.map((x) => String(x || '').trim()).filter(Boolean)
            : [];
        const singleId = typeof id === 'string' && id.trim() ? id.trim() : null;

        if (resolvedAction === 'read_all') {
            await Promise.all([
                Notification.updateMany(
                    { readBy: { $ne: user._id } },
                    { $addToSet: { readBy: user._id } }
                ),
                cleanIds.length > 0
                    ? NotificationState.updateOne(
                        { user: user._id },
                        { $addToSet: { readIds: { $each: cleanIds } } },
                        { upsert: true }
                    )
                    : Promise.resolve()
            ]);
            return NextResponse.json({ success: true });
        }

        if (resolvedAction === 'read_one') {
            await Promise.all([
                notificationDocId
                    ? Notification.updateOne(
                        { _id: notificationDocId },
                        { $addToSet: { readBy: user._id } }
                    )
                    : Promise.resolve(),
                singleId
                    ? NotificationState.updateOne(
                        { user: user._id },
                        { $addToSet: { readIds: singleId } },
                        { upsert: true }
                    )
                    : Promise.resolve()
            ]);
            return NextResponse.json({ success: true });
        }

        if (resolvedAction === 'clear_all') {
            await Promise.all([
                Notification.updateMany(
                    { readBy: { $ne: user._id } },
                    { $addToSet: { readBy: user._id } }
                ),
                cleanIds.length > 0
                    ? NotificationState.updateOne(
                        { user: user._id },
                        {
                            $addToSet: {
                                clearedIds: { $each: cleanIds },
                                readIds: { $each: cleanIds }
                            }
                        },
                        { upsert: true }
                    )
                    : Promise.resolve()
            ]);
            return NextResponse.json({ success: true });
        }

        if (resolvedAction === 'clear_one') {
            if (!singleId && !notificationDocId) {
                return NextResponse.json({ message: 'Notification ID is required' }, { status: 400 });
            }
            await Promise.all([
                notificationDocId
                    ? Notification.updateOne(
                        { _id: notificationDocId },
                        { $addToSet: { readBy: user._id } }
                    )
                    : Promise.resolve(),
                singleId
                    ? NotificationState.updateOne(
                        { user: user._id },
                        {
                            $addToSet: {
                                clearedIds: singleId,
                                readIds: singleId
                            }
                        },
                        { upsert: true }
                    )
                    : Promise.resolve()
            ]);
            return NextResponse.json({ success: true });
        }

        return NextResponse.json({ message: 'Unsupported action' }, { status: 400 });
    } catch (error) {
        console.error('Error updating notifications:', error);
        return NextResponse.json({ message: error.message || 'Server error' }, { status: 500 });
    }
}
