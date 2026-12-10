import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import PlayerProfile from '@/models/PlayerProfile';
import Academy from '@/models/Academy';
import Registration from '@/models/Registration';
import Match from '@/models/Match';
import '@/models/Tournament';
import { protect } from '@/lib/auth';

async function getOrCreateMyProfile(user) {
    let profile = await PlayerProfile.findOne({
        $or: [{ user: user._id }, ...(user.email ? [{ email: user.email.toLowerCase() }] : [])]
    }).populate('academy', 'name slug tenantId location');

    if (!profile) {
        profile = await PlayerProfile.create({
            user: user._id,
            name: user.name,
            email: user.email?.toLowerCase(),
            phone: user.phone || '',
            sports: user.sports?.length ? user.sports : ['Badminton'],
            city: user.city || '',
            state: user.state || '',
            country: user.country || 'India'
        });
        profile = await PlayerProfile.findById(profile._id).populate('academy', 'name slug tenantId location');
    } else if (!profile.user) {
        profile.user = user._id;
        await profile.save();
    }

    return profile;
}

// GET /api/players/me - Logged-in player's profile, stats & recent matches
export async function GET(req) {
    try {
        const user = await protect(req);
        await connectDB();

        const profile = await getOrCreateMyProfile(user);

        // Compute live match history & stats
        const playerEmail = profile.email?.toLowerCase();
        const playerName = profile.name?.trim().toLowerCase();

        const regs = await Registration.find({
            $or: [
                { user: user._id },
                ...(playerEmail ? [{ 'teamMembers.email': playerEmail }] : [])
            ]
        }).populate('tournament', 'title game format startDate status');

        const teamNames = regs.map(r => r.teamName).filter(Boolean);
        const tournamentIds = regs.map(r => r.tournament?._id).filter(Boolean);

        const recentMatches = tournamentIds.length > 0
            ? await Match.find({
                tournament: { $in: tournamentIds },
                $or: [
                    { 'team1.name': { $in: teamNames } },
                    { 'team2.name': { $in: teamNames } }
                ]
            })
                .populate('tournament', 'title game')
                .sort({ updatedAt: -1 })
                .limit(15)
                .lean()
            : [];

        const teamNameSet = new Set(teamNames.map(n => n.trim().toLowerCase()));
        let played = 0;
        let won = 0;
        let lost = 0;

        const formattedMatches = recentMatches.map((m) => {
            const isTeam1 = teamNameSet.has(m.team1?.name?.trim().toLowerCase()) || m.team1?.name?.trim().toLowerCase() === playerName;
            const isTeam2 = teamNameSet.has(m.team2?.name?.trim().toLowerCase()) || m.team2?.name?.trim().toLowerCase() === playerName;
            let result = 'pending';
            if (m.status === 'completed') {
                played++;
                if ((isTeam1 && m.winner === 'team1') || (isTeam2 && m.winner === 'team2')) {
                    won++;
                    result = 'won';
                } else if (m.winner) {
                    lost++;
                    result = 'lost';
                }
            }
            return { ...m, result };
        });

        const matchesPlayed = Math.max(profile.matchesPlayed || 0, played);
        const matchesWon = Math.max(profile.matchesWon || 0, won);
        const matchesLost = Math.max(profile.matchesLost || 0, lost);
        const tournamentsPlayed = Math.max(profile.tournamentsPlayed || 0, new Set(tournamentIds.map(String)).size);
        const winRate = matchesPlayed > 0 ? Math.round((matchesWon / matchesPlayed) * 100) : 0;

        return NextResponse.json({
            profile: {
                ...profile.toObject(),
                matchesPlayed,
                matchesWon,
                matchesLost,
                tournamentsPlayed,
                winRate
            },
            recentMatches: formattedMatches
        });
    } catch (error) {
        console.error('Error fetching my player profile:', error);
        const status = error.message?.includes('Not authorized') ? 401 : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}

// PUT /api/players/me - Update logged-in player's own profile
export async function PUT(req) {
    try {
        const user = await protect(req);
        await connectDB();

        const profile = await getOrCreateMyProfile(user);
        const body = await req.json();

        const {
            name,
            phone,
            bio,
            sports,
            skillLevel,
            playingHand,
            preferredCategory,
            academyId,
            city,
            state,
            country
        } = body;

        if (name !== undefined && name.trim()) profile.name = name.trim();
        if (phone !== undefined) profile.phone = phone;
        if (bio !== undefined) profile.bio = bio;
        if (Array.isArray(sports) && sports.length > 0) profile.sports = sports;
        if (skillLevel) profile.skillLevel = skillLevel;
        if (playingHand) profile.playingHand = playingHand;
        if (preferredCategory) profile.preferredCategory = preferredCategory;
        if (city !== undefined) profile.city = city;
        if (state !== undefined) profile.state = state;
        if (country !== undefined) profile.country = country;

        if (academyId !== undefined) {
            if (academyId) {
                const academy = await Academy.findById(academyId);
                if (academy) {
                    profile.academy = academy._id;
                    profile.tenantId = academy.tenantId;
                }
            } else {
                profile.academy = null;
                profile.tenantId = null;
            }
        }

        await profile.save();

        const updated = await PlayerProfile.findById(profile._id)
            .populate('academy', 'name slug tenantId location');

        return NextResponse.json({ profile: updated });
    } catch (error) {
        console.error('Error updating player profile:', error);
        const status = error.message?.includes('Not authorized') ? 401 : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
