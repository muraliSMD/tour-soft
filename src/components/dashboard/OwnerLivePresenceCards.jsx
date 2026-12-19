"use client";

import React, { useEffect, useState, useCallback } from 'react';
import { Globe, UserCheck, RefreshCw, Mail, Radio } from 'lucide-react';
import Card from '@/components/ui/Card';
import api from '@/lib/axios';

const ROLE_STYLES = {
    owner: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
    admin: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
    referee: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    player: 'bg-green-500/15 text-green-400 border-green-500/30'
};

function formatTimeAgo(dateVal, nowMs) {
    if (!dateVal) return 'just now';
    const diffSec = Math.max(0, Math.floor((nowMs - new Date(dateVal).getTime()) / 1000));
    if (diffSec < 10) return 'just now';
    if (diffSec < 60) return `${diffSec}s ago`;
    return `${Math.floor(diffSec / 60)}m ago`;
}

export default function OwnerLivePresenceCards() {
    const [presence, setPresence] = useState(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [nowMs, setNowMs] = useState(() => Date.now());

    const fetchPresence = useCallback(async (silent = false) => {
        if (!silent) setRefreshing(true);
        try {
            const res = await api.get('/presence');
            setPresence(res.data);
            setNowMs(Date.now());
        } catch (err) {
            if (!silent) {
                console.error('Failed to fetch active presence:', err);
            }
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        fetchPresence(false);
        const intervalId = setInterval(() => {
            if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
            fetchPresence(true);
        }, 15000);

        return () => clearInterval(intervalId);
    }, [fetchPresence]);

    const totalWebsiteActive = presence?.totalWebsiteActive ?? 0;
    const guestVisitorsCount = presence?.guestVisitorsCount ?? 0;
    const loggedInUsersCount = presence?.loggedInUsersCount ?? 0;
    const roleBreakdown = presence?.roleBreakdown || { admin: 0, referee: 0, player: 0 };
    const websiteVisitors = presence?.websiteVisitors || [];
    const loggedInUsers = presence?.loggedInUsers || [];

    return (
        <section className="space-y-4">
            <div className="flex items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                    <Radio className="w-5 h-5 text-green-400" />
                    Live Active Users
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-green-500/15 text-green-400 border border-green-500/30">
                        <span className="w-1.5 h-1.5 rounded-full bg-green-400 animate-pulse" />
                        Live
                    </span>
                </h2>
                <button
                    type="button"
                    onClick={() => fetchPresence(false)}
                    disabled={refreshing}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-surface border border-white/10 text-xs font-medium text-text-muted hover:text-white hover:border-white/20 transition-colors cursor-pointer disabled:opacity-50"
                >
                    <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                    Refresh
                </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Card 1: Active on Website (All Visitors + Guests) */}
                <Card className="p-6 border-blue-500/25 bg-surface flex flex-col gap-4">
                    <div className="flex items-start justify-between gap-4">
                        <div className="flex items-center gap-3">
                            <div className="w-12 h-12 rounded-xl bg-blue-500/15 border border-blue-500/30 text-blue-400 flex items-center justify-center shrink-0">
                                <Globe className="w-6 h-6" />
                            </div>
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-wider text-text-muted">
                                    Active on Website
                                </p>
                                <div className="flex items-baseline gap-2 mt-0.5">
                                    <span className="text-3xl font-extrabold text-white tabular-nums">
                                        {loading ? '—' : totalWebsiteActive}
                                    </span>
                                    <span className="text-xs text-text-muted">online now</span>
                                </div>
                            </div>
                        </div>
                        <div className="flex flex-wrap justify-end gap-1.5">
                            <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white/5 border border-white/10 text-text-muted">
                                {guestVisitorsCount} Guest{guestVisitorsCount === 1 ? '' : 's'}
                            </span>
                            <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-green-500/15 border border-green-500/30 text-green-400">
                                {loggedInUsersCount} Signed In
                            </span>
                        </div>
                    </div>

                    <div className="border-t border-white/5 pt-3">
                        <div className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-2.5">
                            Public / Guest Visitors ({guestVisitorsCount})
                        </div>
                        {loading ? (
                            <p className="text-xs text-text-muted py-3">Loading live website traffic...</p>
                        ) : websiteVisitors.length === 0 ? (
                            <p className="text-xs text-text-muted py-3">
                                No unauthenticated guest visitors on public pages right now.
                            </p>
                        ) : (
                            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                                {websiteVisitors.map((visitor, idx) => (
                                    <div
                                        key={visitor.sessionId || idx}
                                        className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-background/60 border border-white/5 text-xs"
                                    >
                                        <div className="flex items-center gap-2 min-w-0">
                                            <span className="w-2 h-2 rounded-full bg-blue-400 shrink-0" />
                                            <span className="text-white font-medium shrink-0">Guest #{idx + 1}</span>
                                            <span className="text-text-muted font-mono truncate">
                                                {visitor.currentPath || '/'}
                                            </span>
                                        </div>
                                        <span className="text-[11px] text-text-muted shrink-0">
                                            {formatTimeAgo(visitor.lastSeenAt, nowMs)}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </Card>

                {/* Card 2: Active Logged-In Users */}
                <Card className="p-6 border-primary/25 bg-surface flex flex-col gap-4">
                    <div className="flex items-start justify-between gap-4">
                        <div className="flex items-center gap-3">
                            <div className="w-12 h-12 rounded-xl bg-primary/15 border border-primary/30 text-primary flex items-center justify-center shrink-0">
                                <UserCheck className="w-6 h-6" />
                            </div>
                            <div>
                                <p className="text-xs font-semibold uppercase tracking-wider text-text-muted">
                                    Active Logged-In Users
                                </p>
                                <div className="flex items-baseline gap-2 mt-0.5">
                                    <span className="text-3xl font-extrabold text-white tabular-nums">
                                        {loading ? '—' : loggedInUsersCount}
                                    </span>
                                    <span className="text-xs text-text-muted">authenticated</span>
                                </div>
                            </div>
                        </div>
                        <div className="flex flex-wrap justify-end gap-1.5">
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-blue-500/15 text-blue-300 border border-blue-500/30">
                                {roleBreakdown.admin} Admin{roleBreakdown.admin === 1 ? '' : 's'}
                            </span>
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-green-500/15 text-green-400 border border-green-500/30">
                                {roleBreakdown.player} Player{roleBreakdown.player === 1 ? '' : 's'}
                            </span>
                            {roleBreakdown.referee > 0 && (
                                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                                    {roleBreakdown.referee} Ref
                                </span>
                            )}
                        </div>
                    </div>

                    <div className="border-t border-white/5 pt-3">
                        <div className="text-xs font-semibold text-text-muted uppercase tracking-wider mb-2.5">
                            Currently Signed In ({loggedInUsersCount})
                        </div>
                        {loading ? (
                            <p className="text-xs text-text-muted py-3">Loading logged-in users...</p>
                        ) : loggedInUsers.length === 0 ? (
                            <p className="text-xs text-text-muted py-3">No active logged-in users detected.</p>
                        ) : (
                            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                                {loggedInUsers.map((u) => (
                                    <div
                                        key={u.userId}
                                        className="flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-background/60 border border-white/5 text-xs"
                                    >
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-center gap-2">
                                                <span className="w-2 h-2 rounded-full bg-green-400 shrink-0" />
                                                <span className="font-semibold text-white truncate">{u.name}</span>
                                                <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase border shrink-0 ${
                                                    ROLE_STYLES[u.role] || ROLE_STYLES.player
                                                }`}>
                                                    {u.role}
                                                </span>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-text-muted mt-0.5 pl-4">
                                                {u.email && (
                                                    <span className="inline-flex items-center gap-1 truncate max-w-[200px]">
                                                        <Mail className="w-3 h-3 text-primary shrink-0" />
                                                        <span className="truncate">{u.email}</span>
                                                    </span>
                                                )}
                                                <span className="font-mono truncate max-w-[160px]">
                                                    {u.currentPath || '/'}
                                                </span>
                                            </div>
                                        </div>
                                        <span className="text-[11px] text-text-muted shrink-0">
                                            {formatTimeAgo(u.lastSeenAt, nowMs)}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </Card>
            </div>
        </section>
    );
}
