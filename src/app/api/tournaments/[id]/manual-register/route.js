import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Registration from '@/models/Registration';
import Tournament from '@/models/Tournament';
import Member from '@/models/Member';
import User from '@/models/User';
import PlayerProfile from '@/models/PlayerProfile';
import { protect, requireAdmin } from '@/lib/auth';
import { resolveTenantContext, assertTenantAccess, TenantError } from '@/lib/tenant';
import { findTournamentByIdOrSlug } from '@/lib/tournamentSlug';
import { findSameDateConflicts, buildMemberIdentityKey } from '@/lib/tournamentSchedule';

function escapeRegex(value = '') {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function POST(req, { params }) {
    try {
        const user = await protect(req);
        requireAdmin(user);
        await connectDB();

        const tenantCtx = await resolveTenantContext(req, user, { required: user.role !== 'owner' });
        const { id: rawTournamentId } = await params;
        const tournament = await findTournamentByIdOrSlug(Tournament, rawTournamentId);
        assertTenantAccess(tournament, tenantCtx);
        const tournamentId = String(tournament._id);

        if (tournament.status === 'Completed') {
            return NextResponse.json({ message: 'Cannot add teams to a completed tournament' }, { status: 400 });
        }

        const body = await req.json();
        const { teamName, teamMembers, paymentAmount, city } = body;

        const cleanTeamName = typeof teamName === 'string' ? teamName.trim() : '';
        if (!cleanTeamName || !Array.isArray(teamMembers) || teamMembers.length === 0) {
            return NextResponse.json(
                { message: 'Please provide a valid team name and select at least one player' },
                { status: 400 }
            );
        }

        if (tournament.maxParticipants) {
            const currentCount = await Registration.countDocuments({
                tournament: tournamentId,
                status: { $ne: 'rejected' }
            });
            if (currentCount >= tournament.maxParticipants) {
                return NextResponse.json({ message: 'Tournament has reached maximum participant capacity' }, { status: 400 });
            }
        }

        const duplicateTeam = await Registration.findOne({
            tournament: tournamentId,
            teamName: { $regex: new RegExp(`^${escapeRegex(cleanTeamName)}$`, 'i') },
            status: { $ne: 'rejected' }
        });
        if (duplicateTeam) {
            return NextResponse.json({ message: 'A team with this name is already registered' }, { status: 400 });
        }

        const isInternal = tournament.registrationScope === 'internal';
        const verifiedMembers = [];
        let leadUserId = undefined;
        const conflicts = await findSameDateConflicts(tournament);

        if (isInternal) {
            // INTERNAL / MEMBERSHIP TOURNAMENT: strictly allow only active academy members
            const seenMemberIds = new Set();
            for (const raw of teamMembers) {
                const memberId = raw?.memberId || raw?._id;
                let memberDoc = null;

                if (memberId) {
                    memberDoc = await Member.findOne({
                        _id: memberId,
                        tenantId: tournament.tenantId,
                        status: 'active'
                    }).lean();
                } else if (raw?.email) {
                    const emailRegex = new RegExp(`^${escapeRegex(String(raw.email).trim())}$`, 'i');
                    memberDoc = await Member.findOne({
                        tenantId: tournament.tenantId,
                        status: 'active',
                        email: emailRegex
                    }).lean();
                }

                if (!memberDoc) {
                    return NextResponse.json(
                        {
                            message:
                                'Internal membership tournaments only allow selecting active academy members (Membership Players / Training Students).'
                        },
                        { status: 400 }
                    );
                }

                const mIdStr = String(memberDoc._id);
                if (seenMemberIds.has(mIdStr)) {
                    return NextResponse.json(
                        { message: `${memberDoc.name} cannot be selected twice in the same team.` },
                        { status: 400 }
                    );
                }
                seenMemberIds.add(mIdStr);

                const memberEmail = (memberDoc.email || '').trim().toLowerCase();
                const memberKey = buildMemberIdentityKey(memberDoc.name, memberDoc.phone);
                const conflict =
                    (memberEmail && conflicts.conflictByEmail.get(memberEmail)) ||
                    (memberKey && conflicts.conflictByMemberKey.get(memberKey)) ||
                    null;
                if (conflict) {
                    return NextResponse.json(
                        {
                            message: `${memberDoc.name} is already registered in "${conflict.tournamentTitle}" on ${conflict.dateLabel} and cannot play in two tournaments on the same date.`
                        },
                        { status: 400 }
                    );
                }

                verifiedMembers.push({
                    name: memberDoc.name,
                    email: memberEmail,
                    phone: (memberDoc.phone || '').trim()
                });
            }
        } else {
            // COMMON TOURNAMENT: strictly require registered Play Nexa player accounts (verified by unique email)
            const seenEmails = new Set();
            const existingRegs = await Registration.find({
                tournament: tournamentId,
                status: { $ne: 'rejected' }
            }).select('teamMembers').lean();

            const alreadyRegisteredEmails = new Set();
            for (const reg of existingRegs) {
                for (const m of reg.teamMembers || []) {
                    if (m?.email) alreadyRegisteredEmails.add(m.email.trim().toLowerCase());
                }
            }

            for (const raw of teamMembers) {
                const rawEmail = typeof raw?.email === 'string' ? raw.email.trim().toLowerCase() : '';
                const profileId = raw?.playerProfileId || null;
                const userId = raw?.userId || null;

                let matchedProfile = null;
                let matchedUser = null;

                if (profileId) {
                    matchedProfile = await PlayerProfile.findOne({
                        _id: profileId,
                        isActive: { $ne: false }
                    }).lean();
                    if (matchedProfile?.user) {
                        matchedUser = await User.findById(matchedProfile.user).select('_id name email phone').lean();
                    }
                }

                if (!matchedUser && userId) {
                    matchedUser = await User.findOne({ _id: userId, isActive: { $ne: false } })
                        .select('_id name email phone')
                        .lean();
                }

                if (!matchedUser && rawEmail) {
                    const emailRegex = new RegExp(`^${escapeRegex(rawEmail)}$`, 'i');
                    matchedUser = await User.findOne({ email: emailRegex, isActive: { $ne: false } })
                        .select('_id name email phone')
                        .lean();
                    if (!matchedProfile) {
                        matchedProfile = await PlayerProfile.findOne({
                            $or: [
                                ...(matchedUser ? [{ user: matchedUser._id }] : []),
                                { email: emailRegex }
                            ]
                        }).lean();
                    }
                }

                const resolvedEmail = (matchedUser?.email || matchedProfile?.email || rawEmail).trim().toLowerCase();
                if (!matchedUser || !resolvedEmail) {
                    return NextResponse.json(
                        {
                            message: `${rawEmail || raw?.name || 'Player'} does not have a Play Nexa player account yet. Send them an invite link to create an account first.`
                        },
                        { status: 400 }
                    );
                }

                if (seenEmails.has(resolvedEmail)) {
                    return NextResponse.json(
                        { message: `${matchedProfile?.name || matchedUser.name} cannot be selected twice in the same team.` },
                        { status: 400 }
                    );
                }
                seenEmails.add(resolvedEmail);

                if (alreadyRegisteredEmails.has(resolvedEmail)) {
                    return NextResponse.json(
                        { message: `${matchedProfile?.name || matchedUser.name} (${resolvedEmail}) is already registered in this tournament.` },
                        { status: 400 }
                    );
                }

                const conflict =
                    conflicts.conflictByEmail.get(resolvedEmail) ||
                    conflicts.conflictByUserId.get(String(matchedUser._id)) ||
                    null;
                if (conflict) {
                    return NextResponse.json(
                        {
                            message: `${matchedProfile?.name || matchedUser.name} is already registered in "${conflict.tournamentTitle}" on ${conflict.dateLabel} and cannot play in two tournaments on the same date.`
                        },
                        { status: 400 }
                    );
                }

                if (!leadUserId) {
                    leadUserId = matchedUser._id;
                }

                verifiedMembers.push({
                    name: matchedProfile?.name || matchedUser.name,
                    email: resolvedEmail,
                    phone: (matchedProfile?.phone || matchedUser.phone || raw?.phone || '').trim()
                });
            }
        }

        const feeAmount =
            paymentAmount !== undefined && paymentAmount !== '' && Number(paymentAmount) >= 0
                ? Number(paymentAmount)
                : (Number(tournament.entryFee) || 0);

        const registration = await Registration.create({
            tenantId: tournament.tenantId,
            tournament: tournamentId,
            ...(leadUserId ? { user: leadUserId } : {}),
            teamName: cleanTeamName,
            teamMembers: verifiedMembers,
            city: typeof city === 'string' ? city.trim() : '',
            paymentAmount: feeAmount,
            paymentStatus: 'pending',
            status: 'approved' // Auto-approve admin-added teams
        });

        return NextResponse.json(registration, { status: 201 });
    } catch (error) {
        console.error('Error creating manual registration:', error);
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
