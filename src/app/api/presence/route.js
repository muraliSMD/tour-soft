import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import ActiveSession from '@/models/ActiveSession';
import { protect } from '@/lib/auth';

const ACTIVE_WINDOW_MS = 90 * 1000; // Consider sessions active if seen within last 90 seconds

// POST /api/presence - Heartbeat for both public website visitors and logged-in users
export async function POST(req) {
    try {
        await connectDB();

        let body = {};
        try {
            body = await req.json();
        } catch {
            // Handle sendBeacon or empty body gracefully
        }

        const url = new URL(req.url);
        const action = body?.action || url.searchParams.get('action') || 'ping';
        const rawSessionId = body?.sessionId || url.searchParams.get('sessionId') || '';
        const sessionId = String(rawSessionId).trim().slice(0, 100);

        if (!sessionId) {
            return NextResponse.json({ ok: false, message: 'sessionId is required' }, { status: 400 });
        }

        if (action === 'leave') {
            await ActiveSession.deleteOne({ sessionId });
            return NextResponse.json({ ok: true });
        }

        const currentPath = typeof body?.currentPath === 'string'
            ? body.currentPath.trim().slice(0, 200) || '/'
            : '/';

        // Identify logged-in user if valid Bearer token is provided
        let authUser = null;
        const authHeader = req.headers.get('authorization');
        if (authHeader && authHeader.startsWith('Bearer ')) {
            try {
                authUser = await protect(req);
            } catch {
                authUser = null;
            }
        }

        const updateDoc = authUser
            ? {
                user: authUser._id,
                name: authUser.name || '',
                email: authUser.email || '',
                role: ['owner', 'admin', 'referee', 'player'].includes(authUser.role) ? authUser.role : 'player',
                currentPath,
                lastSeenAt: new Date()
            }
            : {
                user: null,
                name: '',
                email: '',
                role: 'guest',
                currentPath,
                lastSeenAt: new Date()
            };

        await ActiveSession.findOneAndUpdate(
            { sessionId },
            { $set: updateDoc },
            { upsert: true, new: true }
        );

        return NextResponse.json({ ok: true });
    } catch (error) {
        console.error('Presence heartbeat error:', error);
        return NextResponse.json({ ok: false, message: 'Server error' }, { status: 500 });
    }
}

// DELETE /api/presence?sessionId=... - Remove session on logout/close
export async function DELETE(req) {
    try {
        await connectDB();
        const url = new URL(req.url);
        const sessionId = (url.searchParams.get('sessionId') || '').trim().slice(0, 100);
        if (sessionId) {
            await ActiveSession.deleteOne({ sessionId });
        }
        return NextResponse.json({ ok: true });
    } catch (error) {
        console.error('Presence delete error:', error);
        return NextResponse.json({ ok: false }, { status: 500 });
    }
}

// GET /api/presence - Super Admin (owner) only: live active website visitors & logged-in users
export async function GET(req) {
    try {
        const requester = await protect(req);
        if (requester.role !== 'owner') {
            return NextResponse.json({ message: 'Forbidden: Super Admin access only' }, { status: 403 });
        }

        await connectDB();

        const cutoff = new Date(Date.now() - ACTIVE_WINDOW_MS);
        const sessions = await ActiveSession.find({
            lastSeenAt: { $gte: cutoff },
            role: { $ne: 'owner' }
        })
            .sort({ lastSeenAt: -1 })
            .lean();

        const guestVisitors = [];
        const loggedInMap = new Map();

        for (const s of sessions) {
            if (s.user) {
                const key = String(s.user);
                if (!loggedInMap.has(key)) {
                    loggedInMap.set(key, {
                        userId: key,
                        name: s.name || 'User',
                        email: s.email || '',
                        role: s.role || 'player',
                        currentPath: s.currentPath || '/',
                        lastSeenAt: s.lastSeenAt,
                        sessionsCount: 1
                    });
                } else {
                    const existing = loggedInMap.get(key);
                    existing.sessionsCount += 1;
                }
            } else {
                guestVisitors.push({
                    sessionId: s.sessionId,
                    currentPath: s.currentPath || '/',
                    lastSeenAt: s.lastSeenAt
                });
            }
        }

        const loggedInUsers = Array.from(loggedInMap.values());
        const roleBreakdown = { admin: 0, referee: 0, player: 0 };
        for (const u of loggedInUsers) {
            if (roleBreakdown[u.role] !== undefined) {
                roleBreakdown[u.role] += 1;
            }
        }

        return NextResponse.json({
            totalWebsiteActive: guestVisitors.length + loggedInUsers.length,
            guestVisitorsCount: guestVisitors.length,
            loggedInUsersCount: loggedInUsers.length,
            roleBreakdown,
            websiteVisitors: guestVisitors,
            loggedInUsers,
            updatedAt: new Date().toISOString()
        });
    } catch (error) {
        console.error('Presence fetch error:', error);
        const status = error.message?.includes('Not authorized') ? 401 : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
