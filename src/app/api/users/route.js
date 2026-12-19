import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import User from '@/models/User';
import Academy from '@/models/Academy';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { protect, requireAdmin } from '@/lib/auth';
import { resolveTenantContext, withTenantFilter, TenantError } from '@/lib/tenant';
import { hashOtp } from '@/lib/mailer';

// GET /api/users - Get users scoped to active tenant
export async function GET(req) {
    try {
        const user = await protect(req);
        requireAdmin(user);
        await connectDB();

        const tenantCtx = await resolveTenantContext(req, user, { required: user.role !== 'owner' });
        const { searchParams } = new URL(req.url);
        const roleFilter = searchParams.get('role');
        const createdByFilter = searchParams.get('createdBy');

        let query = {};
        if (user.role !== 'owner') {
            if (roleFilter && roleFilter !== 'owner') {
                query.role = roleFilter;
            } else if (roleFilter === 'owner') {
                return NextResponse.json([]);
            } else {
                query.role = { $ne: 'owner' };
            }
        } else if (roleFilter) {
            query.role = roleFilter;
        }
        if (createdByFilter) {
            query.createdBy = createdByFilter;
        }
        query = withTenantFilter(tenantCtx.tenantId, query);

        const users = await User.find(query)
            .select('-password')
            .populate('associatedAcademies.academy', 'name slug tenantId')
            .sort({ createdAt: -1 });

        return NextResponse.json(users);
    } catch (error) {
        console.error('Error fetching users:', error);
        const status = error instanceof TenantError
            ? error.status
            : error.message?.includes('Not authorized as an admin')
                ? 403
                : error.message?.includes('Not authorized')
                    ? 401
                    : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}

// POST /api/users - Create user inside active or explicitly selected academy tenant
export async function POST(req) {
    try {
        const user = await protect(req);
        requireAdmin(user);
        await connectDB();

        const tenantCtx = await resolveTenantContext(req, user, { required: user.role !== 'owner' });

        const body = await req.json();
        const {
            name,
            email,
            password,
            role,
            sports,
            academyId,
            phone,
            pincode,
            city,
            state,
            country,
            otp,
            otpToken
        } = body;
        if (!name || typeof name !== 'string' || !name.trim()) {
            return NextResponse.json({ message: 'Name is required' }, { status: 400 });
        }
        if (!email || typeof email !== 'string' || !email.trim()) {
            return NextResponse.json({ message: 'Email is required' }, { status: 400 });
        }
        if (!password || typeof password !== 'string' || password.length < 6) {
            return NextResponse.json({ message: 'Password must be at least 6 characters' }, { status: 400 });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const userExists = await User.findOne({ email: normalizedEmail });
        if (userExists) {
            return NextResponse.json({ message: 'User already exists' }, { status: 400 });
        }

        const requestedRole = role || (user.role === 'admin' ? 'referee' : 'player');
        if (user.role !== 'owner' && requestedRole !== 'referee') {
            return NextResponse.json(
                { message: 'Academy admins can only create referee accounts' },
                { status: 403 }
            );
        }

        // Require stateless verified 6-digit Email OTP when creating an Admin account (zero pre-OTP DB writes)
        if (requestedRole === 'admin') {
            const cleanOtp = typeof otp === 'string' ? otp.trim() : '';
            const cleanToken = typeof otpToken === 'string' ? otpToken.trim() : '';
            if (!/^\d{6}$/.test(cleanOtp) || !cleanToken) {
                return NextResponse.json(
                    { message: 'Please send and enter a valid 6-digit Email OTP to create an Admin account.' },
                    { status: 400 }
                );
            }
            let decoded;
            try {
                decoded = jwt.verify(cleanToken, process.env.JWT_SECRET);
            } catch {
                return NextResponse.json(
                    { message: 'OTP has expired. Please send a new 6-digit OTP.' },
                    { status: 400 }
                );
            }
            if (decoded?.purpose !== 'admin-create' || decoded.email !== normalizedEmail) {
                return NextResponse.json(
                    { message: 'OTP does not match this email address. Please send a new OTP.' },
                    { status: 400 }
                );
            }
            const actualBuf = Buffer.from(hashOtp(cleanOtp), 'utf8');
            const expectedBuf = Buffer.from(String(decoded.otpHash || ''), 'utf8');
            if (actualBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(actualBuf, expectedBuf)) {
                return NextResponse.json({ message: 'Invalid 6-digit OTP code.' }, { status: 400 });
            }
        }

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        // Resolve target academy (explicit academyId for owner, or locked tenant academy for admin)
        let targetAcademy = tenantCtx.academy || null;
        if (user.role === 'owner' && academyId) {
            targetAcademy = await Academy.findById(academyId);
            if (!targetAcademy) {
                return NextResponse.json({ message: 'Selected academy not found' }, { status: 404 });
            }
        }

        const associatedAcademies = [];
        let assignedTenantId = null;
        let assignedAcademyName = '';

        if (targetAcademy && ['admin', 'referee'].includes(requestedRole)) {
            associatedAcademies.push({
                academy: targetAcademy._id,
                role: requestedRole
            });
            assignedTenantId = targetAcademy.tenantId;
            assignedAcademyName = targetAcademy.name;
        } else if (requestedRole !== 'owner' && tenantCtx.tenantId) {
            assignedTenantId = tenantCtx.tenantId;
        }

        const newUser = await User.create({
            name,
            email: normalizedEmail,
            password: hashedPassword,
            role: requestedRole,
            tenantId: requestedRole === 'owner' ? null : assignedTenantId,
            academyName: assignedAcademyName,
            sports: sports || [],
            phone,
            pincode,
            city,
            state,
            country,
            associatedAcademies,
            createdBy: user._id
        });

        if (newUser) {
            const populatedUser = await User.findById(newUser._id)
                .select('-password')
                .populate('associatedAcademies.academy', 'name slug tenantId');
            return NextResponse.json(populatedUser, { status: 201 });
        } else {
             return NextResponse.json({ message: 'Invalid user data' }, { status: 400 });
        }

    } catch (error) {
        console.error('Error creating user:', error);
        const status = error instanceof TenantError
            ? error.status
            : error.message?.includes('Not authorized as an admin')
                ? 403
                : error.message?.includes('Not authorized')
                    ? 401
                    : 500;
        return NextResponse.json({ message: status === 500 ? 'Server error' : error.message }, { status });
    }
}
