import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Registration from '@/models/Registration';
import Match from '@/models/Match';
import Member from '@/models/Member';
import '@/models/Tournament';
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
            // Player notifications: registration status updates
            const myRegs = await Registration.find({ user: user._id })
                .populate('tournament', 'title')
                .sort({ updatedAt: -1 })
                .limit(5);

            for (const reg of myRegs) {
                notifications.push({
                    id: `player-reg-${reg._id}`,
                    type: 'registration',
                    title: `Registration ${reg.status}`,
                    message: `${reg.teamName} in ${reg.tournament?.title || 'Tournament'} is ${reg.status}`,
                    href: '/dashboard/player',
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
