import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import PlayerProfile from '@/models/PlayerProfile';
import User from '@/models/User';
import Academy from '@/models/Academy';
import Registration from '@/models/Registration';
import Match from '@/models/Match';
import { protect } from '@/lib/auth';
import { computeGlobalPlayerRankings } from '@/lib/playerRanking';
import { ensureModelSlugs, buildAcademyLookup } from '@/lib/slugs';

/**
 * Sync registered player accounts (`User` with `role: 'player'`) into the
 * dedicated `players` collection. Indoor academy membership/training `Member`
 * records are strictly excluded from the global Players Directory.
 */
async function syncPlayersCollection() {
    const [playerUsers, academies] = await Promise.all([
        User.find({ role: 'player', isActive: { $ne: false } }).select('name email phone sports city state country tenantId'),
        Academy.find({}).select('_id name tenantId')
    ]);

    const academyByTenant = new Map();
    for (const a of academies) {
        if (a.tenantId) academyByTenant.set(a.tenantId, a._id);
    }

    // Ensure each registered player account has a linked PlayerProfile
    for (const u of playerUsers) {
        const exists = await PlayerProfile.findOne({
            $or: [{ user: u._id }, ...(u.email ? [{ email: u.email.toLowerCase() }] : [])]
        }).select('_id user');

        if (!exists) {
            await PlayerProfile.create({
                user: u._id,
                academy: u.tenantId ? (academyByTenant.get(u.tenantId) || null) : null,
                tenantId: u.tenantId || null,
                name: u.name,
                email: u.email?.toLowerCase(),
                phone: u.phone || '',
                sports: u.sports?.length ? u.sports : ['Badminton'],
                city: u.city || '',
                state: u.state || '',
                country: u.country || 'India'
            });
        } else if (!exists.user) {
            await PlayerProfile.updateOne({ _id: exists._id }, { $set: { user: u._id } });
        }
    }
}

/**
 * Compute live match & tournament stats for all players from Registration + Match collections.
 */
function computeStatsForPlayer(player, registrations, matches) {
    const playerUserId = player.user?.toString();
    const playerEmail = player.email?.trim().toLowerCase();
    const playerName = player.name?.trim().toLowerCase();
    const allowNameFallback = !playerEmail && !playerUserId && Boolean(playerName);

    // Find registrations belonging to this player strictly by unique email / userId
    const playerRegs = registrations.filter((reg) => {
        if (playerUserId && reg.user?.toString() === playerUserId) return true;
        if (playerEmail && reg.teamMembers?.some(tm => tm.email?.trim().toLowerCase() === playerEmail)) return true;
        if (allowNameFallback) {
            if (reg.teamMembers?.some(tm => tm.name?.trim().toLowerCase() === playerName)) return true;
            if (reg.teamName?.trim().toLowerCase() === playerName) return true;
        }
        return false;
    });

    const tournamentIds = new Set(playerRegs.map(r => r.tournament?.toString()).filter(Boolean));
    const teamKeySet = new Set(
        playerRegs.map(r => `${r.tournament?.toString()}::${r.teamName?.trim().toLowerCase()}`)
    );

    let played = 0;
    let won = 0;
    let lost = 0;

    for (const m of matches) {
        if (m.status !== 'completed') continue;
        if (m.isBye) continue;
        const tId = m.tournament?.toString();
        const t1Name = m.team1?.name?.trim().toLowerCase();
        const t2Name = m.team2?.name?.trim().toLowerCase();
        if (t1Name === 'bye' || t2Name === 'bye') continue;

        const isTeam1 = teamKeySet.has(`${tId}::${t1Name}`) || (allowNameFallback && t1Name === playerName);
        const isTeam2 = teamKeySet.has(`${tId}::${t2Name}`) || (allowNameFallback && t2Name === playerName);

        if (isTeam1 || isTeam2) {
            played++;
            if ((isTeam1 && m.winner === 'team1') || (isTeam2 && m.winner === 'team2')) {
                won++;
            } else if (m.winner) {
                lost++;
            }
        }
    }

    const matchesPlayed = Math.max(player.matchesPlayed || 0, played);
    const matchesWon = Math.max(player.matchesWon || 0, won);
    const matchesLost = Math.max(player.matchesLost || 0, lost);
    const tournamentsPlayed = Math.max(player.tournamentsPlayed || 0, tournamentIds.size);
    const winRate = matchesPlayed > 0 ? Math.round((matchesWon / matchesPlayed) * 100) : 0;

    return {
        matchesPlayed,
        matchesWon,
        matchesLost,
        tournamentsPlayed,
        winRate
    };
}

