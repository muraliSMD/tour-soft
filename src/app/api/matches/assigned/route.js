import { NextResponse } from 'next/server';
import connectDB from '@/lib/db';
import Match from '@/models/Match';
import { protect } from '@/lib/auth';
import { resolveTenantContext, withTenantFilter, TenantError } from '@/lib/tenant';
import { autoPauseStaleMatches } from '@/lib/autoPauseMatches';

// Ensure models are registered
import '@/models/Tournament';

export async function GET(req) {
    try {
        const user = await protect(req);
        await connectDB();

        const tenantCtx = await resolveTenantContext(req, user, { required: user.role === 'referee' });

        const matches = await Match.find(withTenantFilter(tenantCtx.tenantId, { referee: user._id }))
            .populate('tournament', 'title')
            .populate('referee', 'name email')
            .sort({ createdAt: 1 });
        
        await autoPauseStaleMatches(matches);
        return NextResponse.json(matches);
    } catch (error) {
        console.error('Error fetching assigned matches:', error);
        const status = error instanceof TenantError ? error.status : 500;
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
