import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import connectDB from '@/lib/db';
import User from '@/models/User';
import Academy from '@/models/Academy';
import { generateToken } from '@/lib/auth';
import { getPlayerSlug } from '@/lib/routes';
import { checkRateLimit } from '@/lib/rateLimit';

export async function POST(req) {
    try {
        const rateLimited = checkRateLimit(req, { key: 'auth-login', limit: 10, windowMs: 15 * 60 * 1000 });
        if (rateLimited) return rateLimited;

        await connectDB();
        
        const body = await req.json();
        const { email, password } = body || {};
        if (!email || typeof email !== 'string' || !password || typeof password !== 'string') {
            return NextResponse.json({ message: 'Email and password are required' }, { status: 400 });
        }
        const normalizedEmail = email.trim().toLowerCase();
        
        const user = await User.findOne({ email: normalizedEmail });

        if (user && (await bcrypt.compare(password, user.password))) {
            if (user.isActive === false) {
                return NextResponse.json({ message: 'Account is disabled. Please contact your administrator.' }, { status: 403 });
            }

            // Ensure admin/referee has tenantId & academySlug resolved from their associated academy
            let tenantId = user.tenantId || null;
            let academySlug = null;

            if (user.role === 'player') {
                academySlug = getPlayerSlug(user.name);
            } else if (user.role === 'admin' || user.role === 'referee') {
                let academy = null;
                if (tenantId) {
                    academy = await Academy.findOne({ tenantId }).select('name tenantId slug isActive deactivatedReason');
                } else if (user.associatedAcademies?.length > 0) {
                    academy = await Academy.findById(user.associatedAcademies[0].academy).select('name tenantId slug isActive deactivatedReason');
                    if (academy?.tenantId) {
                        tenantId = academy.tenantId;
                        await User.updateOne({ _id: user._id }, { $set: { tenantId } });
                        user.tenantId = tenantId;
                    }
                }
                if (academy && academy.isActive === false) {
                    const reasonText = academy.deactivatedReason
                        ? ` (${academy.deactivatedReason})`
                        : '';
                    return NextResponse.json(
                        {
                            code: 'TENANT_DEACTIVATED',
                            message: `Your academy "${academy.name}" is currently deactivated${reasonText}. Please renew your subscription or contact the super admin.`
                        },
                        { status: 403 }
                    );
                }
                academySlug = academy?.slug || null;
            } else if (user.role === 'owner') {
                const ownedAcademy = await Academy.findOne({ owner: user._id }).sort({ createdAt: 1 }).select('slug');
                academySlug = ownedAcademy?.slug || 'platform';
            }
            
            return NextResponse.json({
                _id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
                tenantId,
                academySlug,
                sports: user.sports,
                token: generateToken(user)
            });
        } else {
            return NextResponse.json({ message: 'Invalid credentials' }, { status: 400 });
        }
    } catch (error) {
        console.error('Login Error:', error);
        return NextResponse.json({ message: 'Server error' }, { status: 500 });
    }
}
