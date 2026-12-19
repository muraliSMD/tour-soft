import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Match from '@/models/Match';
import Tournament from '@/models/Tournament';
import { protect, requireAdmin } from '@/lib/auth';
import { resolveTenantContext, assertTenantAccess, withTenantFilter, TenantError } from '@/lib/tenant';
import { emitLiveUpdate } from '@/lib/liveEvents';
import Academy from '@/models/Academy';
import { buildAcademyLookup } from '@/lib/slugs';
import { findTournamentByIdOrSlug } from '@/lib/tournamentSlug';
import { autoPauseStaleMatches } from '@/lib/autoPauseMatches';
import { getAcademyCourtCount, allocateCourtNumber } from '@/lib/courts';

// Ensure models are registered
import '@/models/Tournament';
import '@/models/User';

// GET /api/matches
export async function GET(req) {
    try {
        await connectDB();
        const { searchParams } = new URL(req.url);
        const academyId = searchParams.get('academyId');
        
        let user;
        try {
             user = await protect(req);
        } catch (e) {
            // User is not logged in.
            // If no user, we ONLY allow fetching matches if 'academyId' is provided (Public View for an Academy)
            // Or if we want to show all public matches?
            // User requirement: "players can view all tournaments conducted by academy and scorecard of all matches"
             
            if (!academyId) {
                 // If no specific academy filter, and no user, we might restrict listing ALL matches globally to prevent scraping.
                 // But for now, let's allow it but maybe limit fields?
                 // Or just proceed as "Guest" who sees everything?
                 // Let's allow public access for now.
                 user = { role: 'player' }; // Treat as guest/player
            } else {
                 user = { role: 'player' };
            }
        }

        let matches;
        
        if (academyId) {
             const academy = await Academy.findOne(buildAcademyLookup(academyId)).select('tenantId');
             if (academy?.tenantId) {
                 matches = await Match.find({ tenantId: academy.tenantId })
                    .populate('tournament', 'title game status')
                    .populate('referee', 'name')
                    .sort({ createdAt: -1 });
             } else {
                 matches = [];
             }
        } else if (user.role === 'owner') {
             const tenantCtx = await resolveTenantContext(req, user, { required: false });
             matches = await Match.find(withTenantFilter(tenantCtx.tenantId, {}))
                .populate('tournament referee', 'title name');
        } else if (user.role === 'admin') {
             const tenantCtx = await resolveTenantContext(req, user, { required: true });
             matches = await Match.find({ tenantId: tenantCtx.tenantId })
                .populate('tournament referee', 'title name');
        } else if (user.role === 'referee') {
             const tenantCtx = await resolveTenantContext(req, user, { required: true });
             matches = await Match.find({ tenantId: tenantCtx.tenantId, referee: user._id })
                .populate('tournament', 'title');
        } else {
             const tenantIdParam = searchParams.get('tenantId');
             matches = await Match.find(withTenantFilter(tenantIdParam, {}))
                .populate('tournament referee', 'title name');
        }
        
        await autoPauseStaleMatches(matches);
        return NextResponse.json(matches);
    } catch (error) {
        console.error('Error fetching matches:', error);
        const status = error instanceof TenantError ? error.status : (error.message === 'Not authorized, token failed' ? 401 : 500);
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}

// POST /api/matches
export async function POST(req) {
    try {
        const user = await protect(req);
        requireAdmin(user);
        await connectDB();

        const tenantCtx = await resolveTenantContext(req, user, { required: user.role !== 'owner' });

        const body = await req.json();
        const { tournament, matchNumber, team1, team2, targetScore, group, courtNumber } = body;

        const cleanTeam1 = typeof team1 === 'string' ? team1.trim() : '';
        const cleanTeam2 = typeof team2 === 'string' ? team2.trim() : '';
        const parsedMatchNum = Number(matchNumber);
        const parsedTargetScore = targetScore !== undefined && targetScore !== '' ? Number(targetScore) : 20;

        if (!tournament || !cleanTeam1 || !cleanTeam2) {
            return NextResponse.json({ message: 'Tournament, Team 1, and Team 2 are required' }, { status: 400 });
        }
        if (cleanTeam1.toLowerCase() === cleanTeam2.toLowerCase()) {
            return NextResponse.json({ message: 'Team 1 and Team 2 must be different teams' }, { status: 400 });
        }
        if (!Number.isFinite(parsedMatchNum) || parsedMatchNum < 1) {
            return NextResponse.json({ message: 'Match number must be at least 1' }, { status: 400 });
        }
        if (!Number.isFinite(parsedTargetScore) || parsedTargetScore < 1) {
            return NextResponse.json({ message: 'Target score must be at least 1' }, { status: 400 });
        }

        const tournamentDoc = await findTournamentByIdOrSlug(Tournament, String(tournament));
        assertTenantAccess(tournamentDoc, tenantCtx);

        if (tournamentDoc.status === 'Completed') {
            return NextResponse.json({ message: 'Cannot add matches to a completed tournament' }, { status: 400 });
        }

        const numberOfCourts = await getAcademyCourtCount(tournamentDoc);
        const parsedCourt = courtNumber !== undefined && courtNumber !== '' && courtNumber !== null
            ? Math.floor(Number(courtNumber))
            : allocateCourtNumber(parsedMatchNum - 1, numberOfCourts);
        const finalCourtNumber = Number.isFinite(parsedCourt) && parsedCourt >= 1
            ? Math.min(50, parsedCourt)
            : 1;

        const match = await Match.create({
            tenantId: tournamentDoc.tenantId,
            tournament: tournamentDoc._id,
            matchNumber: parsedMatchNum,
            courtNumber: finalCourtNumber,
            team1: { name: cleanTeam1, score: 0 },
            team2: { name: cleanTeam2, score: 0 },
            targetScore: parsedTargetScore,
            group: group?.trim() || 'League'
        });

        emitLiveUpdate({ type: 'match-created', tournamentId: tournamentDoc._id.toString(), matchId: match._id });

        return NextResponse.json(match, { status: 201 });
    } catch (error) {
        console.error('Error creating match:', error);
        const status = error instanceof TenantError ? error.status : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
