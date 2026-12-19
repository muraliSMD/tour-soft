"use client";

import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
    Trophy,
    Radio,
    GitBranch,
    Users,
    Award,
    RefreshCw,
    Swords,
    Table as TableIcon
} from 'lucide-react';
import Card from '@/components/ui/Card';
import Loader from '@/components/ui/Loader';
import Button from '@/components/ui/Button';
import BracketViewer from '@/components/tournament/BracketViewer';
import MatchTimer from '@/components/match/MatchTimer';
import api from '@/lib/axios';
import useAuthStore from '@/store/useAuthStore';

export default function PlayerTournamentDetailsPage() {
    const params = useParams();
    const { user } = useAuthStore();
    const [tournament, setTournament] = useState(null);
    const [myTeam, setMyTeam] = useState(null);
    const [matches, setMatches] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [activeTab, setActiveTab] = useState('my-matches'); // 'my-matches' | 'all-matches' | 'pools' | 'brackets'

    const abortRef = useRef(null);

    const fetchData = useCallback(async (isPoll = false) => {
        if (!params.id) return;
        if (isPoll && typeof navigator !== 'undefined' && navigator.onLine === false) return;

        if (abortRef.current) {
            abortRef.current.abort();
        }
        const controller = new AbortController();
        abortRef.current = controller;

        if (!isPoll) setRefreshing(true);
        try {
            const [tourRes, regRes, matchRes] = await Promise.all([
                api.get(`/public/tournaments/${params.id}`, { signal: controller.signal }),
                api.get('/player/registrations', { signal: controller.signal }).catch(() => ({ data: [] })),
                api.get(`/matches/tournament/${params.id}`, { signal: controller.signal })
            ]);

            setTournament(tourRes.data);
            const resolvedTourId = tourRes.data?._id;
            const regs = Array.isArray(regRes.data) ? regRes.data : [];
            const myReg = regs.find((r) => {
                if (!r.tournament) return false;
                const rtId = r.tournament._id || r.tournament;
                const rtSlug = r.tournament.slug;
                return (
                    (resolvedTourId && String(rtId) === String(resolvedTourId)) ||
                    rtId === params.id ||
                    (rtSlug && rtSlug === params.id)
                );
            });
            setMyTeam(myReg || null);
            setMatches(Array.isArray(matchRes.data) ? matchRes.data : []);

            // If player is not registered in this tournament, default to All Matches tab on initial load
            if (!isPoll && !myReg) {
                setActiveTab('all-matches');
            }
        } catch (error) {
            if (error?.name === 'AbortError' || error?.name === 'CanceledError' || controller.signal.aborted) return;
            if (!isPoll) {
                console.warn("Failed to load tournament details:", error?.message || error);
            }
        } finally {
            if (abortRef.current === controller) {
                abortRef.current = null;
            }
            setLoading(false);
            setRefreshing(false);
        }
    }, [params.id]);

    useEffect(() => {
        if (!params.id || !user) return;
        fetchData(false);
        return () => {
            if (abortRef.current) {
                abortRef.current.abort();
            }
        };
    }, [params.id, user, fetchData]);

    useEffect(() => {
        if (!params.id || !user) return;

        let eventSource = null;
        const sseTourId = tournament?._id || params.id;
        if (typeof window !== 'undefined' && typeof EventSource !== 'undefined') {
            eventSource = new EventSource(`/api/public/live/stream?tournamentId=${encodeURIComponent(sseTourId)}`);
            eventSource.onmessage = (event) => {
                try {
                    const data = JSON.parse(event.data);
                    if (data.type && data.type !== 'connected') {
                        fetchData(true);
                    }
                } catch {
                    fetchData(true);
                }
            };
        }

        const handleVisibility = () => {
            if (document.visibilityState === 'visible') fetchData(true);
        };
        document.addEventListener('visibilitychange', handleVisibility);
        const interval = setInterval(() => {
            if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
            fetchData(true);
        }, 15000);

        return () => {
            if (eventSource) eventSource.close();
            document.removeEventListener('visibilitychange', handleVisibility);
            clearInterval(interval);
        };
    }, [params.id, tournament?._id, user, fetchData]);

    // Filter matches for my team
    const myMatches = useMemo(() => {
        if (!myTeam?.teamName) return [];
        const normalized = myTeam.teamName.toLowerCase().trim();
        return matches.filter(
            (m) =>
                (m.team1?.name || '').toLowerCase().trim() === normalized ||
                (m.team2?.name || '').toLowerCase().trim() === normalized
        );
    }, [matches, myTeam]);

    const liveMatches = useMemo(() => matches.filter((m) => m.status === 'in-progress'), [matches]);
    const upcomingMatches = useMemo(() => matches.filter((m) => m.status === 'pending'), [matches]);
    const completedMatches = useMemo(() => matches.filter((m) => m.status === 'completed'), [matches]);

    // Build Pools / Groups Standings from all League or grouped matches
    const poolStandings = useMemo(() => {
        const groups = {};
        for (const m of matches) {
            const isPoolMatch =
                m.type === 'League' ||
                (m.group && /^(Group|Pool)\s/i.test(m.group));
            if (!isPoolMatch) continue;

            const groupName = m.group || 'Group A';
            if (!groups[groupName]) groups[groupName] = {};

            const ensureTeam = (name) => {
                if (!name || name === 'BYE') return null;
                if (!groups[groupName][name]) {
                    groups[groupName][name] = { name, played: 0, won: 0, lost: 0, points: 0, diff: 0 };
                }
                return groups[groupName][name];
            };

            const t1 = ensureTeam(m.team1?.name);
            const t2 = ensureTeam(m.team2?.name);

            if (m.status === 'completed' && m.winner && t1 && t2) {
                t1.played += 1;
                t2.played += 1;
                const s1 = Number(m.team1?.score) || 0;
                const s2 = Number(m.team2?.score) || 0;
                t1.diff += s1 - s2;
                t2.diff += s2 - s1;
                if (m.winner === 'team1') {
                    t1.won += 1;
                    t1.points += 2;
                    t2.lost += 1;
                } else if (m.winner === 'team2') {
                    t2.won += 1;
                    t2.points += 2;
                    t1.lost += 1;
                }
            }
        }

        const result = {};
        Object.keys(groups)
            .sort()
            .forEach((groupName) => {
                result[groupName] = Object.values(groups[groupName]).sort(
                    (a, b) => b.points - a.points || b.won - a.won || b.diff - a.diff || a.name.localeCompare(b.name)
                );
            });
        return result;
    }, [matches]);

    const poolNames = Object.keys(poolStandings);
    const myGroup = myMatches.find((m) => m.group)?.group || null;
    const finalMatch = matches.find((m) => m.group === 'Final' && m.status === 'completed' && m.winner);
    const championName = finalMatch
        ? (finalMatch.winner === 'team1' ? finalMatch.team1?.name : finalMatch.team2?.name)
        : null;

    if (loading) return <Loader text="Loading tournament info..." />;
    if (!tournament) return <div className="text-center text-white py-10">Tournament not found</div>;

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase border ${
                            tournament.status === 'Active'
                                ? 'bg-green-500/15 text-green-400 border-green-500/30'
                                : tournament.status === 'Completed'
                                ? 'bg-blue-500/15 text-blue-400 border-blue-500/30'
                                : 'bg-primary/15 text-primary border-primary/30'
                        }`}>
                            {tournament.status === 'Draft' ? 'Open' : tournament.status === 'Active' ? 'Live Now' : tournament.status}
                        </span>
                        <span className="text-xs text-text-muted">
                            {tournament.game}{tournament.event ? ` • ${tournament.event}` : ''} • {tournament.format}
                        </span>
                    </div>
                    <h1 className="text-2xl font-bold text-white">{tournament.title}</h1>
                    <p className="text-xs text-text-muted mt-0.5">
                        {tournament.academy?.name ? `${tournament.academy.name} • ` : ''}
                        {tournament.startDate ? new Date(tournament.startDate).toLocaleDateString() : 'Date TBA'}
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <Button variant="secondary" size="sm" onClick={() => fetchData(false)} disabled={refreshing}>
                        <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${refreshing ? 'animate-spin' : ''}`} />
                        Refresh
                    </Button>
                    <Link href="/dashboard/player">
                        <Button variant="secondary" size="sm">Back</Button>
                    </Link>
                </div>
            </div>

            {/* Champion Banner */}
            {championName && (
                <Card className="p-5 bg-gradient-to-r from-yellow-500/15 via-primary/15 to-yellow-500/15 border-primary/40 text-center">
                    <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-primary mb-1">
                        <Trophy className="w-4 h-4" />
                        Tournament Champion
                    </div>
                    <div className="text-xl sm:text-2xl font-extrabold text-white">{championName}</div>
                </Card>
            )}

            {/* My Team Status */}
            {myTeam ? (
                <Card className="p-4 sm:p-5 bg-surface-highlight border-primary/25">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div>
                            <div className="text-xs font-semibold uppercase text-primary">Your Registered Team</div>
                            <h2 className="text-xl font-bold text-white">{myTeam.teamName}</h2>
                            <p className="text-xs text-text-muted mt-0.5">
                                Status: <span className="capitalize text-white font-medium">{myTeam.status}</span>
                                {myGroup ? ` • ${myGroup}` : ''}
                                {` • ${myMatches.length} Match${myMatches.length === 1 ? '' : 'es'} Scheduled`}
                            </p>
                        </div>
                        <div>
                            {myTeam.paymentStatus !== 'completed' ? (
                                <span className="inline-block px-3 py-1 rounded-full bg-orange-500/15 text-orange-400 border border-orange-500/30 text-xs font-bold">
                                    Payment Pending
                                </span>
                            ) : (
                                <span className="inline-block px-3 py-1 rounded-full bg-green-500/15 text-green-400 border border-green-500/30 text-xs font-bold">
                                    Paid ✓
                                </span>
                            )}
                        </div>
                    </div>
                </Card>
            ) : tournament.status === 'Draft' ? (
                <Card className="p-4 border-primary/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <p className="text-sm text-text-muted">Registration is open for this tournament.</p>
                    <Link href={`/tournaments/${tournament.slug || params.id}/register`}>
                        <Button size="sm">Register Now</Button>
                    </Link>
                </Card>
            ) : (
                <Card className="p-4 border-white/10 text-sm text-text-muted">
                    Registration is closed because this tournament has already {tournament.status === 'Active' ? 'started (only the academy admin can add teams now)' : 'ended'}. You can still watch all live matches, pools, and brackets below.
                </Card>
            )}

            {/* View Tabs */}
            <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
                {myTeam && (
                    <button
                        type="button"
                        onClick={() => setActiveTab('my-matches')}
                        className={`px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                            activeTab === 'my-matches'
                                ? 'bg-primary text-[#171717]'
                                : 'bg-surface text-text-muted hover:text-white border border-white/10'
                        }`}
                    >
                        <Swords className="w-4 h-4" />
                        My Matches ({myMatches.length})
                    </button>
                )}
                <button
                    type="button"
                    onClick={() => setActiveTab('all-matches')}
                    className={`px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                        activeTab === 'all-matches'
                            ? 'bg-primary text-[#171717]'
                            : 'bg-surface text-text-muted hover:text-white border border-white/10'
                    }`}
                >
                    <Radio className={`w-4 h-4 ${liveMatches.length > 0 ? 'text-red-500 animate-pulse' : ''}`} />
                    All Matches ({matches.length})
                </button>
                {poolNames.length > 0 && (
                    <button
                        type="button"
                        onClick={() => setActiveTab('pools')}
                        className={`px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                            activeTab === 'pools'
                                ? 'bg-primary text-[#171717]'
                                : 'bg-surface text-text-muted hover:text-white border border-white/10'
                        }`}
                    >
                        <TableIcon className="w-4 h-4" />
                        Pools &amp; Standings ({poolNames.length})
                    </button>
                )}
                <button
                    type="button"
                    onClick={() => setActiveTab('brackets')}
                    className={`px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                        activeTab === 'brackets'
                            ? 'bg-primary text-[#171717]'
                            : 'bg-surface text-text-muted hover:text-white border border-white/10'
                    }`}
                >
                    <GitBranch className="w-4 h-4" />
                    Brackets
                </button>
            </div>

            {/* TAB 1: MY MATCHES */}
            {activeTab === 'my-matches' && myTeam && (
                <div className="space-y-4">
                    {myMatches.length === 0 ? (
                        <Card className="p-8 text-center text-text-muted">
                            No matches scheduled for your team yet. Check back once brackets are generated!
                        </Card>
                    ) : (
                        <div className="grid gap-4 md:grid-cols-2">
                            {myMatches.map((match) => (
                                <PlayerMatchCard key={match._id} match={match} myTeamName={myTeam.teamName} />
                            ))}
                        </div>
                    )}
                </div>
            )}

            {/* TAB 2: ALL TOURNAMENT MATCHES */}
            {activeTab === 'all-matches' && (
                <div className="space-y-8">
                    {liveMatches.length > 0 && (
                        <section className="space-y-3">
                            <div className="flex items-center gap-2">
                                <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
                                <h3 className="text-lg font-bold text-white">Live Matches ({liveMatches.length})</h3>
                            </div>
                            <div className="grid gap-4 md:grid-cols-2">
                                {liveMatches.map((m) => (
                                    <PlayerMatchCard key={m._id} match={m} myTeamName={myTeam?.teamName} />
                                ))}
                            </div>
                        </section>
                    )}

                    {upcomingMatches.length > 0 && (
                        <section className="space-y-3">
                            <h3 className="text-lg font-bold text-white">Upcoming Matches ({upcomingMatches.length})</h3>
                            <div className="grid gap-4 md:grid-cols-2">
                                {upcomingMatches.map((m) => (
                                    <PlayerMatchCard key={m._id} match={m} myTeamName={myTeam?.teamName} />
                                ))}
                            </div>
                        </section>
                    )}

                    {completedMatches.length > 0 && (
                        <section className="space-y-3">
                            <h3 className="text-lg font-bold text-white">Completed Matches ({completedMatches.length})</h3>
                            <div className="grid gap-4 md:grid-cols-2">
                                {completedMatches.map((m) => (
                                    <PlayerMatchCard key={m._id} match={m} myTeamName={myTeam?.teamName} />
                                ))}
                            </div>
                        </section>
                    )}

                    {matches.length === 0 && (
                        <Card className="p-8 text-center text-text-muted">
                            No matches generated yet for this tournament.
                        </Card>
                    )}
                </div>
            )}

            {/* TAB 3: POOLS & STANDINGS */}
            {activeTab === 'pools' && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {poolNames.map((groupName) => (
                        <Card key={groupName} className="p-5 overflow-hidden">
                            <div className="flex items-center justify-between mb-4">
                                <h3 className="text-lg font-bold text-primary flex items-center gap-2">
                                    <Users className="w-4 h-4" />
                                    {groupName}
                                </h3>
                                {myGroup === groupName && (
                                    <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/30">
                                        Your Pool
                                    </span>
                                )}
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-sm">
                                    <thead className="text-xs uppercase text-text-muted border-b border-white/10">
                                        <tr>
                                            <th className="py-2 pr-2">#</th>
                                            <th className="py-2 pr-2">Team</th>
                                            <th className="py-2 px-2 text-center">P</th>
                                            <th className="py-2 px-2 text-center">W</th>
                                            <th className="py-2 px-2 text-center">L</th>
                                            <th className="py-2 px-2 text-center">Diff</th>
                                            <th className="py-2 pl-2 text-right">Pts</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-white/5">
                                        {poolStandings[groupName].map((row, idx) => {
                                            const isMine =
                                                myTeam?.teamName &&
                                                row.name.toLowerCase().trim() === myTeam.teamName.toLowerCase().trim();
                                            return (
                                                <tr key={row.name} className={isMine ? 'bg-primary/10' : ''}>
                                                    <td className="py-2.5 pr-2 text-text-muted font-mono">{idx + 1}</td>
                                                    <td className={`py-2.5 pr-2 font-semibold ${isMine ? 'text-primary' : 'text-white'}`}>
                                                        {row.name} {isMine && <span className="text-[10px] ml-1">(You)</span>}
                                                    </td>
                                                    <td className="py-2.5 px-2 text-center text-text-muted">{row.played}</td>
                                                    <td className="py-2.5 px-2 text-center text-green-400 font-semibold">{row.won}</td>
                                                    <td className="py-2.5 px-2 text-center text-red-400">{row.lost}</td>
                                                    <td className="py-2.5 px-2 text-center text-text-muted font-mono">
                                                        {row.diff > 0 ? `+${row.diff}` : row.diff}
                                                    </td>
                                                    <td className="py-2.5 pl-2 text-right font-bold text-white">{row.points}</td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </Card>
                    ))}
                </div>
            )}

            {/* TAB 4: BRACKETS */}
            {activeTab === 'brackets' && (
                <Card className="p-4 sm:p-6 bg-surface-highlight/20 overflow-hidden min-h-[380px]">
                    <BracketViewer
                        matches={matches}
                        format={tournament.format}
                        interactive={false}
                    />
                </Card>
            )}
        </div>
    );
}

function PlayerMatchCard({ match, myTeamName }) {
    const isLive = match.status === 'in-progress';
    const isCompleted = match.status === 'completed';
    const normMine = (myTeamName || '').toLowerCase().trim();
    const isTeam1Mine = normMine && (match.team1?.name || '').toLowerCase().trim() === normMine;
    const isTeam2Mine = normMine && (match.team2?.name || '').toLowerCase().trim() === normMine;
    const winnerName =
        match.winner === 'team1' ? match.team1?.name : match.winner === 'team2' ? match.team2?.name : null;

    return (
        <Card className={`p-4 sm:p-5 ${isLive ? 'border-red-500/40 shadow-lg shadow-red-500/5' : 'border-white/10'}`}>
            <div className="flex items-center justify-between gap-2 text-[11px] text-text-muted border-b border-white/5 pb-2 mb-3">
                <span className="font-semibold text-primary uppercase tracking-wider truncate">
                    Match #{match.matchNumber} • {match.group || `Round ${match.round || 1}`}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                    <MatchTimer match={match} compact />
                    <span className={`px-2 py-0.5 rounded-full uppercase font-bold text-[10px] border ${
                        isLive
                            ? 'bg-red-500/15 text-red-400 border-red-500/30 animate-pulse'
                            : isCompleted
                            ? 'bg-green-500/15 text-green-400 border-green-500/30'
                            : 'bg-white/5 text-text-muted border-white/10'
                    }`}>
                        {isLive ? 'LIVE' : isCompleted ? 'Completed' : 'Upcoming'}
                    </span>
                </div>
            </div>

            <div className="flex items-center justify-between gap-3">
                <div className="flex-1 text-right">
                    <div className={`font-bold text-sm sm:text-base truncate ${
                        match.winner === 'team1' ? 'text-green-400' : isTeam1Mine ? 'text-primary' : 'text-white'
                    }`}>
                        {match.team1?.name || 'TBD'} {isTeam1Mine && '(You)'}
                    </div>
                    <div className="text-2xl font-mono font-extrabold text-white mt-0.5 tabular-nums">
                        {match.team1?.score ?? 0}
                    </div>
                </div>

                <div className="px-2 text-center">
                    <div className="text-xs font-bold text-text-muted">VS</div>
                    <div className="text-[10px] text-text-muted mt-0.5">Target {match.targetScore || 21}</div>
                </div>

                <div className="flex-1 text-left">
                    <div className={`font-bold text-sm sm:text-base truncate ${
                        match.winner === 'team2' ? 'text-green-400' : isTeam2Mine ? 'text-primary' : 'text-white'
                    }`}>
                        {match.team2?.name || 'TBD'} {isTeam2Mine && '(You)'}
                    </div>
                    <div className="text-2xl font-mono font-extrabold text-white mt-0.5 tabular-nums">
                        {match.team2?.score ?? 0}
                    </div>
                </div>
            </div>

            {isCompleted && winnerName && (
                <div className="mt-3 pt-2 border-t border-white/5 flex items-center justify-center gap-1.5 text-xs font-semibold text-green-400">
                    <Award className="w-3.5 h-3.5" />
                    <span>Winner: {winnerName}</span>
                </div>
            )}
        </Card>
    );
}
