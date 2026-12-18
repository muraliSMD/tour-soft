"use client";

import React, { Suspense } from 'react';
import LiveBroadcastScreen from '@/components/match/LiveBroadcastScreen';

export default function LiveBroadcastPage() {
    return (
        <Suspense
            fallback={
                <div className="min-h-screen bg-[#07090d] text-white flex items-center justify-center">
                    <div className="w-10 h-10 rounded-full border-4 border-primary/30 border-t-primary animate-spin" />
                </div>
            }
        >
            <LiveBroadcastScreen mode="public" backHref="/" backLabel="Home" />
        </Suspense>
    );
}
