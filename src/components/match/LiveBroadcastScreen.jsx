"use client";

import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useSearchParams } from 'next/navigation';
import {
    Tv,
    Radio,
    Maximize2,
    Minimize2,
    LayoutGrid,
    MonitorPlay,
    Volume2,
    VolumeX,
    RefreshCw,
    Clock,
    Trophy,
    Building2,
    ArrowLeft,
    Sparkles,
    ChevronLeft,
    ChevronRight,
    Play,
    Pause
} from 'lucide-react';
import api from '@/lib/axios';
import useAuthStore from '@/store/useAuthStore';
import { getMatchElapsedSeconds, formatMatchDuration, shouldAutoPauseMatchTimer } from '@/lib/matchTimer';

function playPointChime() {
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(660, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12);
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.26);
    } catch {
        // Ignore audio errors if browser blocks autoplay
    }
}

export default function LiveBroadcastScreen({
    mode = 'academy',
    backHref = '/dashboard',
    backLabel = 'Dashboard',
    dashboardEmbedded = false
}) {
    const searchParams = useSearchParams();
    const initialTournamentParam = searchParams.get('tournament') || 'all';
    const { activeTenantId } = useAuthStore();

    const [liveMatches, setLiveMatches] = useState([]);
    const [recentResults, setRecentResults] = useState([]);
    const [academyName, setAcademyName] = useState('');
    const [updatedAt, setUpdatedAt] = useState(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [isStreamConnected, setIsStreamConnected] = useState(false);

    // Broadcast UI controls
    const [selectedTournament, setSelectedTournament] = useState(initialTournamentParam);
    const [layoutMode, setLayoutMode] = useState('grid'); // 'grid' | 'spotlight'
    const [spotlightIndex, setSpotlightIndex] = useState(0);
    const [autoCycle, setAutoCycle] = useState(true);
    const [soundEnabled, setSoundEnabled] = useState(false);
    const [isTvFullscreen, setIsTvFullscreen] = useState(false);
    const [nowMs, setNowMs] = useState(() => Date.now());

    const prevScoresRef = useRef(new Map());
    const soundEnabledRef = useRef(false);
    useEffect(() => {
        soundEnabledRef.current = soundEnabled;
    }, [soundEnabled]);

    // Tick every second for real-time match clocks & current broadcast clock
    useEffect(() => {
        const timer = setInterval(() => setNowMs(Date.now()), 1000);
        return () => clearInterval(timer);
    }, []);

    // Sync theater state if user exits browser fullscreen via Escape
    useEffect(() => {
        const handleFsChange = () => {
            if (!document.fullscreenElement && dashboardEmbedded) {
                setIsTvFullscreen(false);
            } else if (!dashboardEmbedded) {
                setIsTvFullscreen(Boolean(document.fullscreenElement));
            }
        };
        document.addEventListener('fullscreenchange', handleFsChange);
        return () => document.removeEventListener('fullscreenchange', handleFsChange);
    }, [dashboardEmbedded]);

    const toggleFullscreen = async () => {
        const next = !isTvFullscreen;
        setIsTvFullscreen(next);
        try {
            if (next && !document.fullscreenElement) {
                await document.documentElement.requestFullscreen();
            } else if (!next && document.fullscreenElement) {
                await document.exitFullscreen();
            }
        } catch {
            // Even if browser blocks fullscreen API, theater overlay (`fixed inset-0 z-50`) still works!
        }
    };

    const broadcastAbortRef = useRef(null);

    const fetchLiveBroadcast = useCallback(async (isSilent = false) => {
        if (isSilent && typeof navigator !== 'undefined' && navigator.onLine === false) return;

        if (broadcastAbortRef.current) {
            broadcastAbortRef.current.abort();
        }
        const controller = new AbortController();
        broadcastAbortRef.current = controller;

        if (!isSilent) setRefreshing(true);
        try {
            let data;
            if (mode === 'academy') {
                const res = await api.get('/matches/live', { signal: controller.signal });
                data = res.data;
            } else {
                const res = await fetch('/api/public/live', { cache: 'no-store', signal: controller.signal });
                if (!res.ok) return;
                data = await res.json();
            }

            const incoming = Array.isArray(data?.liveBroadcastMatches) ? data.liveBroadcastMatches : [];

            if (prevScoresRef.current.size > 0 && soundEnabledRef.current) {
                let scored = false;
                for (const m of incoming) {
                    const prev = prevScoresRef.current.get(m._id);
                    const totalNow = (m.team1?.score || 0) + (m.team2?.score || 0);
                    if (prev !== undefined && totalNow > prev) {
                        scored = true;
                        break;
                    }
                }
                if (scored) playPointChime();
            }

            const nextMap = new Map();
            for (const m of incoming) {
                nextMap.set(m._id, (m.team1?.score || 0) + (m.team2?.score || 0));
            }
            prevScoresRef.current = nextMap;

            setLiveMatches(incoming);
            if (data?.academyName) setAcademyName(data.academyName);
            setRecentResults(Array.isArray(data?.recentResults) ? data.recentResults : []);
            setUpdatedAt(data?.updatedAt || new Date().toISOString());
        } catch (err) {
            if (err?.name === 'AbortError' || err?.name === 'CanceledError' || controller.signal.aborted) return;
            if (!isSilent) {
                console.warn('Failed to fetch live broadcast feed:', err?.message || err);
            }
        } finally {
            if (broadcastAbortRef.current === controller) {
                broadcastAbortRef.current = null;
            }
            setLoading(false);
            setRefreshing(false);
        }
    }, [mode]);

    // Initial load + SSE real-time stream + fallback poll
    useEffect(() => {
        fetchLiveBroadcast(false);

        let eventSource = null;
        if (typeof window !== 'undefined' && typeof EventSource !== 'undefined') {
            eventSource = new EventSource('/api/public/live/stream');
            eventSource.onopen = () => setIsStreamConnected(true);
            eventSource.onmessage = (event) => {
                try {
                    const payload = JSON.parse(event.data);
                    if (payload.type && payload.type !== 'connected') {
                        fetchLiveBroadcast(true);
                    }
                } catch {
                    fetchLiveBroadcast(true);
                }
            };
            eventSource.onerror = () => setIsStreamConnected(false);
        }

        const handleVisibility = () => {
            if (document.visibilityState === 'visible') {
                fetchLiveBroadcast(true);
            }
        };
        document.addEventListener('visibilitychange', handleVisibility);

        const poll = setInterval(() => {
            if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
            fetchLiveBroadcast(true);
        }, 15000);

        return () => {
            if (broadcastAbortRef.current) broadcastAbortRef.current.abort();
            if (eventSource) eventSource.close();
            document.removeEventListener('visibilitychange', handleVisibility);
            clearInterval(poll);
        };
    }, [fetchLiveBroadcast, activeTenantId]);

    // Unique active tournaments present in live matches
    const tournamentOptions = useMemo(() => {
        const map = new Map();
        for (const m of liveMatches) {
            if (!m.tournament) continue;
            const key = m.tournament.slug || m.tournament._id;
            if (!map.has(key)) {
                map.set(key, {
                    key,
                    id: m.tournament._id,
                    slug: m.tournament.slug,
                    title: m.tournament.title
                });
            }
        }
        return Array.from(map.values());
    }, [liveMatches]);

    const visibleMatches = useMemo(() => {
        if (selectedTournament === 'all') return liveMatches;
        return liveMatches.filter((m) => {
            const tId = String(m.tournament?._id || '');
            const tSlug = String(m.tournament?.slug || '');
            return tId === selectedTournament || tSlug === selectedTournament;
        });
    }, [liveMatches, selectedTournament]);

    // Auto-cycle courts in Spotlight mode
    useEffect(() => {
        if (layoutMode !== 'spotlight' || !autoCycle || visibleMatches.length <= 1) return;
        const timer = setInterval(() => {
            setSpotlightIndex((prev) => (prev + 1) % visibleMatches.length);
        }, 10000);
        return () => clearInterval(timer);
    }, [layoutMode, autoCycle, visibleMatches.length]);

    const safeSpotlightIndex = visibleMatches.length > 0 ? spotlightIndex % visibleMatches.length : 0;
    const spotlightMatch = visibleMatches[safeSpotlightIndex] || null;

    // Ticker items
    const tickerItems = useMemo(() => {
        const items = [];
        for (const m of liveMatches) {
            const tName = m.tournament?.title || 'Live Match';
            items.push(
                `LIVE • ${tName} • Match #${m.matchNumber}: ${m.team1?.name} ${m.team1?.score ?? 0} - ${m.team2?.score ?? 0} ${m.team2?.name} (Target ${m.targetScore || 21})`
            );
        }
        for (const r of recentResults) {
            if (r.champion) {
                items.push(`CHAMPION • ${r.title}: ${r.champion}`);
            }
        }
        return items;
    }, [liveMatches, recentResults]);

    const [tickerIdx, setTickerIdx] = useState(0);
    useEffect(() => {
        if (tickerItems.length <= 1) return;
        const timer = setInterval(() => {
            setTickerIdx((prev) => (prev + 1) % tickerItems.length);
        }, 5000);
        return () => clearInterval(timer);
    }, [tickerItems.length]);

    const splitConfig = useMemo(() => {
        const n = visibleMatches.length;
        if (n <= 1) {
            return {
                gridClass: 'grid-cols-1 grid-rows-1 h-full max-w-6xl mx-auto w-full',
                density: 'single',
                label: 'Full Screen'
            };
        }
        if (n === 2) {
            return {
                gridClass: 'grid-cols-1 md:grid-cols-2 md:grid-rows-1 h-full w-full gap-3 sm:gap-4',
                density: 'split2',
                label: '2-Way Split'
            };
        }
        if (n === 3) {
            return {
                gridClass: 'grid-cols-1 md:grid-cols-3 md:grid-rows-1 h-full w-full gap-3 sm:gap-4',
                density: 'split4',
                label: '3-Way Split'
            };
        }
        if (n === 4) {
            return {
                gridClass: 'grid-cols-1 md:grid-cols-2 md:grid-rows-2 h-full w-full gap-3 sm:gap-4',
                density: 'split4',
                label: '4-Way Split'
            };
        }
        if (n <= 6) {
            return {
                gridClass: 'grid-cols-1 md:grid-cols-3 md:grid-rows-2 h-full w-full gap-3',
                density: 'compact',
                label: `${n}-Way Split`
            };
        }
        return {
            gridClass: 'grid-cols-1 md:grid-cols-3 xl:grid-cols-4 auto-rows-fr h-full w-full gap-3',
            density: 'compact',
            label: `${n}-Court Wall`
        };
    }, [visibleMatches.length]);

    const containerClasses = isTvFullscreen || !dashboardEmbedded
        ? 'fixed inset-0 z-50 h-screen bg-[#07090d] text-white flex flex-col justify-between overflow-y-auto md:overflow-hidden'
        : 'min-h-[calc(100vh-8rem)] md:h-[calc(100vh-7.5rem)] rounded-2xl border border-white/10 bg-[#07090d] text-white flex flex-col justify-between relative md:overflow-hidden shadow-2xl';

    const emptyBrowseHref = mode === 'academy' ? backHref : '/tournamentdetails';

    return (
        <div className={containerClasses}>
            {/* Subtle Broadcast Ambient Glow */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
                <div className="absolute -top-40 left-1/4 w-[500px] h-[500px] bg-primary/10 rounded-full blur-[150px]" />
                <div className="absolute -bottom-40 right-1/4 w-[500px] h-[500px] bg-red-600/10 rounded-full blur-[150px]" />
            </div>

            {/* Broadcast Studio Top Bar */}
            <header className="relative z-20 border-b border-white/10 bg-[#0b0e14]/90 backdrop-blur-xl px-4 sm:px-6 py-3">
                <div className="max-w-[1800px] mx-auto flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                        {!isTvFullscreen && (
                            <Link
                                href={backHref}
                                className="inline-flex items-center gap-1.5 text-xs font-medium text-text-muted hover:text-white px-2.5 py-1.5 rounded-lg bg-white/5 border border-white/10 transition-colors"
                            >
                                <ArrowLeft className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">{backLabel}</span>
                            </Link>
                        )}

                        <div className="flex items-center gap-2.5">
                            <Image
                                src="/images/logo/play-nexa-favicon.png"
                                alt="PlayNexa"
                                width={34}
                                height={34}
                                className="w-8 h-8 rounded-lg object-contain"
                                priority
                            />
                            <div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-extrabold tracking-tight text-sm sm:text-base text-white">
                                        {academyName ? `${academyName} • LIVE TV` : 'ACADEMY LIVE TV'}
                                    </span>
                                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-black uppercase tracking-widest shadow-lg shadow-red-600/30">
                                        <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                                        ON AIR
                                    </span>
                                </div>
                                <p className="text-[11px] text-text-muted hidden sm:block">
                                    {visibleMatches.length} Live {visibleMatches.length === 1 ? 'Match' : 'Matches'} On Court •{' '}
                                    {layoutMode === 'grid' && visibleMatches.length > 1 ? `${splitConfig.label} • ` : ''}
                                    {isStreamConnected ? 'Real-Time Stream Connected' : 'Auto-Syncing'}
                                </p>
                            </div>
                        </div>
                    </div>

                    {/* Studio Controls */}
                    <div className="flex flex-wrap items-center gap-2">
                        {tournamentOptions.length > 1 && (
                            <select
                                value={selectedTournament}
                                onChange={(e) => {
                                    setSelectedTournament(e.target.value);
                                    setSpotlightIndex(0);
                                }}
                                className="bg-surface border border-white/15 rounded-lg px-3 py-1.5 text-xs font-medium text-white focus:outline-none focus:border-primary"
                            >
                                <option value="all">All Live Tournaments ({liveMatches.length})</option>
                                {tournamentOptions.map((opt) => (
                                    <option key={opt.key} value={opt.key}>
                                        {opt.title}
                                    </option>
                                ))}
                            </select>
                        )}

                        {visibleMatches.length > 1 && (
                            <div className="inline-flex rounded-lg bg-surface border border-white/10 p-0.5">
                                <button
                                    type="button"
                                    onClick={() => setLayoutMode('grid')}
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                                        layoutMode === 'grid'
                                            ? 'bg-primary text-[#171717]'
                                            : 'text-text-muted hover:text-white'
                                    }`}
                                >
                                    <LayoutGrid className="w-3.5 h-3.5" />
                                    <span className="hidden sm:inline">Split View</span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setLayoutMode('spotlight')}
                                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                                        layoutMode === 'spotlight'
                                            ? 'bg-primary text-[#171717]'
                                            : 'text-text-muted hover:text-white'
                                    }`}
                                >
                                    <MonitorPlay className="w-3.5 h-3.5" />
                                    <span className="hidden sm:inline">TV Spotlight</span>
                                </button>
                            </div>
                        )}

                        {layoutMode === 'spotlight' && visibleMatches.length > 1 && (
                            <button
                                type="button"
                                onClick={() => setAutoCycle((prev) => !prev)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                                    autoCycle
                                        ? 'bg-green-500/15 text-green-400 border-green-500/30'
                                        : 'bg-surface text-text-muted border-white/10 hover:text-white'
                                }`}
                                title="Auto-cycle featured court every 10 seconds"
                            >
                                {autoCycle ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                                <span className="hidden md:inline">Auto-Cycle</span>
                            </button>
                        )}

                        <button
                            type="button"
                            onClick={() => setSoundEnabled((prev) => !prev)}
                            className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                                soundEnabled
                                    ? 'bg-primary/15 text-primary border-primary/35'
                                    : 'bg-surface text-text-muted border-white/10 hover:text-white'
                            }`}
                            title={soundEnabled ? 'Mute point chime' : 'Enable point chime'}
                        >
                            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                        </button>

                        <button
                            type="button"
                            onClick={() => fetchLiveBroadcast(false)}
                            disabled={refreshing}
                            className="p-2 rounded-lg bg-surface text-text-muted border border-white/10 hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                            title="Refresh live scores"
                        >
                            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
                        </button>

                        <button
                            type="button"
                            onClick={toggleFullscreen}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold border border-red-500/50 transition-colors cursor-pointer"
                            title={isTvFullscreen ? 'Exit Fullscreen TV' : 'Open Fullscreen TV Mode'}
                        >
                            {isTvFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
                            <span>{isTvFullscreen ? 'Exit TV' : 'Fullscreen TV'}</span>
                        </button>

                        <div className="hidden lg:flex items-center gap-1.5 pl-2 border-l border-white/10 font-mono text-xs text-text-muted tabular-nums">
                            <Clock className="w-3.5 h-3.5 text-primary" />
                            {new Date(nowMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                        </div>
                    </div>
                </div>
            </header>

            {/* Main Live Broadcast Stage */}
            <main className="relative z-10 flex-1 min-h-0 flex flex-col justify-center px-3 sm:px-5 lg:px-6 py-3 sm:py-4">
                <div className="max-w-[1800px] w-full h-full mx-auto flex flex-col justify-center min-h-0">
                    {loading ? (
                        <div className="flex flex-col items-center justify-center py-20 space-y-4">
                            <div className="w-12 h-12 rounded-full border-4 border-primary/30 border-t-primary animate-spin" />
                            <p className="text-text-muted text-sm font-medium uppercase tracking-widest">
                                Tuning into Your Academy Courts...
                            </p>
                        </div>
                    ) : visibleMatches.length === 0 ? (
                        <div className="max-w-2xl mx-auto text-center py-12 px-6 rounded-3xl bg-[#0e121a]/90 border border-white/10 shadow-2xl space-y-4">
                            <div className="w-14 h-14 rounded-2xl bg-red-500/15 border border-red-500/30 text-red-400 flex items-center justify-center mx-auto">
                                <Tv className="w-7 h-7" />
                            </div>
                            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-xs font-semibold text-text-muted uppercase tracking-wider">
                                <Radio className={`w-3.5 h-3.5 ${isStreamConnected ? 'text-green-400 animate-pulse' : 'text-yellow-400'}`} />
                                Broadcast Standby • Auto-Updates Live
                            </div>
                            <h2 className="text-xl sm:text-2xl font-extrabold text-white">
                                No Live Matches On Court Right Now
                            </h2>
                            <p className="text-sm text-text-muted leading-relaxed">
                                {mode === 'academy'
                                    ? 'This TV screen displays only live matches in your academy tournaments. Start any match timer or score a point and it will appear here immediately.'
                                    : 'No matches are currently in progress. As soon as a match starts, the live scoreboard will appear here automatically.'}
                            </p>
                            <div className="pt-2 flex flex-wrap justify-center gap-3">
                                <Link
                                    href={emptyBrowseHref}
                                    className="px-4 py-2 rounded-xl bg-primary text-[#171717] text-sm font-bold hover:opacity-90 transition-opacity"
                                >
                                    {mode === 'academy' ? 'Go to Tournaments' : 'Browse Tournaments'}
                                </Link>
                                <button
                                    type="button"
                                    onClick={() => fetchLiveBroadcast(false)}
                                    className="px-4 py-2 rounded-xl bg-white/5 border border-white/10 text-white text-sm font-semibold hover:bg-white/10 transition-colors cursor-pointer"
                                >
                                    Refresh Now
                                </button>
                            </div>
                        </div>
                    ) : layoutMode === 'spotlight' && spotlightMatch ? (
                        <div className="space-y-4 max-w-6xl w-full h-full mx-auto flex flex-col justify-center min-h-0">
                            <div className="flex-1 min-h-0">
                                <BroadcastMatchCard
                                    match={spotlightMatch}
                                    nowMs={nowMs}
                                    density="single"
                                    mode={mode}
                                />
                            </div>

                            {visibleMatches.length > 1 && (
                                <div className="flex items-center justify-between gap-3 bg-[#0e121a]/90 border border-white/10 rounded-2xl p-2.5">
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setSpotlightIndex((prev) => (prev - 1 + visibleMatches.length) % visibleMatches.length)
                                        }
                                        className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-white cursor-pointer"
                                        aria-label="Previous court"
                                    >
                                        <ChevronLeft className="w-4 h-4" />
                                    </button>
                                    <div className="flex flex-wrap items-center justify-center gap-2 overflow-x-auto">
                                        {visibleMatches.map((m, idx) => {
                                            const active = idx === safeSpotlightIndex;
                                            return (
                                                <button
                                                    key={m._id}
                                                    type="button"
                                                    onClick={() => setSpotlightIndex(idx)}
                                                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                                                        active
                                                            ? 'bg-primary text-[#171717] border-primary'
                                                            : 'bg-white/5 text-text-muted border-white/10 hover:text-white'
                                                    }`}
                                                >
                                                    {m.courtNumber ? `Court ${m.courtNumber} • ` : ''}Match #{m.matchNumber}: {m.team1?.score ?? 0}–{m.team2?.score ?? 0}
                                                </button>
                                            );
                                        })}
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setSpotlightIndex((prev) => (prev + 1) % visibleMatches.length)
                                        }
                                        className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-white cursor-pointer"
                                        aria-label="Next court"
                                    >
                                        <ChevronRight className="w-4 h-4" />
                                    </button>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className={`grid min-h-0 ${splitConfig.gridClass}`}>
                            {visibleMatches.map((match) => (
                                <BroadcastMatchCard
                                    key={match._id}
                                    match={match}
                                    nowMs={nowMs}
                                    density={splitConfig.density}
                                    mode={mode}
                                />
                            ))}
                        </div>
                    )}
                </div>
            </main>

            {/* Bottom Live Broadcast Ticker */}
            <footer className="relative z-20 border-t border-white/10 bg-[#0b0e14]/95 backdrop-blur-xl px-4 sm:px-6 py-2">
                <div className="max-w-[1800px] mx-auto flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span className="shrink-0 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-primary text-[#171717] text-[10px] font-black uppercase tracking-widest">
                            <Sparkles className="w-3 h-3" />
                            LIVE FEED
                        </span>
                        <div className="truncate text-xs sm:text-sm font-medium text-gray-200">
                            {tickerItems.length > 0
                                ? tickerItems[tickerIdx % tickerItems.length]
                                : `${academyName || 'Academy'} Live Court Broadcast — Real-Time Score Updates`}
                        </div>
                    </div>
                    <div className="shrink-0 text-[11px] font-mono text-text-muted hidden sm:block">
                        {updatedAt ? `Updated ${new Date(updatedAt).toLocaleTimeString()}` : ''}
                    </div>
                </div>
            </footer>
        </div>
    );
}

function BroadcastMatchCard({ match, nowMs, density = 'single', mode = 'academy' }) {
    const t = match.tournament || {};
    const targetScore = Number(match.targetScore) || 21;
    const s1 = Number(match.team1?.score) || 0;
    const s2 = Number(match.team2?.score) || 0;

    const p1Pct = Math.min(100, Math.round((s1 / targetScore) * 100));
    const p2Pct = Math.min(100, Math.round((s2 / targetScore) * 100));

    const isTeam1MatchPoint = s1 >= targetScore - 1 && s1 > s2;
    const isTeam2MatchPoint = s2 >= targetScore - 1 && s2 > s1;

    const autoPausedByIdle = shouldAutoPauseMatchTimer(match, nowMs);
    const isTimerRunning = Boolean(match.timerRunning && !autoPausedByIdle);
    const isTimerAutoPaused = Boolean(!isTimerRunning && (match.autoPaused || autoPausedByIdle));
    const elapsedSeconds = getMatchElapsedSeconds(match, nowMs);
    const formattedDuration = formatMatchDuration(elapsedSeconds);

    const t1Sub = Array.isArray(match.team1Members) && match.team1Members.length > 0
        ? match.team1Members.join(' & ')
        : '';
    const t2Sub = Array.isArray(match.team2Members) && match.team2Members.length > 0
        ? match.team2Members.join(' & ')
        : '';

    const tourLink = mode === 'academy'
        ? `/dashboard/tournaments/${t.slug || t._id}/matches`
        : `/tournaments/${t.slug || t._id}`;

    const isSingle = density === 'single';
    const isSplit2 = density === 'split2';
    const isCompact = density === 'compact';

    const headerPad = isCompact ? 'px-3.5 py-2' : isSingle ? 'px-6 py-3.5' : 'px-4 sm:px-5 py-2.5';
    const bodyPad = isCompact ? 'px-3.5 py-3' : isSingle ? 'px-6 sm:px-10 py-6 sm:py-8' : isSplit2 ? 'px-5 sm:px-7 py-5 sm:py-6' : 'px-4 sm:px-5 py-3 sm:py-4';
    const teamNameSize = isSingle
        ? 'text-xl sm:text-3xl'
        : isSplit2
        ? 'text-lg sm:text-2xl'
        : isCompact
        ? 'text-sm sm:text-base'
        : 'text-base sm:text-lg xl:text-xl';
    const scoreSize = isSingle
        ? 'text-7xl sm:text-9xl'
        : isSplit2
        ? 'text-6xl sm:text-8xl'
        : isCompact
        ? 'text-4xl sm:text-5xl'
        : 'text-5xl sm:text-6xl xl:text-7xl';

    return (
        <div className="h-full min-h-0 rounded-2xl sm:rounded-3xl bg-gradient-to-b from-[#131924] to-[#0c1018] border border-white/15 shadow-2xl overflow-hidden flex flex-col justify-between">
            <div>
                <div className={`${headerPad} bg-white/[0.03] border-b border-white/10 flex flex-wrap items-center justify-between gap-2`}>
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-red-600/20 border border-red-500/40 text-red-400 text-[10px] sm:text-[11px] font-extrabold uppercase tracking-wider">
                            <span className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                            LIVE • #{match.matchNumber}
                        </span>
                        {match.courtNumber && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-primary text-[#171717] text-[10px] sm:text-xs font-black uppercase tracking-wider shadow-sm">
                                COURT {match.courtNumber}
                            </span>
                        )}
                        <span className="text-[11px] sm:text-xs font-bold text-primary uppercase tracking-wide">
                            {match.group || `Round ${match.round || 1}`}
                        </span>
                        {t.event && (
                            <span className="text-[10px] sm:text-xs px-2 py-0.5 rounded-full bg-secondary/15 text-secondary border border-secondary/30 font-semibold">
                                {t.event}
                            </span>
                        )}
                        {t.ageCategory && t.ageCategory !== 'Open Age' && (
                            <span className="text-[10px] sm:text-xs px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-300 border border-purple-500/30 font-semibold">
                                {t.ageCategory}
                            </span>
                        )}
                    </div>

                    <div className="flex items-center gap-2">
                        <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-mono text-[11px] sm:text-xs font-bold tabular-nums border ${
                                isTimerRunning
                                    ? 'bg-green-500/15 text-green-400 border-green-500/35'
                                    : 'bg-yellow-500/15 text-yellow-400 border-yellow-500/35'
                            }`}
                        >
                            <Clock className="w-3 h-3" />
                            {formattedDuration}
                            {!isTimerRunning && (
                                <span className="font-sans text-[9px] uppercase ml-0.5">
                                    {isTimerAutoPaused ? 'Auto-Paused' : 'Paused'}
                                </span>
                            )}
                        </span>
                    </div>
                </div>

                <div className={`${isCompact ? 'px-3.5 pt-2' : 'px-4 sm:px-6 pt-2.5'} flex flex-wrap items-center justify-between gap-2 text-[11px] sm:text-xs text-text-muted`}>
                    <Link href={tourLink} className="inline-flex items-center gap-1.5 font-semibold text-gray-300 hover:text-primary transition-colors truncate">
                        <Trophy className="w-3.5 h-3.5 text-primary shrink-0" />
                        <span className="truncate">{t.title || 'Tournament'}</span>
                    </Link>
                    {t.academy?.name && (
                        <span className="inline-flex items-center gap-1.5 text-text-muted truncate">
                            <Building2 className="w-3.5 h-3.5 shrink-0" />
                            {t.academy.name}
                        </span>
                    )}
                </div>
            </div>

            <div className={`${bodyPad} grid grid-cols-11 items-center gap-2 sm:gap-3 my-auto`}>
                <div className="col-span-5 flex flex-col items-center text-center space-y-1.5">
                    <div className="h-5 flex items-center justify-center">
                        {isTeam1MatchPoint ? (
                            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 text-[10px] font-black uppercase tracking-widest animate-pulse">
                                Match Point
                            </span>
                        ) : match.lastPointTeam === 'team1' ? (
                            <span className="px-2 py-0.5 rounded-full bg-primary/15 text-primary text-[10px] font-bold uppercase tracking-wider">
                                +1 Last Point
                            </span>
                        ) : null}
                    </div>

                    <div className={`${teamNameSize} font-extrabold text-white leading-tight line-clamp-2`}>
                        {match.team1?.name || 'Team 1'}
                    </div>
                    {t1Sub && t1Sub.toLowerCase() !== (match.team1?.name || '').toLowerCase() && (
                        <div className="text-[11px] text-text-muted truncate max-w-full">
                            {t1Sub}
                        </div>
                    )}

                    <div
                        className={`font-mono font-black tabular-nums leading-none tracking-tight ${scoreSize} ${
                            s1 >= s2 ? 'text-primary' : 'text-white/85'
                        }`}
                    >
                        {s1}
                    </div>

                    <div className="w-full max-w-[160px] h-1.5 rounded-full bg-white/10 overflow-hidden mt-1">
                        <div
                            className="h-full bg-primary transition-all duration-300"
                            style={{ width: `${p1Pct}%` }}
                        />
                    </div>
                </div>

                <div className="col-span-1 flex flex-col items-center justify-center space-y-1.5">
                    <span className="text-[10px] sm:text-xs font-black tracking-widest text-text-muted uppercase">
                        VS
                    </span>
                    <div className="px-2 py-1 rounded-xl bg-white/5 border border-white/10 text-center">
                        <div className="text-[8px] sm:text-[9px] uppercase tracking-wider text-text-muted">Target</div>
                        <div className="text-xs sm:text-sm font-extrabold text-white">{targetScore}</div>
                    </div>
                </div>

                <div className="col-span-5 flex flex-col items-center text-center space-y-1.5">
                    <div className="h-5 flex items-center justify-center">
                        {isTeam2MatchPoint ? (
                            <span className="px-2 py-0.5 rounded-full bg-amber-500/20 border border-amber-400/50 text-amber-300 text-[10px] font-black uppercase tracking-widest animate-pulse">
                                Match Point
                            </span>
                        ) : match.lastPointTeam === 'team2' ? (
                            <span className="px-2 py-0.5 rounded-full bg-primary/15 text-primary text-[10px] font-bold uppercase tracking-wider">
                                +1 Last Point
                            </span>
                        ) : null}
                    </div>

                    <div className={`${teamNameSize} font-extrabold text-white leading-tight line-clamp-2`}>
                        {match.team2?.name || 'Team 2'}
                    </div>
                    {t2Sub && t2Sub.toLowerCase() !== (match.team2?.name || '').toLowerCase() && (
                        <div className="text-[11px] text-text-muted truncate max-w-full">
                            {t2Sub}
                        </div>
                    )}

                    <div
                        className={`font-mono font-black tabular-nums leading-none tracking-tight ${scoreSize} ${
                            s2 >= s1 ? 'text-primary' : 'text-white/85'
                        }`}
                    >
                        {s2}
                    </div>

                    <div className="w-full max-w-[160px] h-1.5 rounded-full bg-white/10 overflow-hidden mt-1">
                        <div
                            className="h-full bg-primary transition-all duration-300"
                            style={{ width: `${p2Pct}%` }}
                        />
                    </div>
                </div>
            </div>

            <div className={`${isCompact ? 'px-3.5 py-1.5' : 'px-4 sm:px-6 py-2'} bg-white/[0.02] border-t border-white/5 flex items-center justify-between text-[11px] text-text-muted`}>
                <span>
                    {match.referee?.name ? `Umpire: ${match.referee.name}` : 'Official Live Scoreboard'}
                </span>
                <Link
                    href={mode === 'academy' ? `/dashboard/matches/${match._id}/score` : tourLink}
                    className="text-primary hover:underline font-semibold"
                >
                    {mode === 'academy' ? 'Score Console →' : 'Bracket & Details →'}
                </Link>
            </div>
        </div>
    );
}
