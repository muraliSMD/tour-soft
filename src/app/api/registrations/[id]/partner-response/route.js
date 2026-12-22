import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Registration from '@/models/Registration';
import Tournament from '@/models/Tournament';
import Notification from '@/models/Notification';
import { protect } from '@/lib/auth';
import {
    findSameDateConflicts,
    doTournamentsOverlapOnDate,
    formatShortDate
} from '@/lib/tournamentSchedule';
import { emitLiveUpdate } from '@/lib/liveEvents';

function escapeRegex(value = '') {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// PATCH /api/registrations/[id]/partner-response
// Allows an invited partner (matched strictly by email) to accept or decline a team invite.
export async function PATCH(req, { params }) {
    try {
        const user = await protect(req);
        await connectDB();

        const { id } = await params;
        const body = await req.json();
        const action = body?.action;

        if (!['accept', 'decline'].includes(action)) {
            return NextResponse.json({ message: 'Invalid action (expected accept or decline)' }, { status: 400 });
        }

        const registration = await Registration.findById(id).populate('tournament', 'title slug startDate endDate startTime endTime user tenantId status');
        if (!registration) {
            return NextResponse.json({ message: 'Registration not found' }, { status: 404 });
        }

        if (registration.status === 'rejected') {
            return NextResponse.json({ message: 'This registration is no longer active.' }, { status: 400 });
        }

        const myEmail = (user.email || '').trim().toLowerCase();
        if (!myEmail) {
            return NextResponse.json({ message: 'User email is required to respond to invites.' }, { status: 400 });
        }

        const memberIdx = (registration.teamMembers || []).findIndex(
            (m) => (m.email || '').trim().toLowerCase() === myEmail
        );

        if (memberIdx === -1) {
            return NextResponse.json({ message: 'You are not listed as a partner in this registration.' }, { status: 403 });
        }

        const member = registration.teamMembers[memberIdx];
        if (member.inviteStatus !== 'pending') {
            return NextResponse.json({
                success: true,
                message: `You already ${member.inviteStatus} this invite.`,
                data: registration
            });
        }

        const tournament = registration.tournament;

        if (action === 'accept') {
            const emailRegex = new RegExp(`^${escapeRegex(myEmail)}$`, 'i');

            if (tournament) {
                // Check if player is already confirmed in THIS tournament
                const alreadyConfirmedHere = await Registration.findOne({
                    _id: { $ne: registration._id },
                    tournament: tournament._id,
                    status: { $ne: 'rejected' },
                    teamMembers: {
                        $elemMatch: {
                            email: emailRegex,
                            inviteStatus: { $nin: ['pending', 'declined'] }
                        }
                    }
                }).select('teamName').lean();

                if (alreadyConfirmedHere) {
                    return NextResponse.json(
                        {
                            message: `You are already confirmed in "${alreadyConfirmedHere.teamName}" for this tournament.`
                        },
                        { status: 400 }
                    );
                }

                // Check if player is already confirmed in ANOTHER tournament on the same date
                const conflicts = await findSameDateConflicts(tournament);
                const conflict =
                    conflicts.conflictByEmail.get(myEmail) ||
                    conflicts.conflictByUserId.get(String(user._id)) ||
                    null;
                if (conflict && String(conflict.tournamentId) !== String(tournament._id)) {
                    return NextResponse.json(
                        {
                            message: `You are already playing in "${conflict.tournamentTitle}" on ${conflict.dateLabel} and cannot play in two tournaments on the same date.`
                        },
                        { status: 400 }
                    );
                }
            }

            registration.teamMembers[memberIdx].inviteStatus = 'accepted';
            registration.teamMembers[memberIdx].respondedAt = new Date();
            await registration.save();

            // Auto-reject all OTHER pending partner invites for this player in the same tournament
            // OR in any other tournament overlapping on the same date, and notify every lead player!
            let autoRejectedCount = 0;
            try {
                const competingPendingRegs = await Registration.find({
                    _id: { $ne: registration._id },
                    status: { $ne: 'rejected' },
                    teamMembers: {
                        $elemMatch: {
                            email: emailRegex,
                            inviteStatus: 'pending'
                        }
                    }
                }).populate('tournament', 'title slug startDate endDate startTime endTime status');

                const acceptedDateLabel = formatShortDate(tournament?.startDate);

                for (const otherReg of competingPendingRegs) {
                    const otherTour = otherReg.tournament;
                    const isSameTournament =
                        tournament?._id && otherTour?._id && String(otherTour._id) === String(tournament._id);
                    const isOverlappingDate =
                        Boolean(tournament && otherTour && doTournamentsOverlapOnDate(tournament, otherTour));

                    if (!isSameTournament && !isOverlappingDate) continue;

                    const otherMemberIdx = (otherReg.teamMembers || []).findIndex(
                        (m) => (m.email || '').trim().toLowerCase() === myEmail && m.inviteStatus === 'pending'
                    );
                    if (otherMemberIdx === -1) continue;

                    otherReg.teamMembers[otherMemberIdx].inviteStatus = 'declined';
                    otherReg.teamMembers[otherMemberIdx].respondedAt = new Date();
                    otherReg.status = 'rejected';
                    otherReg.notes = `${user.name || member.name} accepted another team invite (${tournament?.title || 'another tournament'}${acceptedDateLabel ? ` on ${acceptedDateLabel}` : ''}).`;
                    await otherReg.save();
                    autoRejectedCount += 1;

                    if (otherReg.user) {
                        await Notification.create({
                            type: 'partner_registration',
                            title: 'Partner Invite Rejected',
                            message: `${user.name || member.name} accepted another team invite${
                                isSameTournament
                                    ? ` in ${tournament.title}`
                                    : ` (${tournament?.title || 'another tournament'}${acceptedDateLabel ? ` on ${acceptedDateLabel}` : ''})`
                            }, so your team "${otherReg.teamName}" for ${otherTour?.title || 'the tournament'} was automatically rejected. You can register with another partner.`,
                            href: '/dashboard/player',
                            targetUsers: [otherReg.user],
                            tournamentId: otherTour?._id || null
                        });
                    }
                }
            } catch (autoRejectErr) {
                console.warn('Auto-rejecting competing partner invites failed:', autoRejectErr.message);
            }

            // Notify lead player & tournament admin
            try {
                if (registration.user) {
                    await Notification.create({
                        type: 'partner_registration',
                        title: 'Partner Accepted Invite',
                        message: `${user.name || member.name} accepted your partner invite for "${registration.teamName}" in ${tournament?.title || 'the tournament'}.`,
                        href: '/dashboard/player',
                        targetUsers: [registration.user],
                        tournamentId: tournament?._id || null
                    });
                }
                if (tournament?.user) {
                    await Notification.create({
                        type: 'tournament_registration',
                        title: 'Team Ready for Approval',
                        message: `${user.name || member.name} accepted the partner invite for "${registration.teamName}" (${tournament.title}).`,
                        href: `/dashboard/tournaments/${tournament.slug || tournament._id}/registrations`,
                        targetUsers: [tournament.user],
                        targetTenantId: tournament.tenantId || null,
                        tournamentId: tournament._id
                    });
                }
                emitLiveUpdate({ type: 'partner-invite-updated', tournamentId: tournament?._id ? String(tournament._id) : null });
            } catch (notifErr) {
                console.warn('Partner accept notification skipped:', notifErr.message);
            }

            return NextResponse.json({
                success: true,
                autoRejectedCount,
                message:
                    autoRejectedCount > 0
                        ? `Invite accepted! You are confirmed in "${registration.teamName}", and ${autoRejectedCount} other competing invite${autoRejectedCount > 1 ? 's were' : ' was'} automatically declined.`
                        : `Invite accepted! You are now confirmed in "${registration.teamName}".`,
                data: registration
            });
        }

        // Decline invite -> mark member declined and registration rejected so slot is freed
        registration.teamMembers[memberIdx].inviteStatus = 'declined';
        registration.teamMembers[memberIdx].respondedAt = new Date();
        registration.status = 'rejected';
        await registration.save();

        try {
            if (registration.user) {
                await Notification.create({
                    type: 'partner_registration',
                    title: 'Partner Declined Invite',
                    message: `${user.name || member.name} declined your partner invite for "${registration.teamName}" in ${tournament?.title || 'the tournament'}.`,
                    href: '/dashboard/player',
                    targetUsers: [registration.user],
                    tournamentId: tournament?._id || null
                });
            }
            emitLiveUpdate({ type: 'partner-invite-updated', tournamentId: tournament?._id ? String(tournament._id) : null });
        } catch (notifErr) {
            console.warn('Partner decline notification skipped:', notifErr.message);
        }

        return NextResponse.json({
            success: true,
            message: `You declined the partner invite for "${registration.teamName}".`,
            data: registration
        });
    } catch (error) {
        console.error('Error responding to partner invite:', error);
        const status = error.message?.includes('Not authorized') ? 401 : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
