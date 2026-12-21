"use client";

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Loader from '@/components/ui/Loader';
import Breadcrumbs from '@/components/ui/Breadcrumbs';
import BracketViewer from '@/components/tournament/BracketViewer';
import MatchTimer from '@/components/match/MatchTimer';
import ViewModeToggle from '@/components/ui/ViewModeToggle';
import { Trophy, Award, RefreshCw, Users, GitBranch, Radio, Lock, LogIn, UserPlus, Calendar, MapPin, Building2 } from 'lucide-react';
import useAuthStore from '@/store/useAuthStore';

export default function PublicTournamentPage() {
    const params = useParams();
    const { user } = useAuthStore();
    const [mounted, setMounted] = useState(false);
    const [tournament, setTournament] = useState(null);
    const [matches, setMatches] = useState([]);
    const [registrations, setRegistrations] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [activeTab, setActiveTab] = useState('matches'); // 'matches' | 'bracket' | 'participants'
    const [participantsView, setParticipantsView] = useState('grid'); // 'grid' | 'list'

    const abortRef = useRef(null);

    useEffect(() => {
        setMounted(true);
    }, []);

    const isAuthenticated = mounted && Boolean(user?.token);

    const fetchData = useCallback(async (isPolling = false) => {
        if (!params.id || !mounted) return;
        if (isPolling && typeof navigator !== 'undefined' && navigator.onLine === false) return;

        if (abortRef.current) {
            abortRef.current.abort();
        }
        const controller = new AbortController();
        abortRef.current = controller;

        if (!isPolling) setRefreshing(true);
        try {
            const headers = user?.token ? { Authorization: `Bearer ${user.token}` } : {};
            const opts = { cache: 'no-store', signal: controller.signal, headers };
            const requests = [
                fetch(`/api/public/tournaments/${params.id}`, { cache: 'no-store', signal: controller.signal }),
                fetch(`/api/matches/tournament/${params.id}`, opts)
            ];
            if (!isPolling && user?.token) {
                requests.push(fetch(`/api/public/tournaments/${params.id}/teams`, opts));
            }

            const responses = await Promise.all(requests);
            const [tRes, mRes] = responses;
            const regRes = !isPolling && user?.token ? responses[2] : null;

            if (tRes.ok) {
                const tJson = await tRes.json();
                const loaded = tJson.success ? tJson.data : tJson;
                setTournament(loaded);
                if (
                    typeof window !== 'undefined' &&
                    loaded?.slug &&
                    params.id !== loaded.slug
                ) {
                    window.history.replaceState(null, '', `/tournaments/${loaded.slug}`);
                }
            }
            if (mRes.ok) {
                const mJson = await mRes.json();
                setMatches(Array.isArray(mJson) ? mJson : []);
            }
            if (regRes && regRes.ok) {
                const rJson = await regRes.json();
                setRegistrations(Array.isArray(rJson.data) ? rJson.data : (Array.isArray(rJson) ? rJson : []));
            } else if (!user?.token) {
                setRegistrations([]);
            }
        } catch (error) {
            if (error?.name === 'AbortError' || controller.signal.aborted) return;
            if (!isPolling) {
                console.warn("Failed to fetch public tournament data:", error?.message || error);
            }
        } finally {
            if (abortRef.current === controller) {
                abortRef.current = null;
            }
            setLoading(false);
            setRefreshing(false);
        }
    }, [params.id, mounted, user?.token]);

    const [isStreamConnected, setIsStreamConnected] = useState(false);

    useEffect(() => {
        if (!params.id || !mounted) return;
        fetchData(false);
        return () => {
            if (abortRef.current) {
                abortRef.current.abort();
            }
        };
    }, [params.id, mounted, fetchData]);

    useEffect(() => {
        if (!params.id) return;

        // Real-time Server-Sent Events (SSE): re-renders immediately on every score/match/tournament change
        let eventSource = null;
        const sseTournamentId = tournament?._id || params.id;
        if (typeof window !== 'undefined' && typeof EventSource !== 'undefined') {
            eventSource = new EventSource(`/api/public/live/stream?tournamentId=${encodeURIComponent(sseTournamentId)}`);
            eventSource.onopen = () => setIsStreamConnected(true);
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
            eventSource.onerror = () => {
                setIsStreamConnected(false);
            };
        }

        // Also re-sync immediately when user switches back to this browser tab
        const handleVisibility = () => {
            if (document.visibilityState === 'visible') {
                fetchData(true);
            }
        };
        document.addEventListener('visibilitychange', handleVisibility);

        // Lightweight fallback poll (15s) for multi-instance deployments (skip when tab hidden or offline)
        const intervalId = setInterval(() => {
            if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
            fetchData(true);
        }, 15000);

        return () => {
            if (eventSource) eventSource.close();
            document.removeEventListener('visibilitychange', handleVisibility);
            clearInterval(intervalId);
        };
    }, [params.id, tournament?._id, fetchData]);

    if (loading) return <Loader fullScreen text="Loading Tournament..." />;
    if (!tournament) return <div className="text-white text-center py-20">Tournament not found</div>;

    const isRegistrationOpen = tournament.status === 'Draft';
    const isFull =
        tournament.maxParticipants > 0 &&
        (tournament.registeredCount || registrations.length) >= tournament.maxParticipants;
    const showMatches = tournament.status === 'Active' || tournament.status === 'Completed' || matches.length > 0;
    const currentTournamentPath = `/tournaments/${tournament.slug || params.id}`;
    const loginRedirectHref = `/login?redirect=${encodeURIComponent(currentTournamentPath)}`;
    const signupRedirectHref = `/signup?redirect=${encodeURIComponent(currentTournamentPath)}`;

    const liveMatches = matches.filter(m => m.status === 'in-progress');
    const completedMatches = matches.filter(m => m.status === 'completed');
    const upcomingMatches = matches.filter(m => m.status === 'pending');

    const academyCity = [tournament.academy?.location?.city, tournament.academy?.location?.state]
        .filter(Boolean)
        .join(', ');

    // Identify Tournament Champion if Final match is completed
    const finalMatch = matches.find(m => m.group === 'Final' && m.status === 'completed' && m.winner);
    const championName = finalMatch
        ? (finalMatch.winner === 'team1' ? finalMatch.team1?.name : finalMatch.team2?.name)
        : null;

    const getTeamMembers = (teamName) => {
        if (!teamName) return [];
        const normalized = teamName.toLowerCase().trim();
        const reg = registrations.find(r => (r.teamName || '').toLowerCase().trim() === normalized);
        return reg ? reg.teamMembers : [];
    };

    return (
        <div className="min-h-screen bg-background flex flex-col">
            <Navbar />
            <div className="flex-1 pt-24 pb-12 px-4 sm:px-6 lg:px-8">
                <div className="max-w-5xl mx-auto space-y-8">
                    <Breadcrumbs />

                    {/* Header */}
                    <div className="bg-surface border border-white/10 rounded-2xl p-6 sm:p-8 text-center relative overflow-hidden">
                        <div className="relative z-10">
                            {tournament.academy?.name && (
                                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/15 border border-primary/35 text-primary text-xs font-semibold mb-3">
                                    <Building2 className="w-3.5 h-3.5" />
                                    <span>Hosted by {tournament.academy.name}</span>
                                </div>
                            )}
                            <h1 className="text-2xl sm:text-4xl font-bold text-white mb-3">{tournament.title}</h1>
                            <div className="flex flex-wrap justify-center items-center gap-2.5 text-sm text-text-muted mb-4">
                                <span>{tournament.game}{tournament.event ? ` • ${tournament.event}` : ''}</span>
                                <span>•</span>
                                <span>{tournament.format}</span>
                                <span>•</span>
                                <span className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase ${
                                    tournament.status === 'Active' ? 'bg-green-500/15 text-green-400 border border-green-500/30' :
                                    tournament.status === 'Completed' ? 'bg-blue-500/15 text-blue-400 border border-blue-500/30' :
                                    'bg-primary/15 text-primary border border-primary/30'
                                }`}>
                                    {tournament.status === 'Draft' ? 'Open for Registration' : tournament.status === 'Active' ? 'Live Now' : tournament.status}
                                </span>
                                {tournament.ageCategory && tournament.ageCategory !== 'Open Age' && (
                                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-500/15 text-purple-300 border border-purple-500/30">
                                        {tournament.ageCategory}
                                    </span>
                                )}
                                {tournament.eligibilityCategory && (
                                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-secondary/15 text-secondary border border-secondary/30">
                                        {tournament.eligibilityCategory === 'Open' ? 'Open Tournament' : tournament.eligibilityCategory}
                                    </span>
                                )}
                                {tournament.registrationScope === 'city' && tournament.allowedCity && (
                                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-500/15 text-blue-400 border border-blue-500/30">
                                        {tournament.allowedCity} Only
                                    </span>
                                )}
                                {tournament.registrationScope === 'internal' && (
                                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/30">
                                        Internal • Members Only
                                    </span>
                                )}
                            </div>

                            {/* Academy & Tournament Key Details */}
                            <div className="flex flex-wrap justify-center items-center gap-3 text-xs sm:text-sm text-text-muted mb-6">
                                {academyCity && (
                                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/5 border border-white/10">
                                        <MapPin className="w-3.5 h-3.5 text-primary" />
                                        {academyCity}
                                    </span>
                                )}
                                {tournament.academy?.mapLink && (
                                    <a
                                        href={tournament.academy.mapLink}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-primary/15 border border-primary/35 text-primary font-semibold hover:bg-primary/25 transition-colors"
                                    >
                                        <MapPin className="w-3.5 h-3.5" />
                                        Get Directions ↗
                                    </a>
                                )}
                                {tournament.startDate && (
                                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/5 border border-white/10">
                                        <Calendar className="w-3.5 h-3.5 text-primary" />
                                        {new Date(tournament.startDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}
                                        {tournament.endDate ? ` – ${new Date(tournament.endDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}
                                    </span>
                                )}
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/5 border border-white/10">
                                    <Users className="w-3.5 h-3.5 text-primary" />
                                    {tournament.registeredCount ?? registrations.length}
                                    {tournament.maxParticipants > 0 ? ` / ${tournament.maxParticipants} Teams` : ' Teams'}
                                </span>
                                {typeof tournament.entryFee === 'number' && (
                                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white/5 border border-white/10">
                                        Entry Fee: <strong className="text-white">{tournament.entryFee > 0 ? `₹${tournament.entryFee}` : 'Free'}</strong>
                                    </span>
                                )}
                            </div>

                            {/* Champion Banner */}
                            {championName && (
                                <div className="mb-6 max-w-md mx-auto p-4 rounded-xl bg-gradient-to-r from-yellow-500/15 via-primary/20 to-yellow-500/15 border border-primary/40">
                                    <div className="flex items-center justify-center gap-2 text-primary text-xs font-bold uppercase tracking-wider mb-1">
                                        <Trophy className="w-4 h-4" />
                                        Tournament Champion
                                    </div>
                                    <div className="text-xl sm:text-2xl font-extrabold text-white">
                                        {championName}
                                    </div>
                                    {finalMatch && (
                                        <div className="text-xs text-text-muted mt-1">
                                            Final Score: {finalMatch.team1?.name} {finalMatch.team1?.score} – {finalMatch.team2?.score} {finalMatch.team2?.name}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Registration CTA or Live Indicator */}
                            {isRegistrationOpen && !isFull ? (
                                <Link href={`/tournaments/${tournament.slug || params.id}/register`}>
                                    <Button size="lg">Register as Player</Button>
                                </Link>
                            ) : isRegistrationOpen && isFull ? (
                                <div className="p-3 bg-white/5 rounded-lg inline-block border border-white/10 text-sm text-text-muted">
                                    Registration slots are full ({tournament.registeredCount}/{tournament.maxParticipants}).
                                </div>
                            ) : (
                                <div className="flex flex-wrap items-center justify-center gap-3">
                                    <div className="px-4 py-2 bg-white/5 rounded-xl border border-white/10 text-xs sm:text-sm text-text-muted flex items-center gap-2">
                                        {tournament.status === 'Active' && (
                                            <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                                        )}
                                        <span>
                                            {isAuthenticated
                                                ? `${liveMatches.length} Live • ${completedMatches.length} Completed • ${upcomingMatches.length} Upcoming`
                                                : `${liveMatches.length} Live Match${liveMatches.length === 1 ? '' : 'es'} Now`}
                                        </span>
                                    </div>
                                    <Button
                                        variant="secondary"
                                        size="sm"
                                        onClick={() => fetchData(false)}
                                        disabled={refreshing}
                                    >
                                        <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${refreshing ? 'animate-spin' : ''}`} />
                                        Refresh
                                    </Button>
                                </div>
                            )}
                        </div>
                    </div>

                    {tournament.termsAndConditions?.trim() && (
                        <Card className="p-5 sm:p-6 border-white/10">
                            <h2 className="text-base sm:text-lg font-bold text-white mb-2">
                                Terms &amp; Conditions
                            </h2>
                            <p className="text-xs sm:text-sm text-text-muted whitespace-pre-line leading-relaxed">
                                {tournament.termsAndConditions}
                            </p>
                        </Card>
                    )}

                    {/* Public View Tabs */}
                    <div className="flex flex-wrap items-center gap-2 border-b border-white/10 pb-3">
                        <button
                            type="button"
                            onClick={() => setActiveTab('matches')}
                            className={`px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                                activeTab === 'matches'
                                    ? 'bg-primary text-[#171717]'
                                    : 'bg-surface text-text-muted hover:text-white border border-white/10'
                            }`}
                        >
                            <Radio className="w-4 h-4" />
                            {isAuthenticated
                                ? `Live Scores & Matches (${matches.length})`
                                : `Live Scores (${liveMatches.length})`}
                        </button>
                        {(showMatches || !isAuthenticated) && (
                            <button
                                type="button"
                                onClick={() => setActiveTab('bracket')}
                                className={`px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                                    activeTab === 'bracket'
                                        ? 'bg-primary text-[#171717]'
                                        : 'bg-surface text-text-muted hover:text-white border border-white/10'
                                }`}
                            >
                                <GitBranch className="w-4 h-4" />
                                Bracket View
                                {!isAuthenticated && <Lock className="w-3.5 h-3.5 opacity-75" />}
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => setActiveTab('participants')}
                            className={`px-4 py-2 rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                                activeTab === 'participants'
                                    ? 'bg-primary text-[#171717]'
                                    : 'bg-surface text-text-muted hover:text-white border border-white/10'
                            }`}
                        >
                            <Users className="w-4 h-4" />
                            {isAuthenticated
                                ? `Participants (${registrations.length})`
                                : 'Participants'}
                            {!isAuthenticated && <Lock className="w-3.5 h-3.5 opacity-75" />}
                        </button>
                    </div>

                    {/* TAB 1: LIVE SCORES (Guests) OR FULL MATCHES & LIVE SCORES (Signed-in Users) */}
                    {activeTab === 'matches' && (
                        <div className="space-y-8">
                            {/* Live Matches - Always visible publicly */}
                            {liveMatches.length > 0 && (
                                <section>
                                    <div className="flex items-center justify-between mb-4">
                                        <div className="flex items-center gap-2">
                                            <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
                                            <h2 className="text-xl font-bold text-white">Live Matches ({liveMatches.length})</h2>
                                        </div>
                                        <span className="text-xs text-red-400 font-medium">
                                            {isStreamConnected ? 'Real-Time Live' : 'Auto-updating...'}
                                        </span>
                                    </div>
                                    <div className="grid gap-4">
                                        {liveMatches.map(match => (
                                            <MatchCard key={match._id} match={match} getTeamMembers={getTeamMembers} />
                                        ))}
                                    </div>
                                </section>
                            )}

                            {/* Guest Notice: Only Live Scores are public; Sign in as Player for full Matches, Brackets & Participants */}
                            {!isAuthenticated ? (
                                <>
                                    {liveMatches.length === 0 && (
                                        <Card className="p-8 text-center text-text-muted">
                                            No live matches are currently in progress. Live scores will appear here automatically once a match starts.
                                        </Card>
                                    )}
                                    <PlayerSignInGateCard
                                        title="Sign in as a Player to View More"
                                        description="Public view shows academy tournament details and live scores only. Sign in or create a free player account to view full match schedules, completed results, tournament brackets, and participants."
                                        loginHref={loginRedirectHref}
                                        signupHref={signupRedirectHref}
                                    />
                                </>
                            ) : (
                                <>
                                    {/* Upcoming Matches */}
                                    {upcomingMatches.length > 0 && (
                                        <section>
                                            <h2 className="text-xl font-bold text-white mb-4">Upcoming Matches ({upcomingMatches.length})</h2>
                                            <div className="grid gap-4 md:grid-cols-2">
                                                {upcomingMatches.map(match => (
                                                    <MatchCard key={match._id} match={match} simple getTeamMembers={getTeamMembers} />
                                                ))}
                                            </div>
                                        </section>
                                    )}

                                    {/* Completed Results */}
                                    {completedMatches.length > 0 && (
                                        <section>
                                            <h2 className="text-xl font-bold text-white mb-6 border-b border-white/10 pb-2">
                                                Completed Matches &amp; Winners ({completedMatches.length})
                                            </h2>
                                            {(() => {
                                                const groupedResults = completedMatches.reduce((acc, match) => {
                                                    const roundName = match.group || (match.round ? `Round ${match.round}` : 'Matches');
                                                    if (!acc[roundName]) acc[roundName] = [];
                                                    acc[roundName].push(match);
                                                    return acc;
                                                }, {});

                                                return (
                                                    <div className="space-y-8">
                                                        {Object.keys(groupedResults).map(groupName => (
                                                            <div key={groupName}>
                                                                <h3 className="text-lg font-semibold text-primary mb-3 px-1">{groupName}</h3>
                                                                <div className="grid gap-4 md:grid-cols-2">
                                                                    {groupedResults[groupName].map(match => (
                                                                        <MatchCard key={match._id} match={match} getTeamMembers={getTeamMembers} />
                                                                    ))}
                                                                </div>
                                                            </div>
                                                        ))}
                                                    </div>
                                                );
                                            })()}
                                        </section>
                                    )}

                                    {matches.length === 0 && (
                                        <Card className="p-10 text-center text-text-muted">
                                            Matches have not been generated yet. Check back once the tournament starts!
                                        </Card>
                                    )}
                                </>
                            )}
                        </div>
                    )}

                    {/* TAB 2: BRACKET VIEW */}
                    {activeTab === 'bracket' && (
                        !isAuthenticated ? (
                            <PlayerSignInGateCard
                                title="Sign in as a Player to View Brackets"
                                description="Tournament brackets, match progressions, and fixtures are available exclusively to signed-in players."
                                loginHref={loginRedirectHref}
                                signupHref={signupRedirectHref}
                            />
                        ) : (
                            <Card className="p-4 sm:p-6 bg-surface-highlight/20 overflow-hidden min-h-[380px]">
                                <BracketViewer
                                    matches={matches}
                                    format={tournament.format}
                                    interactive={false}
                                />
                            </Card>
                        )
                    )}

                    {/* TAB 3: PARTICIPANTS */}
                    {activeTab === 'participants' && (
                        !isAuthenticated ? (
                            <PlayerSignInGateCard
                                title="Sign in as a Player to View Participants"
                                description="Registered teams and player rosters are visible once you sign in with a player account."
                                loginHref={loginRedirectHref}
                                signupHref={signupRedirectHref}
                            />
                        ) : (
                        <section className="space-y-4">
                            {registrations.length === 0 ? (
                                <Card className="p-10 text-center text-text-muted">
                                    No participants registered yet.
                                </Card>
                            ) : (
                                <>
                                    <div className="flex items-center justify-between">
                                        <h2 className="text-base font-bold text-white">
                                            Registered Teams ({registrations.length})
                                        </h2>
                                        <ViewModeToggle value={participantsView} onChange={setParticipantsView} />
                                    </div>

                                    {participantsView === 'list' ? (
                                        <Card className="p-0 overflow-hidden bg-surface/50 border-white/10">
                                            <div className="divide-y divide-white/5">
                                                {registrations.map((reg, idx) => (
                                                    <div
                                                        key={reg._id}
                                                        className="px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 hover:bg-white/[0.02] transition-colors"
                                                    >
                                                        <div className="flex items-center gap-3 min-w-0">
                                                            <span className="w-7 h-7 rounded-lg bg-white/5 border border-white/10 text-xs font-bold text-primary flex items-center justify-center shrink-0">
                                                                {idx + 1}
                                                            </span>
                                                            <span className="font-semibold text-white truncate">{reg.teamName}</span>
                                                        </div>
                                                        <div className="text-sm text-text-muted sm:text-right pl-10 sm:pl-0">
                                                            {reg.teamMembers.map((m) => m.name).join(', ')}
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </Card>
                                    ) : (
                                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                                            {registrations.map((reg) => (
                                                <Card key={reg._id} className="p-4 bg-surface/50 border-white/10">
                                                    <div className="font-semibold text-white">{reg.teamName}</div>
                                                    <div className="text-sm text-text-muted mt-1">
                                                        {reg.teamMembers.map(m => m.name).join(', ')}
                                                    </div>
                                                </Card>
                                            ))}
                                        </div>
                                    )}
                                </>
                            )}
                        </section>
                        )
                    )}
                </div>
            </div>
            <Footer />
        </div>
    );
}

function PlayerSignInGateCard({ title, description, loginHref, signupHref }) {
    return (
        <Card className="p-8 sm:p-10 text-center bg-surface/80 border-primary/25 space-y-5">
            <div className="w-12 h-12 rounded-2xl bg-primary/15 border border-primary/35 text-primary flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6" />
            </div>
            <div className="max-w-lg mx-auto space-y-2">
                <h3 className="text-lg sm:text-xl font-bold text-white">{title}</h3>
                <p className="text-sm text-text-muted leading-relaxed">{description}</p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <Link href={loginHref}>
                    <Button size="md">
                        <LogIn className="w-4 h-4 mr-2" />
                        Sign in as Player
                    </Button>
                </Link>
                <Link href={signupHref}>
                    <Button variant="secondary" size="md">
                        <UserPlus className="w-4 h-4 mr-2" />
                        Create Player Account
                    </Button>
                </Link>
            </div>
        </Card>
    );
}

function MatchCard({ match, simple, getTeamMembers }) {
    const team1Name = match.team1?.name || (typeof match.team1 === 'string' ? match.team1 : 'TBD');
    const team2Name = match.team2?.name || (typeof match.team2 === 'string' ? match.team2 : 'TBD');

    const team1Members = getTeamMembers ? getTeamMembers(team1Name) : [];
    const team2Members = getTeamMembers ? getTeamMembers(team2Name) : [];

    const t1MembersStr = team1Members.map(m => m.name).join(', ');
    const t2MembersStr = team2Members.map(m => m.name).join(', ');

    const isLive = match.status === 'in-progress';
    const isCompleted = match.status === 'completed';
    const winnerName =
        match.winner === 'team1' ? team1Name : match.winner === 'team2' ? team2Name : null;

    return (
        <Card
            className={`p-4 sm:p-5 transition-all duration-300 ${
                isLive ? 'border-red-500/40 bg-surface shadow-lg shadow-red-500/5' : 'hover:border-primary/30'
            }`}
        >
            <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-text-muted border-b border-white/5 pb-2">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-primary uppercase tracking-wider">
                            Match #{match.matchNumber} • {match.group || `Round ${match.round || 1}`}
                        </span>
                        {match.courtNumber && (
                            <span className="px-2 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/35 font-bold text-[10px] uppercase tracking-wider">
                                Court {match.courtNumber}
                            </span>
                        )}
                    </div>
                    <div className="flex items-center gap-2">
                        <MatchTimer match={match} compact />
                        <span>Target: {match.targetScore || 21} pts</span>
                        <span className={`px-2 py-0.5 rounded-full uppercase border font-bold text-[10px] ${
                            isLive ? 'bg-red-500/15 text-red-400 border-red-500/30 animate-pulse' :
                            isCompleted ? 'bg-green-500/15 text-green-400 border-green-500/30' :
                            'bg-white/5 text-text-muted border-white/10'
                        }`}>
                            {isLive ? 'LIVE' : isCompleted ? 'Completed' : 'Upcoming'}
                        </span>
                    </div>
                </div>

                <div className="flex items-center justify-between gap-2 sm:gap-4">
                    {/* Team 1 */}
                    <div className={`flex-1 text-right flex flex-col items-end ${match.winner === 'team1' ? 'text-green-400' : 'text-white'}`}>
                        <div className="text-sm sm:text-lg font-bold truncate max-w-[130px] sm:max-w-none">{team1Name}</div>
                        {t1MembersStr && t1MembersStr !== team1Name && (
                            <div className="text-[10px] sm:text-xs text-text-muted truncate max-w-[110px] sm:max-w-none">{t1MembersStr}</div>
                        )}
                        {!simple && (
                            <div className="text-2xl sm:text-3xl font-mono mt-1 font-extrabold tabular-nums">
                                {match.team1?.score ?? 0}
                            </div>
                        )}
                    </div>

                    {/* VS */}
                    <div className="px-2 sm:px-4 text-center">
                        <div className="text-xs text-text-muted font-semibold uppercase">VS</div>
                    </div>

                    {/* Team 2 */}
                    <div className={`flex-1 text-left flex flex-col items-start ${match.winner === 'team2' ? 'text-green-400' : 'text-white'}`}>
                        <div className="text-sm sm:text-lg font-bold truncate max-w-[130px] sm:max-w-none">{team2Name}</div>
                        {t2MembersStr && t2MembersStr !== team2Name && (
                            <div className="text-[10px] sm:text-xs text-text-muted truncate max-w-[110px] sm:max-w-none">{t2MembersStr}</div>
                        )}
                        {!simple && (
                            <div className="text-2xl sm:text-3xl font-mono mt-1 font-extrabold tabular-nums">
                                {match.team2?.score ?? 0}
                            </div>
                        )}
                    </div>
                </div>

                {/* Winner Footer */}
                {isCompleted && winnerName && (
                    <div className="pt-2 border-t border-white/5 flex items-center justify-center gap-1.5 text-xs font-semibold text-green-400">
                        <Award className="w-4 h-4 shrink-0" />
                        <span>Winner: {winnerName}</span>
                    </div>
                )}
            </div>
        </Card>
    );
}
