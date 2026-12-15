
import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import User from '@/models/User';
import { checkRateLimit } from '@/lib/rateLimit';

export async function POST(req) {
    try {
        const rateLimited = checkRateLimit(req, { key: 'auth-check-email', limit: 15, windowMs: 15 * 60 * 1000 });
        if (rateLimited) return rateLimited;

        await connectDB();
        const body = await req.json();
        const { email } = body || {};

        if (!email || typeof email !== 'string' || !email.trim()) {
            return NextResponse.json({ message: 'Email is required' }, { status: 400 });
        }

        const user = await User.findOne({ email: email.trim().toLowerCase() });

        return NextResponse.json({ exists: !!user });
    } catch (error) {
        console.error('Error checking email:', error);
        return NextResponse.json({ message: 'Server error' }, { status: 500 });
    }
}
