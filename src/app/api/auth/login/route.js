import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import connectDB from '@/lib/db';
import User from '@/models/User';
import Academy from '@/models/Academy';
import { generateToken } from '@/lib/auth';

export async function POST(req) {
    try {
        await connectDB();
        
        const body = await req.json();
        const { email, password } = body;
        const normalizedEmail = email.toLowerCase();
        
        const user = await User.findOne({ email: normalizedEmail });

        if (user && (await bcrypt.compare(password, user.password))) {
            if (user.isActive === false) {
                return NextResponse.json({ message: 'Account is disabled. Please contact your administrator.' }, { status: 403 });
            }

            // Ensure admin/referee has tenantId resolved from their associated academy if not yet stored on user
            let tenantId = user.tenantId || null;
            if (!tenantId && (user.role === 'admin' || user.role === 'referee') && user.associatedAcademies?.length > 0) {
                const academy = await Academy.findById(user.associatedAcademies[0].academy).select('tenantId');
                if (academy?.tenantId) {
                    tenantId = academy.tenantId;
                    await User.updateOne({ _id: user._id }, { $set: { tenantId } });
                    user.tenantId = tenantId;
                }
            }
            
            return NextResponse.json({
                _id: user.id,
                name: user.name,
                email: user.email,
                role: user.role,
                tenantId,
                sports: user.sports,
                token: generateToken(user)
            });
        } else {
            return NextResponse.json({ message: 'Invalid credentials' }, { status: 400 });
        }
    } catch (error) {
        console.error('Login Error:', error);
        return NextResponse.json({ 
            message: 'Server error', 
            error: error.message,
            stack: process.env.NODE_ENV === 'development' ? error.stack : undefined
        }, { status: 500 });
    }
}