// GET /api/players - Unified all-academy players directory (strictly excludes training students)
export async function GET(req) {
    try {
        const requester = await protect(req);
        const isSuperAdmin = requester?.role === 'owner';
        await connectDB();

        await syncPlayersCollection();

        const { searchParams } = new URL(req.url);
        const search = searchParams.get('search')?.trim().toLowerCase() || '';
        const academyId = searchParams.get('academyId') || '';
        const sport = searchParams.get('sport') || '';

        // Only include common players who registered/logged in with an email account (`user` linked)
        const filter = { isActive: { $ne: false }, user: { $ne: null } };
        if (academyId) {
            const lookup = buildAcademyLookup(academyId);
            if (lookup._id) {
                filter.academy = lookup._id;
            } else {
                const academyDoc = await Academy.findOne(lookup).select('_id').lean();
                if (!academyDoc) {
                    return NextResponse.json({ success: true, count: 0, players: [] });
                }
                filter.academy = academyDoc._id;
            }
        }
        if (sport) filter.sports = sport;

        const [players, registrations, matches, globalRankings] = await Promise.all([
            PlayerProfile.find(filter)
                .populate('academy', 'name slug tenantId location')
                .sort({ name: 1 })
                .lean(),
            Registration.find({ status: { $ne: 'rejected' } }).select('user tournament teamName teamMembers').lean(),
            Match.find({ status: 'completed', isBye: { $ne: true } }).select('tournament team1 team2 winner status isBye').lean(),
            computeGlobalPlayerRankings()
        ]);

        await ensureModelSlugs(PlayerProfile, players, {
            reserved: new Set(['profile', 'directory', 'tournaments', 'new', 'edit']),
            fallback: 'player'
        });

        let enriched = players.map((p) => {
            const stats = computeStatsForPlayer(p, registrations, matches);
            const ranking = globalRankings.statsByProfileId.get(String(p._id));
            const base = {
                ...p,
                ...stats,
                rank: ranking?.rank || null,
                rankingPoints: ranking?.rankingPoints || 0,
                championships: ranking?.championships || 0,
                runnerUps: ranking?.runnerUps || 0,
                semifinals: ranking?.semifinals || 0
            };
            if (!isSuperAdmin) {
                delete base.email;
            }
            return base;
        });

        if (search) {
            enriched = enriched.filter((p) =>
                p.name?.toLowerCase().includes(search) ||
                (isSuperAdmin && p.email?.toLowerCase().includes(search)) ||
                p.city?.toLowerCase().includes(search) ||
                p.academy?.name?.toLowerCase().includes(search) ||
                p.academyName?.toLowerCase().includes(search) ||
                p.sports?.some(s => s.toLowerCase().includes(search))
            );
        }

        // Sort by rankingPoints desc, then matchesWon desc, then matchesPlayed desc, then name
        enriched.sort((a, b) =>
            (b.rankingPoints || 0) - (a.rankingPoints || 0) ||
            b.matchesWon - a.matchesWon ||
            b.matchesPlayed - a.matchesPlayed ||
            a.name.localeCompare(b.name)
        );

        return NextResponse.json({
            count: enriched.length,
            data: enriched
        });
    } catch (error) {
        console.error('Error fetching players directory:', error);
        const status = error.message?.includes('Not authorized') ? 401 : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
