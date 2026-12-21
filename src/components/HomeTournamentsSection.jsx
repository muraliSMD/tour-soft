'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import Link from 'next/link';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import MatchTimer from '@/components/match/MatchTimer';
import {
    Trophy,
    Calendar,
    Users,
    Building2,
    ArrowRight,
    UserPlus,
    Radio,
    Award,
    RefreshCw,
    MapPin
} from 'lucide-react';

export default function HomeTournamentsSection() {
    const [tournaments, setTournaments] = useState([]);
    const [liveData, setLiveData] = useState({ liveTournaments: [], recentResults: [], updatedAt: null });
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const abortRef = useRef(null);

    const loadAll = useCallback(async (isPoll = false) => {
        if (isPoll && typeof navigator !== 'undefined' && navigator.onLine === false) return;

        if (abortRef.current) {
            abortRef.current.abort();
        }
        const controller = new AbortController();
        abortRef.current = controller;

        if (!isPoll) setRefreshing(true);
        try {
            const opts = { cache: 'no-store', signal: controller.signal };
            const [tourRes, liveRes] = await Promise.all([
                fetch('/api/public/tournaments?status=upcoming&limit=6', opts),
                fetch('/api/public/live', opts)
            ]);
            if (tourRes.ok) {
                const data = await tourRes.json();
                if (Array.isArray(data)) {
                    setTournaments(data.filter((t) => t.status !== 'Completed'));
                }
            }
            if (liveRes.ok) {
                const liveJson = await liveRes.json();
                setLiveData({
                    liveTournaments: Array.isArray(liveJson.liveTournaments) ? liveJson.liveTournaments : [],
                    recentResults: Array.isArray(liveJson.recentResults) ? liveJson.recentResults : [],
                    updatedAt: liveJson.updatedAt || null
                });
            }
        } catch (err) {
            if (err?.name === 'AbortError' || controller.signal.aborted) return;
            if (!isPoll) {
                console.warn('Failed to load public tournaments/live data:', err?.message || err);
            }
        } finally {
            if (abortRef.current === controller) {
                abortRef.current = null;
            }
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        loadAll(false);

        // Real-time Server-Sent Events (SSE): re-renders immediately on every live score/match/tournament change
        let eventSource = null;
        if (typeof window !== 'undefined' && typeof EventSource !== 'undefined') {
            eventSource = new EventSource('/api/public/live/stream');
            eventSource.onmessage = (event) => {
                try {
                    const data = JSON.parse(event.data);
                    if (data.type && data.type !== 'connected') {
                        loadAll(true);
                    }
                } catch {
                    loadAll(true);
                }
            };
        }

        const handleVisibility = () => {
            if (document.visibilityState === 'visible') {
                loadAll(true);
            }
        };
        document.addEventListener('visibilitychange', handleVisibility);

        // Lightweight fallback poll (15s) for multi-instance deployments
        const interval = setInterval(() => {
            if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
            loadAll(true);
        }, 15000);
        return () => {
            if (abortRef.current) abortRef.current.abort();
            if (eventSource) eventSource.close();
            document.removeEventListener('visibilitychange', handleVisibility);
            clearInterval(interval);
        };
    }, [loadAll]);

    const hasLiveTournaments = liveData.liveTournaments.length > 0;

    return (
        <section className="py-16 md:py-20 px-4 sm:px-6 lg:px-8 border-b border-white/10 bg-surface/20">
            <div className="max-w-7xl mx-auto space-y-16">
                {/* =========================================================
                    LIVE TOURNAMENTS & REAL-TIME MATCH SCOREBOARD
                   ========================================================= */}
                {hasLiveTournaments && (
                    <div>
                        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
                            <div>
                                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-red-500/15 border border-red-500/35 text-red-400 text-xs font-bold uppercase tracking-wider mb-3">
                                    <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                                    Live Now • Auto-Updating Scores
                                </div>
                                <h2 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
                                    Live Tournaments &amp; Match Scores
                                </h2>
                                <p className="text-text-muted text-sm sm:text-base mt-2 max-w-2xl">
                                    Follow real-time match points, live courts, and match winners as they happen.
                                </p>
                            </div>
                            <Button
                                variant="secondary"
                                size="sm"
                                onClick={() => loadAll(false)}
                                disabled={refreshing}
                                className="self-start sm:self-auto"
                            >
                                <RefreshCw className={`w-4 h-4 mr-1.5 ${refreshing ? 'animate-spin' : ''}`} />
                                Refresh Scores
                            </Button>
                        </div>

                        <div className="space-y-8">
                            {liveData.liveTournaments.map((t) => {
                                const highlightMatches = [
                                    ...(t.liveMatches || []),
                                    ...(t.completedMatches || [])
                                ].slice(0, 6);

                                return (
                                    <Card
                                        key={t._id}
                                        className="p-5 sm:p-6 border-green-500/25 bg-surface/90 space-y-5"
                                    >
                                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
                                            <div>
                                                <div className="flex flex-wrap items-center gap-2 mb-1.5">
                                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase bg-green-500/15 text-green-400 border border-green-500/30">
                                                        <Radio className="w-3 h-3 animate-pulse" />
                                                        Live Tournament
                                                    </span>
                                                    <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-secondary/15 text-secondary border border-secondary/30">
                                                        {t.game}{t.event ? ` • ${t.event}` : ''}
                                                    </span>
                                                    <span className="text-xs text-text-muted">
                                                        {t.counts?.live || 0} Live • {t.counts?.completed || 0}/{t.counts?.total || 0} Completed
                                                    </span>
                                                </div>
                                                <h3 className="text-xl sm:text-2xl font-bold text-white">
                                                    {t.title}
                                                </h3>
                                                {t.academy?.name && (
                                                    <div className="flex flex-wrap items-center gap-3 mt-1">
                                                        <p className="text-xs text-primary/90 flex items-center gap-1.5">
                                                            <Building2 className="w-3.5 h-3.5" />
                                                            {t.academy.name}
                                                        </p>
                                                        {t.academy?.mapLink && (
                                                            <a
                                                                href={t.academy.mapLink}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                                                            >
                                                                <MapPin className="w-3.5 h-3.5" />
                                                                Get Directions ↗
                                                            </a>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                            <Link href={`/tournaments/${t.slug || t._id}`} className="shrink-0">
                                                <Button size="sm">
                                                    Full Scoreboard &amp; Bracket
                                                    <ArrowRight className="w-4 h-4 ml-1.5" />
                                                </Button>
                                            </Link>
                                        </div>

                                        {highlightMatches.length === 0 ? (
                                            <div className="text-sm text-text-muted py-4 text-center bg-background/40 rounded-xl border border-white/5">
                                                Matches are scheduled and about to begin. Click Full Scoreboard to view upcoming fixtures.
                                            </div>
                                        ) : (
                                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                                {highlightMatches.map((m) => {
                                                    const isLive = m.status === 'in-progress';
                                                    const isDone = m.status === 'completed';
                                                    const winnerName =
                                                        m.winner === 'team1'
                                                            ? m.team1?.name
                                                            : m.winner === 'team2'
                                                            ? m.team2?.name
                                                            : null;

                                                    return (
                                                        <div
                                                            key={m._id}
                                                            className={`rounded-xl p-4 bg-background/70 border transition-all ${
                                                                isLive
                                                                    ? 'border-red-500/40 shadow-lg shadow-red-500/10'
                                                                    : 'border-white/10'
                                                            }`}
                                                        >
                                                            <div className="flex items-center justify-between gap-2 mb-3">
                                                                <span className="text-[11px] font-bold uppercase tracking-wider text-primary truncate">
                                                                    Match #{m.matchNumber} • {m.group || `Round ${m.round || 1}`}
                                                                </span>
                                                                <span
                                                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                                                                        isLive
                                                                            ? 'bg-red-500/15 text-red-400 border-red-500/30 animate-pulse'
                                                                            : 'bg-green-500/15 text-green-400 border-green-500/30'
                                                                    }`}
                                                                >
                                                                    {isLive ? 'LIVE' : 'FINAL'}
                                                                </span>
                                                            </div>

                                                            <div className="space-y-2">
                                                                <div
                                                                    className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg ${
                                                                        m.winner === 'team1'
                                                                            ? 'bg-green-500/10 border border-green-500/25'
                                                                            : 'bg-white/[0.03]'
                                                                    }`}
                                                                >
                                                                    <span
                                                                        className={`text-sm font-semibold truncate ${
                                                                            m.winner === 'team1' ? 'text-green-400' : 'text-white'
                                                                        }`}
                                                                    >
                                                                        {m.team1?.name || 'TBD'}
                                                                    </span>
                                                                    <span className="text-xl font-mono font-extrabold text-primary tabular-nums">
                                                                        {m.team1?.score ?? 0}
                                                                    </span>
                                                                </div>

                                                                <div
                                                                    className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg ${
                                                                        m.winner === 'team2'
                                                                            ? 'bg-green-500/10 border border-green-500/25'
                                                                            : 'bg-white/[0.03]'
                                                                    }`}
                                                                >
                                                                    <span
                                                                        className={`text-sm font-semibold truncate ${
                                                                            m.winner === 'team2' ? 'text-green-400' : 'text-white'
                                                                        }`}
                                                                    >
                                                                        {m.team2?.name || 'TBD'}
                                                                    </span>
                                                                    <span className="text-xl font-mono font-extrabold text-primary tabular-nums">
                                                                        {m.team2?.score ?? 0}
                                                                    </span>
                                                                </div>
                                                            </div>

                                                            <div className="mt-3 pt-2.5 border-t border-white/5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                                                <div className="flex items-center gap-2">
                                                                    <span className="text-text-muted">
                                                                        Target: {m.targetScore || 21} pts
                                                                    </span>
                                                                    <MatchTimer match={m} compact />
                                                                </div>
                                                                {isDone && winnerName ? (
                                                                    <span className="inline-flex items-center gap-1 text-green-400 font-semibold truncate max-w-[65%]">
                                                                        <Award className="w-3.5 h-3.5 shrink-0" />
                                                                        Winner: {winnerName}
                                                                    </span>
                                                                ) : (
                                                                    <span className={m.timerRunning ? 'text-red-400 font-medium' : 'text-yellow-400 font-medium'}>
                                                                        {m.timerRunning ? 'In Progress' : 'Paused'}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </Card>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* =========================================================
                    ALL / UPCOMING ACADEMY TOURNAMENTS
                   ========================================================= */}
                <div>
                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
                        <div>
                            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/15 border border-primary/35 text-primary text-xs font-semibold uppercase tracking-wider mb-3">
                                <Trophy className="w-3.5 h-3.5" />
                                Academy Tournaments
                            </div>
                            <h2 className="text-2xl sm:text-4xl font-extrabold text-white tracking-tight">
                                Upcoming &amp; Active Tournaments
                            </h2>
                            <p className="text-text-muted text-sm sm:text-base mt-2 max-w-2xl">
                                Tournaments posted by academies appear here automatically. Register as a player or follow live scores and winners.
                            </p>
                        </div>
                        <Link href="/tournamentdetails" className="shrink-0">
                            <Button variant="secondary" size="sm">
                                View All Tournaments
                                <ArrowRight className="w-4 h-4 ml-1.5" />
                            </Button>
                        </Link>
                    </div>

                    {loading ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {Array.from({ length: 3 }).map((_, idx) => (
                                <div
                                    key={idx}
                                    className="rounded-2xl bg-surface border border-white/10 p-6 animate-pulse space-y-4"
                                >
                                    <div className="h-5 w-28 bg-white/10 rounded-full" />
                                    <div className="h-6 w-3/4 bg-white/10 rounded" />
                                    <div className="h-4 w-1/2 bg-white/5 rounded" />
                                    <div className="h-10 w-full bg-white/10 rounded-xl" />
                                </div>
                            ))}
                        </div>
                    ) : tournaments.length === 0 ? (
                        <Card className="p-8 sm:p-10 text-center border-white/10">
                            <Trophy className="w-10 h-10 text-primary mx-auto mb-3" />
                            <h3 className="text-lg font-bold text-white mb-2">
                                No Tournaments Posted Yet
                            </h3>
                            <p className="text-sm text-text-muted max-w-md mx-auto mb-5">
                                New academy tournaments will appear here as soon as they are published. Create your player account now to be ready for registration.
                            </p>
                            <Link href="/signup">
                                <Button size="sm">Create Player Account</Button>
                            </Link>
                        </Card>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {tournaments.map((tournament) => {
                                const isOpen = tournament.status === 'Draft';
                                const isLive = tournament.status === 'Active';
                                const isFull =
                                    tournament.maxParticipants > 0 &&
                                    (tournament.registeredCount || 0) >= tournament.maxParticipants;

                                return (
                                    <Card
                                        key={tournament._id}
                                        className="p-6 flex flex-col justify-between hover:border-primary/50 transition-colors"
                                    >
                                        <div>
                                            <div className="flex items-center justify-between gap-2 mb-4">
                                                <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full bg-secondary/15 text-secondary border border-secondary/30">
                                                    {tournament.game}
                                                    {tournament.event ? ` • ${tournament.event}` : ''}
                                                    {tournament.ageCategory && tournament.ageCategory !== 'Open Age' ? ` • ${tournament.ageCategory}` : ''}
                                                </span>
                                                <span
                                                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wide ${
                                                        isLive
                                                            ? 'bg-green-500/15 text-green-400 border border-green-500/30'
                                                            : tournament.status === 'Completed'
                                                            ? 'bg-blue-500/15 text-blue-400 border border-blue-500/30'
                                                            : 'bg-primary/15 text-primary border border-primary/35'
                                                    }`}
                                                >
                                                    {isOpen ? 'Open' : isLive ? 'Live' : tournament.status}
                                                </span>
                                            </div>

                                            <h3 className="text-lg sm:text-xl font-bold text-white mb-3 line-clamp-2">
                                                {tournament.title}
                                            </h3>

                                            <div className="space-y-2 text-sm text-text-muted mb-6">
                                                <div className="flex items-center gap-2 text-primary/90">
                                                    <Building2 className="w-4 h-4 shrink-0" />
                                                    <span className="font-medium truncate">
                                                        {tournament.academy?.name || 'Partner Academy'}
                                                    </span>
                                                </div>
                                                {(tournament.academy?.location?.city || tournament.academy?.mapLink) && (
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <MapPin className="w-4 h-4 shrink-0 text-primary" />
                                                        {tournament.academy?.location?.city && (
                                                            <span className="truncate">{tournament.academy.location.city}</span>
                                                        )}
                                                        {tournament.academy?.mapLink && (
                                                            <a
                                                                href={tournament.academy.mapLink}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className="text-xs font-semibold text-primary hover:underline"
                                                            >
                                                                View on Map ↗
                                                            </a>
                                                        )}
                                                    </div>
                                                )}
                                                <div className="flex items-center gap-2">
                                                    <Calendar className="w-4 h-4 shrink-0 text-secondary" />
                                                    <span>
                                                        {tournament.startDate
                                                            ? new Date(tournament.startDate).toLocaleDateString('en-IN', {
                                                                  day: 'numeric',
                                                                  month: 'short',
                                                                  year: 'numeric'
                                                              })
                                                            : 'Date TBA'}
                                                    </span>
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    <Users className="w-4 h-4 shrink-0 text-gray-400" />
                                                    <span>
                                                        {tournament.registeredCount || 0} / {tournament.maxParticipants || 16} Registered
                                                        {tournament.format ? ` • ${tournament.format}` : ''}
                                                    </span>
                                                </div>
                                                {(isLive || tournament.status === 'Completed') && tournament.totalMatches > 0 && (
                                                    <div className="flex items-center gap-2 text-xs text-green-400 font-medium pt-1">
                                                        <Radio className={`w-3.5 h-3.5 ${tournament.liveMatchCount > 0 ? 'animate-pulse text-red-400' : ''}`} />
                                                        <span>
                                                            {tournament.liveMatchCount > 0
                                                                ? `${tournament.liveMatchCount} Live Now • `
                                                                : ''}
                                                            {tournament.completedMatchCount || 0}/{tournament.totalMatches} Matches Completed
                                                        </span>
                                                    </div>
                                                )}
                                            </div>
                                        </div>

                                        <div className="flex flex-col sm:flex-row gap-2.5 pt-3 border-t border-white/10">
                                            {isOpen && !isFull ? (
                                                <>
                                                    <Link href={`/tournaments/${tournament.slug || tournament._id}/register`} className="flex-1">
                                                        <Button size="sm" className="w-full">
                                                            <UserPlus className="w-4 h-4 mr-1.5" />
                                                            Register as Player
                                                        </Button>
                                                    </Link>
                                                    <Link href={`/tournaments/${tournament.slug || tournament._id}`}>
                                                        <Button variant="secondary" size="sm" className="w-full sm:w-auto">
                                                            Details
                                                        </Button>
                                                    </Link>
                                                </>
                                            ) : (
                                                <Link href={`/tournaments/${tournament.slug || tournament._id}`} className="w-full">
                                                    <Button variant={isLive ? 'primary' : 'secondary'} size="sm" className="w-full">
                                                        {isFull && isOpen
                                                            ? 'Slots Full • View Details'
                                                            : isLive
                                                            ? 'Watch Live Scores & Results'
                                                            : 'View Final Results & Winner'}
                                                    </Button>
                                                </Link>
                                            )}
                                        </div>
                                    </Card>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>
        </section>
    );
}
