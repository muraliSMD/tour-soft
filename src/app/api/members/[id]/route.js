import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Member from '@/models/Member';
import { protect, requireAdmin } from '@/lib/auth';
import { resolveTenantContext, assertTenantAccess, TenantError } from '@/lib/tenant';
import { findModelByIdOrSlug } from '@/lib/slugs';

const MEMBER_RESERVED_SLUGS = new Set(['add', 'attendance', 'new', 'edit']);

export async function GET(req, { params }) {
    try {
        const user = await protect(req);
        requireAdmin(user);
        await connectDB();
        
        const tenantCtx = await resolveTenantContext(req, user, { required: user.role !== 'owner' });
        const { id } = await params;
        const scopeFilter = tenantCtx.tenantId ? { tenantId: tenantCtx.tenantId } : {};
        const member = await findModelByIdOrSlug(Member, id, {
            scopeFilter,
            scopeKey: 'tenantId',
            reserved: MEMBER_RESERVED_SLUGS,
            fallback: 'member'
        });

        assertTenantAccess(member, tenantCtx);
        return NextResponse.json(member);
    } catch (error) {
        console.error('Error fetching member:', error);
        const status = error instanceof TenantError ? error.status : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}

export async function PUT(req, { params }) {
    try {
        const user = await protect(req);
        requireAdmin(user);
        await connectDB();
        
        const tenantCtx = await resolveTenantContext(req, user, { required: user.role !== 'owner' });
        const { id } = await params;
        const scopeFilter = tenantCtx.tenantId ? { tenantId: tenantCtx.tenantId } : {};
        const member = await findModelByIdOrSlug(Member, id, {
            scopeFilter,
            scopeKey: 'tenantId',
            reserved: MEMBER_RESERVED_SLUGS,
            fallback: 'member'
        });

        assertTenantAccess(member, tenantCtx);

        const body = await req.json();
        const { name, email, phone, parentName, parentWhatsapp, type, batch, category, status, notes, monthlyFee, joiningDate } = body;

        if (name !== undefined) member.name = name;
        if (email !== undefined) member.email = email;
        if (phone !== undefined) member.phone = phone;
        if (parentName !== undefined) member.parentName = parentName;
        if (parentWhatsapp !== undefined) member.parentWhatsapp = parentWhatsapp;
        if (type !== undefined) member.type = type;
        if (batch !== undefined) member.batch = batch;
        if (category !== undefined) member.category = category;
        if (status !== undefined) member.status = status;
        if (notes !== undefined) member.notes = notes;
        if (monthlyFee !== undefined) {
            const parsedFee = Number(monthlyFee);
            if (Number.isFinite(parsedFee) && parsedFee >= 0) member.monthlyFee = parsedFee;
        }
        if (joiningDate !== undefined) member.joiningDate = joiningDate;

        await member.save();
        return NextResponse.json(member);
    } catch (error) {
        console.error('Error updating member:', error);
        const status = error instanceof TenantError ? error.status : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}

export async function DELETE(req, { params }) {
    try {
        const user = await protect(req);
        requireAdmin(user);
        await connectDB();
        
        const tenantCtx = await resolveTenantContext(req, user, { required: user.role !== 'owner' });
        const { id } = await params;
        const scopeFilter = tenantCtx.tenantId ? { tenantId: tenantCtx.tenantId } : {};
        const member = await findModelByIdOrSlug(Member, id, {
            scopeFilter,
            scopeKey: 'tenantId',
            reserved: MEMBER_RESERVED_SLUGS,
            fallback: 'member'
        });

        assertTenantAccess(member, tenantCtx);
        
        const isOwner = user.role === 'owner';
        const isTenantAdmin = user.role === 'admin' && member.tenantId === tenantCtx.tenantId;
        const isCreator = member.user.toString() === user.id;

        if (!isOwner && !isTenantAdmin && !isCreator) {
             return NextResponse.json({ message: 'Not authorized to delete this member' }, { status: 403 });
        }
        
        await member.deleteOne();
        return NextResponse.json({ message: 'Member removed' });
    } catch (error) {
         console.error('Error deleting member:', error);
         const status = error instanceof TenantError ? error.status : 500;
         return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
