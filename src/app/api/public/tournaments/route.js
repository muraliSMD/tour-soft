import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Tournament from '@/models/Tournament';
import Registration from '@/models/Registration';
import Match from '@/models/Match';
import { ensureTournamentSlugs } from '@/lib/tournamentSlug';
import '@/models/Academy';

// GET /api/public/tournaments
// Publicly lists all tournaments posted by academies so players can discover and register.
export async function GET(req) {
    try {
        await connectDB();

        const { searchParams } = new URL(req.url);
        const statusParam = (searchParams.get('status') || '').toLowerCase();
        const limitParam = parseInt(searchParams.get('limit') || '0', 10);

        const query = {};
        if (statusParam === 'open' || statusParam === 'draft') {
            query.status = 'Draft';
        } else if (statusParam === 'active' || statusParam === 'live') {
            query.status = 'Active';
        } else if (statusParam === 'upcoming' || statusParam === 'upcoming_active') {
            query.status = { $in: ['Draft', 'Active'] };
        } else if (statusParam === 'completed') {
            query.status = 'Completed';
        }

        let dbQuery = Tournament.find(query)
            .select('title slug game format event ageCategory ageCutoffDate eligibilityCategory registrationScope allowedCity status startDate endDate maxParticipants academy tenantId createdAt')
            .populate('academy', 'name slug location logo mapLink')
            .sort({ createdAt: -1 });

        if (limitParam > 0 && Number.isFinite(limitParam)) {
            dbQuery = dbQuery.limit(Math.min(limitParam, 50));
        }

        const tournaments = await dbQuery.lean();
        await ensureTournamentSlugs(Tournament, tournaments);

        if (tournaments.length === 0) {
            return NextResponse.json([]);
        }

        const tournamentIds = tournaments.map((t) => t._id);
        const [counts, matchStats] = await Promise.all([
            Registration.aggregate([
                {
                    $match: {
                        tournament: { $in: tournamentIds },
                        status: { $ne: 'rejected' }
                    }
                },
                {
                    $group: {
                        _id: '$tournament',
                        count: { $sum: 1 }
                    }
                }
            ]),
            Match.aggregate([
                { $match: { tournament: { $in: tournamentIds } } },
                {
                    $group: {
                        _id: '$tournament',
                        liveCount: {
                            $sum: { $cond: [{ $eq: ['$status', 'in-progress'] }, 1, 0] }
                        },
                        completedCount: {
                            $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] }
                        },
                        totalMatches: { $sum: 1 }
                    }
                }
            ])
        ]);

        const countMap = new Map(counts.map((c) => [String(c._id), c.count]));
        const matchStatMap = new Map(matchStats.map((m) => [String(m._id), m]));

        const enriched = tournaments.map((t) => {
            const ms = matchStatMap.get(String(t._id));
            return {
                ...t,
                registeredCount: countMap.get(String(t._id)) || 0,
                liveMatchCount: ms?.liveCount || 0,
                completedMatchCount: ms?.completedCount || 0,
                totalMatches: ms?.totalMatches || 0
            };
        });

        return NextResponse.json(enriched);
    } catch (error) {
        console.error('Error fetching public tournaments:', error);
        return NextResponse.json({ message: 'Failed to load tournaments' }, { status: 500 });
    }
}
