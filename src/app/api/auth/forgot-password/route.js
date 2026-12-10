import { NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import connectDB from '@/lib/db';
import User from '@/models/User';
import { checkRateLimit } from '@/lib/rateLimit';

// POST /api/auth/forgot-password - Request a short-lived password reset token
export async function POST(req) {
    try {
        const rateLimited = checkRateLimit(req, { key: 'auth-forgot', limit: 5, windowMs: 15 * 60 * 1000 });
        if (rateLimited) return rateLimited;

        await connectDB();
        const { email } = await req.json();

        if (!email) {
            return NextResponse.json({ message: 'Email is required' }, { status: 400 });
        }

        const user = await User.findOne({ email: email.toLowerCase() });
        if (!user) {
            // Return generic response to avoid account enumeration
            return NextResponse.json({
                message: 'If an account with that email exists, a reset code has been generated.'
            });
        }

        const resetToken = jwt.sign(
            { id: user._id, purpose: 'password-reset' },
            process.env.JWT_SECRET,
            { expiresIn: '15m' }
        );

        // In development (no SMTP configured), return the token so the reset flow can be completed in-app
        return NextResponse.json({
            message: 'Password reset token generated (valid for 15 minutes).',
            resetToken: process.env.NODE_ENV !== 'production' ? resetToken : undefined
        });
    } catch (error) {
        console.error('Forgot password error:', error);
        return NextResponse.json({ message: 'Server error' }, { status: 500 });
    }
}

// PUT /api/auth/forgot-password - Complete password reset using token
export async function PUT(req) {
    try {
        const rateLimited = checkRateLimit(req, { key: 'auth-reset', limit: 5, windowMs: 15 * 60 * 1000 });
        if (rateLimited) return rateLimited;

        await connectDB();
        const { token, newPassword } = await req.json();

        if (!token || !newPassword) {
            return NextResponse.json({ message: 'Reset token and new password are required' }, { status: 400 });
        }

        if (newPassword.length < 6) {
            return NextResponse.json({ message: 'Password must be at least 6 characters' }, { status: 400 });
        }

        let decoded;
        try {
            decoded = jwt.verify(token, process.env.JWT_SECRET);
        } catch {
            return NextResponse.json({ message: 'Invalid or expired reset token' }, { status: 400 });
        }

        if (decoded.purpose !== 'password-reset') {
            return NextResponse.json({ message: 'Invalid reset token' }, { status: 400 });
        }

        const user = await User.findById(decoded.id);
        if (!user) {
            return NextResponse.json({ message: 'User not found' }, { status: 404 });
        }

        const salt = await bcrypt.genSalt(10);
        user.password = await bcrypt.hash(newPassword, salt);
        await user.save();

        return NextResponse.json({ message: 'Password has been reset successfully. You can now log in.' });
    } catch (error) {
        console.error('Reset password error:', error);
        return NextResponse.json({ message: 'Server error' }, { status: 500 });
    }
}
