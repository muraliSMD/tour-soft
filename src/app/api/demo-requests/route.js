import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import DemoRequest from '@/models/DemoRequest';
import { protect } from '@/lib/auth';
import { checkRateLimit } from '@/lib/rateLimit';

// POST /api/demo-requests - Public endpoint for submitting a demo/contact request
export async function POST(req) {
    try {
        const rateLimited = checkRateLimit(req, { key: 'demo-requests', limit: 10, windowMs: 15 * 60 * 1000 });
        if (rateLimited) return rateLimited;

        await connectDB();
        const body = await req.json();
        const { name, email, phone, academyName, city, plan, preferredDate, message } = body;

        if (!name?.trim() || !email?.trim() || !phone?.trim() || !academyName?.trim() || !city?.trim() || !plan) {
            return NextResponse.json(
                { message: 'Please fill in all required fields (Name, Email, Phone, Academy Name, City, and Plan).' },
                { status: 400 }
            );
        }

        const request = await DemoRequest.create({
            name: name.trim(),
            email: email.trim().toLowerCase(),
            phone: phone.trim(),
            academyName: academyName.trim(),
            city: city.trim(),
            plan: ['Basic', 'Pro'].includes(plan) ? plan : 'Pro',
            preferredDate: preferredDate || '',
            message: message?.trim() || ''
        });

        return NextResponse.json({
            success: true,
            message: 'Demo request submitted successfully! Our team will contact you shortly.',
            data: request
        }, { status: 201 });
    } catch (error) {
        console.error('Error creating demo request:', error);
        return NextResponse.json({ message: error.message || 'Server error' }, { status: 500 });
    }
}

// GET /api/demo-requests - Platform Owner only
export async function GET(req) {
    try {
        const user = await protect(req);
        if (user.role !== 'owner') {
            return NextResponse.json({ message: 'Only platform owners can view demo requests' }, { status: 403 });
        }

        await connectDB();
        const { searchParams } = new URL(req.url);
        const status = searchParams.get('status');

        const filter = {};
        if (status && status !== 'all') {
            filter.status = status;
        }

        const requests = await DemoRequest.find(filter).sort({ createdAt: -1 }).lean();
        return NextResponse.json({ count: requests.length, data: requests });
    } catch (error) {
        console.error('Error fetching demo requests:', error);
        const status = error.message?.includes('Not authorized') ? 401 : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
