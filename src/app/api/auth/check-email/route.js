import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import User from '@/models/User';
import Registration from '@/models/Registration';
import { checkRateLimit } from '@/lib/rateLimit';
import '@/models/Tournament';

export async function POST(req) {
    try {
        const rateLimited = checkRateLimit(req, { key: 'auth-check-email', limit: 30, windowMs: 15 * 60 * 1000 });
        if (rateLimited) return rateLimited;

        await connectDB();
        const body = await req.json();
        const { email } = body || {};

        if (!email || typeof email !== 'string' || !email.trim()) {
            return NextResponse.json({ message: 'Email is required' }, { status: 400 });
        }

        const cleanEmail = email.trim().toLowerCase();
        const emailRegex = new RegExp(`^${cleanEmail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');

        const [user, registrations] = await Promise.all([
            User.findOne({ email: emailRegex }).select('_id name').lean(),
            Registration.find({
                'teamMembers.email': emailRegex,
                status: { $ne: 'rejected' }
            })
                .populate('tournament', 'title slug status startDate')
                .select('teamName tournament status')
                .sort({ createdAt: -1 })
                .limit(5)
                .lean()
        ]);

        const pendingTournaments = registrations
            .filter((r) => r.tournament)
            .map((r) => ({
                teamName: r.teamName,
                tournamentTitle: r.tournament.title,
                tournamentSlug: r.tournament.slug || String(r.tournament._id),
                status: r.status
            }));

        return NextResponse.json({
            exists: Boolean(user),
            pendingRegistrationsCount: registrations.length,
            pendingTournaments
        });
    } catch (error) {
        console.error('Error checking email:', error);
        return NextResponse.json({ message: 'Server error' }, { status: 500 });
    }
}
