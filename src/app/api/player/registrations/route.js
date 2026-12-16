
import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Registration from '@/models/Registration';
import { protect } from '@/lib/auth';

// Ensure models are registered
import '@/models/Tournament';

export async function GET(req) {
    try {
        const user = await protect(req);
        await connectDB();

        const orConditions = [{ user: user._id }];
        if (user.email) {
            orConditions.push({
                'teamMembers.email': { $regex: new RegExp(`^${user.email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }
            });
        }
        if (user.name?.trim()) {
            orConditions.push({
                'teamMembers.name': { $regex: new RegExp(`^${user.name.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') }
            });
        }

        const registrations = await Registration.find({ $or: orConditions })
            .populate('tournament', 'title game format event status startDate endDate entryFee academy')
            .sort('-createdAt');

        return NextResponse.json(registrations);
    } catch (error) {
        console.error('Error fetching player registrations:', error);
        const status = error.message?.includes('Not authorized') ? 401 : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
