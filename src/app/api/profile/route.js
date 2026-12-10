import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import connectDB from '@/lib/db';
import User from '@/models/User';
import '@/models/Academy';
import { protect } from '@/lib/auth';

// GET /api/profile - Fetch currently logged-in user's profile
export async function GET(req) {
    try {
        const user = await protect(req);
        await connectDB();

        const profile = await User.findById(user._id)
            .select('-password')
            .populate('associatedAcademies.academy', 'name slug tenantId');

        if (!profile) {
            return NextResponse.json({ message: 'User not found' }, { status: 404 });
        }

        return NextResponse.json(profile);
    } catch (error) {
        console.error('Error fetching profile:', error);
        const status = error.message?.includes('Not authorized') ? 401 : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}

// PUT /api/profile - Update own profile or change password
export async function PUT(req) {
    try {
        const user = await protect(req);
        await connectDB();

        const profile = await User.findById(user._id);
        if (!profile) {
            return NextResponse.json({ message: 'User not found' }, { status: 404 });
        }

        const body = await req.json();
        const {
            name,
            phone,
            pincode,
            city,
            state,
            country,
            currentPassword,
            newPassword
        } = body;

        if (name !== undefined && name.trim()) profile.name = name.trim();
        if (phone !== undefined) profile.phone = phone;
        if (pincode !== undefined) profile.pincode = pincode;
        if (city !== undefined) profile.city = city;
        if (state !== undefined) profile.state = state;
        if (country !== undefined) profile.country = country;

        // Password change requires verifying currentPassword
        if (newPassword && newPassword.trim().length > 0) {
            if (!currentPassword) {
                return NextResponse.json({ message: 'Current password is required to set a new password' }, { status: 400 });
            }
            const isMatch = await bcrypt.compare(currentPassword, profile.password);
            if (!isMatch) {
                return NextResponse.json({ message: 'Current password is incorrect' }, { status: 400 });
            }
            if (newPassword.length < 6) {
                return NextResponse.json({ message: 'New password must be at least 6 characters' }, { status: 400 });
            }
            const salt = await bcrypt.genSalt(10);
            profile.password = await bcrypt.hash(newPassword, salt);
        }

        await profile.save();

        const updated = await User.findById(profile._id)
            .select('-password')
            .populate('associatedAcademies.academy', 'name slug tenantId');

        return NextResponse.json(updated);
    } catch (error) {
        console.error('Error updating profile:', error);
        const status = error.message?.includes('Not authorized') ? 401 : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
