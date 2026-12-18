"use client";

import React, { Suspense } from 'react';
import LiveBroadcastScreen from '@/components/match/LiveBroadcastScreen';
import useAuthStore from '@/store/useAuthStore';
import { dashboardPath } from '@/lib/routes';

function AcademyLiveTvInner() {
    const { user, activeTenantSlug } = useAuthStore();
    const to = (subpath) => dashboardPath(subpath, user, activeTenantSlug);

    if (user && !['owner', 'admin', 'referee'].includes(user.role)) {
        return (
            <div className="text-center text-text-muted py-16">
                Live TV Broadcast is available for Academy Admins and Staff.
            </div>
        );
    }

    return (
        <LiveBroadcastScreen
            mode="academy"
            backHref={to('/tournaments')}
            backLabel="Dashboard"
            dashboardEmbedded={false}
        />
    );
}

export default function AcademyLiveTvPage() {
    return (
        <Suspense
            fallback={
                <div className="min-h-[60vh] flex items-center justify-center">
                    <div className="w-10 h-10 rounded-full border-4 border-primary/30 border-t-primary animate-spin" />
                </div>
            }
        >
            <AcademyLiveTvInner />
        </Suspense>
    );
}
