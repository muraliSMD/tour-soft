import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import PlayerProfile from '@/models/PlayerProfile';
import Academy from '@/models/Academy';
import { protect } from '@/lib/auth';
import { computePlayerMatchStats } from '@/lib/playerMatchStats';
import { computeGlobalPlayerRankings } from '@/lib/playerRanking';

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

        // Compute live match history, stats, partner attribution & global ranking points
        const [{ recentMatches, stats }, globalRankings] = await Promise.all([
            computePlayerMatchStats(profile, user._id),
            computeGlobalPlayerRankings()
        ]);
        const ranking = globalRankings.statsByProfileId.get(String(profile._id));

        return NextResponse.json({
            profile: {
                ...profile.toObject(),
                ...stats,
                rank: ranking?.rank || null,
                rankingPoints: ranking?.rankingPoints || 0,
                championships: ranking?.championships || 0,
                runnerUps: ranking?.runnerUps || 0,
                semifinals: ranking?.semifinals || 0
            },
            pointsHistory: ranking?.pointsHistory || [],
            recentMatches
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
            skillLevel,
            playingHand,
            preferredCategory,
            academyId,
            academyName,
            city,
            state,
            country
        } = body;

        if (name !== undefined && name.trim()) profile.name = name.trim();
        if (phone !== undefined) profile.phone = phone;
        if (bio !== undefined) profile.bio = bio;
        profile.sports = ['Badminton'];
        if (skillLevel) profile.skillLevel = skillLevel;
        if (playingHand) profile.playingHand = playingHand;
        if (preferredCategory) profile.preferredCategory = preferredCategory;
        if (city !== undefined) profile.city = city;
        if (state !== undefined) profile.state = state;
        if (country !== undefined) profile.country = country;

        if (academyId !== undefined || academyName !== undefined) {
            if (academyId) {
                const academy = await Academy.findById(academyId);
                if (academy) {
                    profile.academy = academy._id;
                    profile.tenantId = academy.tenantId;
                    profile.academyName = academy.name;
                }
            } else {
                profile.academy = null;
                profile.tenantId = null;
                profile.academyName = typeof academyName === 'string' ? academyName.trim() : '';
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
