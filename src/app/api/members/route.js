import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Member from '@/models/Member';
import { protect, requireAdmin } from '@/lib/auth';
import { resolveTenantContext, withTenantFilter, TenantError } from '@/lib/tenant';
import { ensureModelSlugs } from '@/lib/slugs';

const MEMBER_RESERVED_SLUGS = new Set(['add', 'attendance', 'new', 'edit']);

// GET /api/members
export async function GET(req) {
    try {
        const user = await protect(req);
        requireAdmin(user);
        await connectDB();

        const tenantCtx = await resolveTenantContext(req, user, { required: user.role !== 'owner' });

        const { searchParams } = new URL(req.url);
        const queryUser = searchParams.get('user');
        
        let filter = {};
        if (user.role === 'owner' && queryUser) {
            filter.user = queryUser;
        }
        filter = withTenantFilter(tenantCtx.tenantId, filter);

        const members = await Member.find(filter).sort({ name: 1 });
        await ensureModelSlugs(Member, members, {
            scopeKey: 'tenantId',
            reserved: MEMBER_RESERVED_SLUGS,
            fallback: 'member'
        });
        return NextResponse.json(members);
    } catch (error) {
        console.error('Error fetching members:', error);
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

// POST /api/members
export async function POST(req) {
    try {
        const user = await protect(req);
        requireAdmin(user);
        await connectDB();

        const tenantCtx = await resolveTenantContext(req, user, { required: true });

        const body = await req.json();
        const { name, email, phone, parentName, parentWhatsapp, type, batch, category, joiningDate, monthlyFee, notes } = body;

        const parsedMonthlyFee = Number(monthlyFee);

        const member = await Member.create({
            tenantId: tenantCtx.tenantId,
            academy: tenantCtx.academy?._id,
            user: user.id,
            name,
            email,
            phone,
            parentName: parentName || '',
            parentWhatsapp: parentWhatsapp || '',
            type,
            batch,
            category,
            joiningDate,
            monthlyFee: Number.isFinite(parsedMonthlyFee) && parsedMonthlyFee >= 0 ? parsedMonthlyFee : 0,
            notes
        });

        return NextResponse.json(member, { status: 201 });
    } catch (error) {
        console.error('Error creating member:', error);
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
