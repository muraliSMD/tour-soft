import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Registration from '@/models/Registration';
import Match from '@/models/Match';
import Member from '@/models/Member';
import DemoRequest from '@/models/DemoRequest';
import Tournament from '@/models/Tournament';
import '@/models/Academy';
import { protect } from '@/lib/auth';
import { resolveTenantContext, withTenantFilter, TenantError } from '@/lib/tenant';

// GET /api/notifications - Live tenant-scoped actionable notifications
export async function GET(req) {
    try {
        const user = await protect(req);
        await connectDB();

        const notifications = [];

        if (user.role === 'owner' || user.role === 'admin') {
            const tenantCtx = await resolveTenantContext(req, user, { required: user.role !== 'owner' });

            // 0. New Demo Requests (Platform Owner only)
            if (user.role === 'owner') {
                const newDemos = await DemoRequest.find({ status: 'new' })
                    .sort({ createdAt: -1 })
                    .limit(5);

                for (const d of newDemos) {
                    notifications.push({
                        id: `demo-${d._id}`,
                        type: 'demo',
                        title: `New ${d.plan} Demo Request`,
                        message: `${d.name} (${d.academyName}, ${d.city}) requested a demo`,
                        href: '/dashboard/demo-requests',
                        createdAt: d.createdAt
                    });
                }
            }

            // 1. Pending tournament registrations
            const pendingRegs = await Registration.find(
                withTenantFilter(tenantCtx.tenantId, { status: 'pending' })
            )
                .populate('tournament', 'title')
                .sort({ createdAt: -1 })
                .limit(5);

            for (const reg of pendingRegs) {
                notifications.push({
                    id: `reg-${reg._id}`,
                    type: 'registration',
                    title: 'Pending Team Registration',
                    message: `${reg.teamName} registered for ${reg.tournament?.title || 'a tournament'}`,
                    href: reg.tournament?._id ? `/dashboard/tournaments/${reg.tournament._id}/registrations` : '/dashboard/teams',
                    createdAt: reg.createdAt
                });
            }

            // 2. Live / in-progress matches
            const liveMatches = await Match.find(
                withTenantFilter(tenantCtx.tenantId, { status: 'in-progress' })
            )
                .populate('tournament', 'title')
                .sort({ updatedAt: -1 })
                .limit(5);

            for (const match of liveMatches) {
                notifications.push({
                    id: `match-${match._id}`,
                    type: 'match',
                    title: 'Match In Progress',
                    message: `${match.team1?.name} vs ${match.team2?.name} (${match.team1?.score}-${match.team2?.score})`,
                    href: `/dashboard/matches/${match._id}/score`,
                    createdAt: match.updatedAt
                });
            }

            // 3. Pending indoor player fees for current month
            const currentMonth = new Date().toISOString().slice(0, 7);
            const pendingFeeMembers = await Member.find(
                withTenantFilter(tenantCtx.tenantId, {
                    status: 'active',
                    fees: { $elemMatch: { month: currentMonth, status: 'pending' } }
                })
            )
                .select('name')
                .limit(5);

            for (const m of pendingFeeMembers) {
                notifications.push({
                    id: `fee-${m._id}-${currentMonth}`,
                    type: 'fee',
                    title: 'Pending Monthly Fee',
                    message: `${m.name} has a pending fee for ${currentMonth}`,
                    href: `/dashboard/indoor-players/${m._id}`,
                    createdAt: new Date()
                });
            }

            // 4. Cross-academy new tournaments (so other academies get notified and can share registration links)
            const otherAcademyFilter = {
                status: { $in: ['Draft', 'Active'] },
                ...(tenantCtx.tenantId ? { tenantId: { $ne: tenantCtx.tenantId } } : {})
            };

            const partnerTournaments = await Tournament.find(otherAcademyFilter)
                .populate('academy', 'name')
                .sort({ createdAt: -1 })
                .limit(5)
                .lean();

            for (const t of partnerTournaments) {
                const hostName = t.academy?.name || 'Partner Academy';
                notifications.push({
                    id: `partner-tour-${t._id}`,
                    type: 'community_tournament',
                    title: `New Tournament by ${hostName}`,
                    message: `${t.title} (${t.game}${t.event ? ` · ${t.event}` : ''}) — Share registration link with your players`,
                    href: '/dashboard/community-tournaments',
                    sharePath: `/register/${t._id}`,
                    tournamentTitle: t.title,
                    academyName: hostName,
                    startDate: t.startDate,
                    createdAt: t.createdAt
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
                .limit(8);

            for (const match of assignedMatches) {
                notifications.push({
                    id: `ref-match-${match._id}`,
                    type: 'match',
                    title: match.status === 'in-progress' ? 'Live Assigned Match' : 'Upcoming Assigned Match',
                    message: `${match.team1?.name} vs ${match.team2?.name} — ${match.tournament?.title || 'Tournament'}`,
                    href: `/dashboard/matches/${match._id}/score`,
                    createdAt: match.updatedAt
                });
            }
        } else {
            // Player notifications: active tournament alerts, matches to play, and registration updates
            const regQuery = user.email
                ? {
                    $or: [
                        { user: user._id },
                        { 'teamMembers.email': { $regex: new RegExp(`^${user.email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') } }
                    ]
                }
                : { user: user._id };

            const myRegs = await Registration.find(regQuery)
                .populate('tournament', 'title status startDate')
                .sort({ updatedAt: -1 })
                .limit(10);

            const activeRegs = myRegs.filter(
                (r) => r.tournament && r.tournament.status === 'Active' && r.status !== 'rejected'
            );

            for (const reg of activeRegs) {
                const tId = reg.tournament._id;
                notifications.push({
                    id: `player-active-tour-${reg._id}`,
                    type: 'tournament',
                    title: 'Tournament is LIVE!',
                    message: `${reg.tournament.title} has started. Tap to view your matches, pools & brackets.`,
                    href: `/dashboard/player/${tId}`,
                    createdAt: reg.updatedAt
                });

                // Find upcoming or live matches for this player's team
                const teamMatches = await Match.find({
                    tournament: tId,
                    status: { $in: ['in-progress', 'pending'] },
                    $or: [
                        { 'team1.name': reg.teamName },
                        { 'team2.name': reg.teamName }
                    ]
                })
                    .sort({ status: 1, round: 1, matchNumber: 1 })
                    .limit(4);

                for (const m of teamMatches) {
                    const opponent = m.team1?.name === reg.teamName ? m.team2?.name : m.team1?.name;
                    notifications.push({
                        id: `player-match-${m._id}`,
                        type: 'match',
                        title: m.status === 'in-progress' ? 'Your Match is LIVE!' : 'Match to Play',
                        message: `${reg.teamName} vs ${opponent || 'TBD'} (${m.group || `Round ${m.round || 1}`}) — ${reg.tournament.title}`,
                        href: `/dashboard/player/${tId}`,
                        createdAt: m.updatedAt
                    });
                }
            }

            for (const reg of myRegs.slice(0, 5)) {
                notifications.push({
                    id: `player-reg-${reg._id}`,
                    type: 'registration',
                    title: `Registration ${reg.status}`,
                    message: `${reg.teamName} in ${reg.tournament?.title || 'Tournament'} is ${reg.status}`,
                    href: reg.tournament?._id ? `/dashboard/player/${reg.tournament._id}` : '/dashboard/player',
                    createdAt: reg.updatedAt
                });
            }
        }

        return NextResponse.json({
            count: notifications.length,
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
