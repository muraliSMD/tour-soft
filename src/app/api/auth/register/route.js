import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import connectDB from '@/lib/db';
import User from '@/models/User';
import { generateToken, protect } from '@/lib/auth';
import { resolveTenantContext } from '@/lib/tenant';
import { getPlayerSlug } from '@/lib/routes';
import { checkRateLimit } from '@/lib/rateLimit';

export async function POST(req) {
    try {
        const rateLimited = checkRateLimit(req, { key: 'auth-register', limit: 10, windowMs: 15 * 60 * 1000 });
        if (rateLimited) return rateLimited;

        await connectDB();
        
        const body = await req.json();
        const { name, email, password, role, sports, tenantId: bodyTenantId } = body;

        if (!name || !email || !password) {
            return NextResponse.json({ message: 'Please include all fields' }, { status: 400 });
        }

        if (typeof password !== 'string' || password.length < 6) {
            return NextResponse.json({ message: 'Password must be at least 6 characters' }, { status: 400 });
        }

        const normalizedEmail = String(email).trim().toLowerCase();

        // Check if user exists
        const userExists = await User.findOne({ email: normalizedEmail });
        if (userExists) {
            return NextResponse.json({ message: 'User already exists' }, { status: 400 });
        }

        // Strict RBAC: NEVER trust creatorRole from request body!
        // Public signups ALWAYS receive 'player'. Elevated roles require a verified JWT from owner/admin.
        const requestedRole = role || 'player';
        let assignedTenantId = null;

        if (requestedRole !== 'player') {
            let creator;
            try {
                creator = await protect(req);
            } catch {
                return NextResponse.json(
                    { message: 'Authentication required to create non-player accounts' },
                    { status: 403 }
                );
            }

            if (creator.role === 'owner') {
                assignedTenantId = bodyTenantId || null;
            } else if (creator.role === 'admin' && ['referee', 'player'].includes(requestedRole)) {
                const tenantCtx = await resolveTenantContext(req, creator, { required: true });
                assignedTenantId = tenantCtx.tenantId;
            } else {
                return NextResponse.json(
                    { message: 'You do not have permission to create this role' },
                    { status: 403 }
                );
            }
        }

        // Hash password
        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        // Create user
        const user = await User.create({
            name,
            email: normalizedEmail,
            password: hashedPassword,
            role: requestedRole,
            tenantId: assignedTenantId,
            sports: sports || []
        });

        if (user) {
            return NextResponse.json({
                _id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
                tenantId: user.tenantId,
                academySlug: user.role === 'player' ? getPlayerSlug(user.name) : null,
                sports: user.sports,
                token: generateToken(user)
            }, { status: 201 });
        } else {
            return NextResponse.json({ message: 'Invalid user data' }, { status: 400 });
        }

    } catch (error) {
        console.error('Registration Error:', error);
        return NextResponse.json({ message: 'Server error' }, { status: 500 });
    }
}
