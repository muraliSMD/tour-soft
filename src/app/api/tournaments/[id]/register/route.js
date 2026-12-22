import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Registration from '@/models/Registration';
import Tournament from '@/models/Tournament';
import Member from '@/models/Member';
import PlayerProfile from '@/models/PlayerProfile';
import User from '@/models/User';
import Notification from '@/models/Notification';
import { protect } from '@/lib/auth';
import { findTournamentByIdOrSlug } from '@/lib/tournamentSlug';
import { isAgeRestrictedCategory, validatePlayerAgeForCategory } from '@/lib/tournamentAge';
import { findSameDateConflicts } from '@/lib/tournamentSchedule';
import { emitLiveUpdate } from '@/lib/liveEvents';
import { sendPartnerRegistrationEmail } from '@/lib/mailer';

export async function POST(req, { params }) {
    try {
        const user = await protect(req);
        await connectDB();
        
        const { id: rawTournamentId } = await params;
        const tournament = await findTournamentByIdOrSlug(Tournament, rawTournamentId);
        if (!tournament) {
            return NextResponse.json({ message: 'Tournament not found' }, { status: 404 });
        }
        const tournamentId = String(tournament._id);

        if (tournament.status !== 'Draft') {
            return NextResponse.json(
                {
                    message: tournament.status === 'Active'
                        ? 'Registration is closed because this tournament has already started. Only the academy admin can add participants now.'
                        : 'Registration is closed because this tournament has ended.'
                },
                { status: 400 }
            );
        }

        if (tournament.maxParticipants) {
            const currentCount = await Registration.countDocuments({
                tournament: tournamentId,
                status: { $ne: 'rejected' }
            });
            if (currentCount >= tournament.maxParticipants) {
                return NextResponse.json({ message: 'This tournament is full. No spots remaining.' }, { status: 400 });
            }
        }

        const body = await req.json();
        const { teamName, teamMembers, city } = body;

        // Enforce registration scope rules (City-Based & Internal Members-Only)
        if (tournament.registrationScope === 'city' && tournament.allowedCity) {
            const requiredCity = tournament.allowedCity.trim();
            const submittedCity = (typeof city === 'string' ? city.trim() : '') || (user.city || '').trim();
            if (!submittedCity) {
                return NextResponse.json(
                    { message: `This is a city-based tournament for ${requiredCity} only. Please enter your city to register.` },
                    { status: 400 }
                );
            }
            if (submittedCity.toLowerCase() !== requiredCity.toLowerCase()) {
                return NextResponse.json(
                    { message: `This is a city-based tournament restricted to ${requiredCity} players only.` },
                    { status: 403 }
                );
            }
        } else if (tournament.registrationScope === 'internal') {
            const isStaffOrSameTenant =
                user.role === 'owner' ||
                (user.tenantId && tournament.tenantId && user.tenantId === tournament.tenantId) ||
                (tournament.academy && Array.isArray(user.associatedAcademies) && user.associatedAcademies.some(
                    (a) => String(a.academy?._id || a.academy) === String(tournament.academy)
                ));

            let isAcademyMember = Boolean(isStaffOrSameTenant);

            if (!isAcademyMember && tournament.tenantId) {
                const memberOrConditions = [];
                if (user.email) {
                    memberOrConditions.push({
                        email: { $regex: new RegExp(`^${user.email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }
                    });
                }
                if (user.phone && String(user.phone).trim()) {
                    memberOrConditions.push({ phone: String(user.phone).trim() });
                }

                if (memberOrConditions.length > 0) {
                    const matchedMember = await Member.exists({
                        tenantId: tournament.tenantId,
                        status: 'active',
                        $or: memberOrConditions
                    });
                    if (matchedMember) isAcademyMember = true;
                }

                if (!isAcademyMember) {
                    const profileQuery = {
                        user: user._id,
                        $or: [
                            { tenantId: tournament.tenantId },
                            ...(tournament.academy ? [{ academy: tournament.academy }] : [])
                        ]
                    };
                    const matchedProfile = await PlayerProfile.exists(profileQuery);
                    if (matchedProfile) isAcademyMember = true;
                }
            }

            if (!isAcademyMember) {
                return NextResponse.json(
                    { message: 'This is an internal tournament exclusively for members of the hosting academy. Only academy members can register.' },
                    { status: 403 }
                );
            }
        }

        const cleanTeamName = typeof teamName === 'string' ? teamName.trim() : '';
        if (!cleanTeamName || !teamMembers || !Array.isArray(teamMembers) || teamMembers.length === 0) {
            return NextResponse.json({ message: 'Please provide all required fields' }, { status: 400 });
        }

        const normalizedMembers = teamMembers
            .map((m) => {
                const rawDob = m?.dateOfBirth ? new Date(m.dateOfBirth) : null;
                const validDob = rawDob && !Number.isNaN(rawDob.getTime()) ? rawDob : undefined;
                const rawAge = m?.age !== undefined && m?.age !== '' && m?.age !== null ? Number(m.age) : undefined;
                return {
                    name: typeof m?.name === 'string' ? m.name.trim() : '',
                    email: typeof m?.email === 'string' ? m.email.trim().toLowerCase() : '',
                    phone: typeof m?.phone === 'string' ? m.phone.trim() : '',
                    ...(validDob ? { dateOfBirth: validDob } : {}),
                    ...(Number.isFinite(rawAge) ? { age: Math.floor(rawAge) } : {})
                };
            })
            .filter((m) => m.name.length > 0);

        if (normalizedMembers.length === 0) {
            return NextResponse.json({ message: 'At least one player name is required' }, { status: 400 });
        }

        const eventFormatLabel = `${tournament.event || ''} ${tournament.format || ''}`.toLowerCase();
        const isPartnerEvent =
            eventFormatLabel.includes('double') ||
            eventFormatLabel.includes('mixed') ||
            eventFormatLabel.includes('jumbled');

        if (isPartnerEvent) {
            const partner = normalizedMembers[1];
            if (!partner || !partner.name) {
                return NextResponse.json(
                    { message: 'Partner name is required for Doubles / Mixed / Jumbled events.' },
                    { status: 400 }
                );
            }
            if (!partner.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(partner.email)) {
                return NextResponse.json(
                    { message: "Partner's valid email address is required so they can be notified and log in to view their matches." },
                    { status: 400 }
                );
            }
        }

        // Enforce Age Category eligibility (e.g. U-15, U-17, U-19, Veterans 35+)
        if (isAgeRestrictedCategory(tournament.ageCategory)) {
            const refDate = tournament.ageCutoffDate || tournament.startDate || new Date();
            for (const m of normalizedMembers) {
                const ageCheck = validatePlayerAgeForCategory({
                    dob: m.dateOfBirth,
                    age: m.age,
                    ageCategory: tournament.ageCategory,
                    referenceDate: refDate
                });
                if (!ageCheck.valid) {
                    return NextResponse.json(
                        { message: `${m.name}: ${ageCheck.message}` },
                        { status: 400 }
                    );
                }
                if (ageCheck.age !== null) {
                    m.age = ageCheck.age;
                }
            }
        }

        // Ensure partner email (if provided) is not the same as the lead player's email
        const leadEmail = (user.email || normalizedMembers[0]?.email || '').trim().toLowerCase();
        const partnerEmails = normalizedMembers
            .slice(1)
            .map((m) => m.email)
            .filter(Boolean);

        if (leadEmail && partnerEmails.includes(leadEmail)) {
            return NextResponse.json(
                { message: 'Partner email cannot be the same as your own email.' },
                { status: 400 }
            );
        }

        // Prevent duplicate registration as lead user or partner email
        const dupConditions = [{ user: user._id }];
        if (user.email) {
            dupConditions.push({
                'teamMembers.email': { $regex: new RegExp(`^${user.email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }
            });
        }
        const existingReg = await Registration.findOne({
            tenantId: tournament.tenantId,
            tournament: tournamentId,
            status: { $ne: 'rejected' },
            $or: dupConditions
        });

        if (existingReg) {
            return NextResponse.json({ message: 'You are already registered for this tournament' }, { status: 400 });
        }

        // Check if partner is already CONFIRMED in this tournament (pending invites still allow other players to approach them)
        for (const pEmail of partnerEmails) {
            const partnerExisting = await Registration.findOne({
                tenantId: tournament.tenantId,
                tournament: tournamentId,
                status: { $ne: 'rejected' },
                teamMembers: {
                    $elemMatch: {
                        email: { $regex: new RegExp(`^${pEmail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') },
                        inviteStatus: { $nin: ['pending', 'declined'] }
                    }
                }
            });
            if (partnerExisting) {
                return NextResponse.json(
                    { message: `Partner (${pEmail}) is already confirmed in this tournament.` },
                    { status: 400 }
                );
            }
        }

        // Prevent registering in two tournaments happening on the same date / overlapping dates
        const sameDateConflicts = await findSameDateConflicts(tournament);
        const leadConflict =
            (user.email && sameDateConflicts.conflictByEmail.get(user.email.trim().toLowerCase())) ||
            sameDateConflicts.conflictByUserId.get(String(user._id)) ||
            null;
        if (leadConflict) {
            return NextResponse.json(
                {
                    message: `You are already playing in another tournament ("${leadConflict.tournamentTitle}" on ${leadConflict.dateLabel}) and cannot register for another tournament on the same date.`
                },
                { status: 400 }
            );
        }
        for (const pEmail of partnerEmails) {
            const partnerConflict = sameDateConflicts.conflictByEmail.get(pEmail) || null;
            if (partnerConflict) {
                return NextResponse.json(
                    {
                        message: `Partner (${pEmail}) is already playing in another tournament ("${partnerConflict.tournamentTitle}" on ${partnerConflict.dateLabel}).`
                    },
                    { status: 400 }
                );
            }
        }

        // Prevent duplicate team name in the same tournament
        const existingTeam = await Registration.findOne({
            tournament: tournamentId,
            status: { $ne: 'rejected' },
            teamName: { $regex: new RegExp(`^${cleanTeamName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }
        });
        if (existingTeam) {
            return NextResponse.json({ message: 'This team name is already registered in this tournament' }, { status: 400 });
        }

        // Enforce server-side entry fee (prevent client-side fee tampering)
        const serverFee = typeof tournament.entryFee === 'number' && tournament.entryFee >= 0 ? tournament.entryFee : 0;

        // Mark lead player as accepted and any invited partner(s) as pending acceptance
        const membersWithInviteStatus = normalizedMembers.map((m, idx) => ({
            ...m,
            inviteStatus: idx > 0 && m.email && m.email !== leadEmail ? 'pending' : 'accepted',
            respondedAt: idx === 0 ? new Date() : null
        }));

        const registration = await Registration.create({
            tenantId: tournament.tenantId,
            tournament: tournamentId,
            user: user._id,
            teamName: cleanTeamName,
            teamMembers: membersWithInviteStatus,
            city: typeof city === 'string' ? city.trim() : '',
            paymentAmount: serverFee,
            paymentStatus: 'pending',
            status: 'pending'
        });

        // Pre-link / sync PlayerProfile for all team members (including 2nd player partner by email)
        // Does NOT create a User account so the partner can still sign up with this email later and auto-claim all matches & wins.
        const tKey = tournament.slug || tournament._id;
        let partnerIntimation = null;
        try {
            for (let idx = 0; idx < normalizedMembers.length; idx += 1) {
                const member = normalizedMembers[idx];
                if (!member.email) continue;
                const emailRegex = new RegExp(`^${member.email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
                const existingMemberUser = await User.findOne({ email: emailRegex }).select('_id name');
                const existingProfile = await PlayerProfile.findOne({
                    $or: [
                        ...(existingMemberUser ? [{ user: existingMemberUser._id }] : []),
                        { email: emailRegex }
                    ]
                });
                if (!existingProfile) {
                    await PlayerProfile.create({
                        user: existingMemberUser?._id || undefined,
                        academy: tournament.academy || null,
                        tenantId: tournament.tenantId || null,
                        name: member.name,
                        email: member.email,
                        phone: member.phone || '',
                        city: typeof city === 'string' ? city.trim() : '',
                        sports: ['Badminton']
                    });
                } else if (existingMemberUser && !existingProfile.user) {
                    existingProfile.user = existingMemberUser._id;
                    await existingProfile.save();
                }

                // Intimate 2nd player (partner) via in-app notification + email
                const isPartnerMember = idx > 0 && member.email !== leadEmail;
                if (isPartnerMember) {
                    let inAppNotified = false;
                    let emailSent = false;
                    let actionUrl = '';

                    if (existingMemberUser) {
                        try {
                            await Notification.create({
                                type: 'partner_registration',
                                title: 'Tournament Partner Invite',
                                message: `${user.name || normalizedMembers[0]?.name || 'A teammate'} invited you to play in "${cleanTeamName}" for ${tournament.title}. Open your dashboard to accept or decline.`,
                                href: '/dashboard/player',
                                targetUsers: [existingMemberUser._id],
                                targetTenantId: null,
                                tournamentId: tournament._id,
                                dedupeKey: `partner-reg-${registration._id}-${existingMemberUser._id}`
                            });
                            inAppNotified = true;
                        } catch (partnerNotifErr) {
                            console.warn('Partner in-app notification skipped:', partnerNotifErr.message);
                        }
                    }

                    try {
                        const headerOrigin = req.headers.get('origin');
                        const forwardedHost = req.headers.get('x-forwarded-host') || req.headers.get('host');
                        const forwardedProto = req.headers.get('x-forwarded-proto') || (forwardedHost?.includes('localhost') ? 'http' : 'https');
                        let requestOrigin = '';
                        if (headerOrigin && /^https?:\/\//i.test(headerOrigin)) {
                            requestOrigin = headerOrigin;
                        } else if (forwardedHost) {
                            requestOrigin = `${forwardedProto}://${forwardedHost}`;
                        } else {
                            try {
                                requestOrigin = new URL(req.url).origin;
                            } catch {
                                requestOrigin = '';
                            }
                        }

                        const mailRes = await sendPartnerRegistrationEmail({
                            to: member.email,
                            partnerName: member.name,
                            leadName: user.name || normalizedMembers[0]?.name || 'Your teammate',
                            teamName: cleanTeamName,
                            tournamentTitle: tournament.title,
                            tournamentSlug: tKey,
                            startDate: tournament.startDate,
                            hasAccount: Boolean(existingMemberUser),
                            appBaseUrl: requestOrigin
                        });
                        emailSent = Boolean(mailRes?.sent);
                        actionUrl = mailRes?.actionUrl || '';
                    } catch (mailErr) {
                        console.warn('Partner intimation email skipped:', mailErr.message);
                    }

                    partnerIntimation = {
                        name: member.name,
                        email: member.email,
                        phone: member.phone || '',
                        hasAccount: Boolean(existingMemberUser),
                        inAppNotified,
                        emailSent,
                        actionUrl
                    };
                }
            }
        } catch (syncErr) {
            console.warn('Partner PlayerProfile sync skipped:', syncErr.message);
        }

        // Notify ONLY that particular tournament's admin dynamically
        try {
            if (tournament.user) {
                await Notification.create({
                    type: 'tournament_registration',
                    title: 'New Team Registration',
                    message: `${cleanTeamName} registered for ${tournament.title}`,
                    href: `/dashboard/tournaments/${tKey}/registrations`,
                    targetUsers: [tournament.user],
                    targetTenantId: tournament.tenantId || null,
                    tournamentId: tournament._id,
                    dedupeKey: `reg-${registration._id}`
                });
            }
            emitLiveUpdate({ type: 'registration-created', tournamentId: tournament._id });
        } catch (notifErr) {
            console.warn('Registration notification skipped:', notifErr.message);
        }

        return NextResponse.json({
            ...registration.toObject(),
            partnerIntimation
        }, { status: 201 });
    } catch (error) {
        console.error('Error creating registration:', error);
        return NextResponse.json({ message: error.message || 'Server error' }, { status: 500 });
    }
}
