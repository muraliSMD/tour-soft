import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Tournament from '@/models/Tournament';
import Registration from '@/models/Registration';
import PlayerProfile from '@/models/PlayerProfile';
import Member from '@/models/Member';
import User from '@/models/User';
import '@/models/Academy';
import { protect } from '@/lib/auth';
import { resolveTenantContext, assertTenantAccess, TenantError } from '@/lib/tenant';
import { findTournamentByIdOrSlug } from '@/lib/tournamentSlug';
import { findSameDateConflicts, buildMemberIdentityKey } from '@/lib/tournamentSchedule';
import { computeGlobalPlayerRankings } from '@/lib/playerRanking';

// GET /api/tournaments/[id]/eligible-players
// Returns the searchable player pool for adding teams to this tournament:
// - Internal/Membership tournaments (`registrationScope === 'internal'`): active academy Members (split into Membership Players & Training Students)
// - Common tournaments (`open` / `city`): all registered Player Directory accounts (with unique email)
export async function GET(req, { params }) {
    try {
        const user = await protect(req);
        await connectDB();

        const isAdminOrOwner = user.role === 'owner' || user.role === 'admin';
        const { id: rawTournamentId } = await params;
        const tournament = await findTournamentByIdOrSlug(Tournament, rawTournamentId, {
            populate: { path: 'academy', select: 'name location tenantId' }
        });

        if (!tournament) {
            return NextResponse.json({ message: 'Tournament not found' }, { status: 404 });
        }

        if (isAdminOrOwner) {
            const tenantCtx = await resolveTenantContext(req, user, { required: user.role !== 'owner' });
            assertTenantAccess(tournament, tenantCtx);
        }

        const [existingRegs, conflicts] = await Promise.all([
            Registration.find({
                tournament: tournament._id,
                status: { $ne: 'rejected' }
            })
                .populate('user', 'email')
                .select('user teamMembers')
                .lean(),
            findSameDateConflicts(tournament)
        ]);

        const registeredEmails = new Set();
        const registeredUserIds = new Set();
        const registeredMemberKeys = new Set();
        for (const reg of existingRegs) {
            const hasPendingPartner = (reg.teamMembers || []).some((m) => m?.inviteStatus === 'pending');
            if (reg.user && !hasPendingPartner) {
                const uId = typeof reg.user === 'object' ? String(reg.user._id) : String(reg.user);
                registeredUserIds.add(uId);
                if (typeof reg.user === 'object' && reg.user.email) {
                    registeredEmails.add(reg.user.email.trim().toLowerCase());
                }
            }
            for (const m of reg.teamMembers || []) {
                // Pending partner invites do not lock a player until they accept
                if (m?.inviteStatus === 'pending' || m?.inviteStatus === 'declined') continue;
                if (m?.email) registeredEmails.add(m.email.trim().toLowerCase());
                const mKey = buildMemberIdentityKey(m?.name, m?.phone);
                if (mKey) registeredMemberKeys.add(mKey);
            }
        }

        const isInternal = tournament.registrationScope === 'internal';

        if (isInternal) {
            const members = await Member.find({
                tenantId: tournament.tenantId,
                status: 'active'
            })
                .select('name email phone type batch category')
                .sort({ name: 1 })
                .lean();

            const data = members.map((m) => {
                const normEmail = (m.email || '').trim().toLowerCase();
                const memberKey = buildMemberIdentityKey(m.name, m.phone);
                const alreadyRegistered = Boolean(
                    (normEmail && registeredEmails.has(normEmail)) ||
                    (memberKey && registeredMemberKeys.has(memberKey))
                );
                const scheduleConflict = !alreadyRegistered
                    ? ((normEmail && conflicts.conflictByEmail.get(normEmail)) ||
                       (memberKey && conflicts.conflictByMemberKey.get(memberKey)) ||
                       null)
                    : null;

                return {
                    _id: String(m._id),
                    memberId: String(m._id),
                    name: m.name,
                    email: normEmail,
                    phone: m.phone || '',
                    memberType: m.type === 'training' ? 'training' : 'membership',
                    batch: m.batch || '',
                    category: m.category || '',
                    city: tournament.academy?.location?.city || '',
                    alreadyRegistered,
                    scheduleConflict
                };
            });

            return NextResponse.json({
                success: true,
                poolType: 'internal',
                registrationScope: tournament.registrationScope,
                count: data.length,
                data
            });
        }

        // Common tournament (open / city): ensure all active player Users have PlayerProfiles synced
        const [playerUsers, profiles, globalRankings] = await Promise.all([
            User.find({ role: 'player', isActive: { $ne: false } })
                .select('_id name email phone city')
                .lean(),
            PlayerProfile.find({
                isActive: { $ne: false },
                user: { $ne: null }
            })
                .populate('academy', 'name location')
                .select('user name email phone city academy academyName skillLevel')
                .sort({ name: 1 })
                .lean(),
            computeGlobalPlayerRankings()
        ]);

        const seenEmails = new Set();
        const data = [];

        for (const p of profiles) {
            const normEmail = (p.email || '').trim().toLowerCase();
            if (!normEmail || seenEmails.has(normEmail)) continue;
            seenEmails.add(normEmail);
            const alreadyRegistered = Boolean(
                registeredEmails.has(normEmail) ||
                (p.user && registeredUserIds.has(String(p.user)))
            );
            const scheduleConflict = !alreadyRegistered
                ? (conflicts.conflictByEmail.get(normEmail) ||
                   (p.user ? conflicts.conflictByUserId.get(String(p.user)) : null) ||
                   null)
                : null;
            const ranking = globalRankings.statsByProfileId.get(String(p._id));
            data.push({
                _id: String(p._id),
                playerProfileId: String(p._id),
                userId: p.user ? String(p.user) : null,
                name: p.name,
                email: normEmail,
                phone: p.phone || '',
                city: p.city || p.academy?.location?.city || '',
                academyName: p.academy?.name || p.academyName || '',
                skillLevel: p.skillLevel || 'Intermediate',
                rank: ranking?.rank || null,
                rankingPoints: ranking?.rankingPoints || 0,
                alreadyRegistered,
                scheduleConflict
            });
        }

        // Include any verified player User whose PlayerProfile hasn't been synced yet
        for (const u of playerUsers) {
            const normEmail = (u.email || '').trim().toLowerCase();
            if (!normEmail || seenEmails.has(normEmail)) continue;
            seenEmails.add(normEmail);
            const alreadyRegistered = Boolean(
                registeredEmails.has(normEmail) ||
                registeredUserIds.has(String(u._id))
            );
            const scheduleConflict = !alreadyRegistered
                ? (conflicts.conflictByEmail.get(normEmail) ||
                   conflicts.conflictByUserId.get(String(u._id)) ||
                   null)
                : null;
            data.push({
                _id: String(u._id),
                playerProfileId: null,
                userId: String(u._id),
                name: u.name,
                email: normEmail,
                phone: u.phone || '',
                city: u.city || '',
                academyName: '',
                skillLevel: 'Intermediate',
                rank: null,
                rankingPoints: 0,
                alreadyRegistered,
                scheduleConflict
            });
        }

        data.sort((a, b) => (a.name || '').localeCompare(b.name || ''));

        return NextResponse.json({
            success: true,
            poolType: 'directory',
            registrationScope: tournament.registrationScope || 'open',
            count: data.length,
            data
        });
    } catch (error) {
        console.error('Error fetching eligible tournament players:', error);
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
