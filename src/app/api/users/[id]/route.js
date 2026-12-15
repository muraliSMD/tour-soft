import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import connectDB from '@/lib/db';
import User from '@/models/User';
import Academy from '@/models/Academy';
import { protect, requireAdmin } from '@/lib/auth';
import { resolveTenantContext, assertTenantAccess, TenantError } from '@/lib/tenant';

export async function GET(req, { params }) {
    try {
        const user = await protect(req);
        requireAdmin(user);
        await connectDB();
        
        const tenantCtx = await resolveTenantContext(req, user, { required: user.role !== 'owner' });
        const { id } = await params;
        const foundUser = await User.findById(id)
            .select('-password')
            .populate('associatedAcademies.academy', 'name slug tenantId');

        if (!foundUser) {
            return NextResponse.json({ message: 'User not found' }, { status: 404 });
        }

        assertTenantAccess(foundUser, tenantCtx);
        return NextResponse.json(foundUser);
    } catch (error) {
        console.error('Error fetching user:', error);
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

export async function PUT(req, { params }) {
    try {
        const user = await protect(req);
        requireAdmin(user);
        await connectDB();
        
        const tenantCtx = await resolveTenantContext(req, user, { required: user.role !== 'owner' });
        const { id } = await params;
        const foundUser = await User.findById(id);

        if (!foundUser) {
            return NextResponse.json({ message: 'User not found' }, { status: 404 });
        }

        assertTenantAccess(foundUser, tenantCtx);

        const body = await req.json();
        
        foundUser.name = body.name || foundUser.name;
        if (body.email && typeof body.email === 'string') {
            const nextEmail = body.email.trim().toLowerCase();
            if (nextEmail !== foundUser.email) {
                const emailTaken = await User.findOne({ email: nextEmail, _id: { $ne: foundUser._id } });
                if (emailTaken) {
                    return NextResponse.json({ message: 'Email is already in use' }, { status: 400 });
                }
                foundUser.email = nextEmail;
            }
        }
        if (body.role) {
            if (user.role === 'owner') {
                foundUser.role = body.role;
            } else if (body.role !== 'owner' && body.role !== 'admin') {
                foundUser.role = body.role;
            }
        }
        if (body.sports !== undefined) foundUser.sports = body.sports;
        if (body.isActive !== undefined) foundUser.isActive = body.isActive;
        if (body.academyName !== undefined) foundUser.academyName = body.academyName;
        if (body.phone !== undefined) foundUser.phone = body.phone;
        if (body.pincode !== undefined) foundUser.pincode = body.pincode;
        if (body.city !== undefined) foundUser.city = body.city;
        if (body.state !== undefined) foundUser.state = body.state;
        if (body.country !== undefined) foundUser.country = body.country;
        if (body.password && body.password.trim().length > 0) {
            const salt = await bcrypt.genSalt(10);
            foundUser.password = await bcrypt.hash(body.password, salt);
        }

        // Handle explicit academy assignment (Platform Owner only)
        if (user.role === 'owner' && body.academyId !== undefined) {
            if (body.academyId) {
                const targetAcademy = await Academy.findById(body.academyId);
                if (!targetAcademy) {
                    return NextResponse.json({ message: 'Selected academy not found' }, { status: 404 });
                }
                const assignedRole = ['admin', 'referee', 'owner'].includes(foundUser.role)
                    ? foundUser.role
                    : 'admin';
                foundUser.tenantId = foundUser.role === 'owner' ? null : targetAcademy.tenantId;
                foundUser.academyName = targetAcademy.name;
                foundUser.associatedAcademies = [{
                    academy: targetAcademy._id,
                    role: assignedRole
                }];
            } else if (foundUser.role !== 'owner') {
                // Explicitly unassigned
                foundUser.tenantId = null;
                foundUser.academyName = '';
                foundUser.associatedAcademies = [];
            }
        }

        const updatedUser = await foundUser.save();
        const populatedUser = await User.findById(updatedUser._id)
            .select('-password')
            .populate('associatedAcademies.academy', 'name slug tenantId');

        return NextResponse.json(populatedUser);
    } catch (error) {
         console.error('Error updating user:', error);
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

export async function DELETE(req, { params }) {
    try {
        const user = await protect(req);
        requireAdmin(user);
        await connectDB();
        
        const tenantCtx = await resolveTenantContext(req, user, { required: user.role !== 'owner' });
        const { id } = await params;
        const foundUser = await User.findById(id);

        if (!foundUser) {
            return NextResponse.json({ message: 'User not found' }, { status: 404 });
        }

        assertTenantAccess(foundUser, tenantCtx);

        if (foundUser._id.toString() === user._id.toString()) {
            return NextResponse.json({ message: 'You cannot delete your own account' }, { status: 400 });
        }

        await foundUser.deleteOne();
        return NextResponse.json({ message: 'User removed' });
    } catch (error) {
        console.error('Error deleting user:', error);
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
