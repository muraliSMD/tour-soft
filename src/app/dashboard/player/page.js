"use client";

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import {
    Trophy,
    Users,
    UserCircle,
    Calendar,
    Building2,
    Award,
    ArrowRight,
    Radio,
    Bell,
    GitBranch
} from 'lucide-react';
import Card from '@/components/ui/Card';
import Loader from '@/components/ui/Loader';
import Button from '@/components/ui/Button';
import MatchTimer from '@/components/match/MatchTimer';
import api from '@/lib/axios';
import useAuthStore from '@/store/useAuthStore';
import { popup } from '@/store/usePopupStore';

export default function PlayerDashboardPage() {
    const { user } = useAuthStore();
    const [profile, setProfile] = useState(null);
    const [registrations, setRegistrations] = useState([]);
    const [upcomingTournaments, setUpcomingTournaments] = useState([]);
    const [myActiveMatches, setMyActiveMatches] = useState([]);
    const [isLoading, setIsLoading] = useState(true);
    const [respondingInviteId, setRespondingInviteId] = useState(null);

    const loadDashboard = useCallback(async (silent = false) => {
        try {
            const [meRes, regRes, tourRes] = await Promise.all([
                api.get('/players/me'),
                api.get('/player/registrations'),
                api.get('/tournaments')
            ]);

            const regs = Array.isArray(regRes.data) ? regRes.data : [];
            setProfile(meRes.data?.profile || null);
            setRegistrations(regs);

            const allTours = Array.isArray(tourRes.data) ? tourRes.data : [];
            const upcoming = allTours.filter(t => t.status !== 'Completed');
            setUpcomingTournaments(upcoming);

            // Load matches for all ACTIVE tournaments the player is registered in
            const activeRegs = regs.filter(
                (r) => r.tournament && r.tournament.status === 'Active' && r.status !== 'rejected'
            );

            if (activeRegs.length > 0) {
                const matchResponses = await Promise.all(
                    activeRegs.map((r) =>
                        api
                            .get(`/matches/tournament/${r.tournament._id}`)
                            .then((res) => ({
                                reg: r,
                                matches: Array.isArray(res.data) ? res.data : []
                            }))
                            .catch(() => ({ reg: r, matches: [] }))
                    )
                );

                const collected = [];
                for (const { reg, matches } of matchResponses) {
                    const normalizedTeam = (reg.teamName || '').toLowerCase().trim();
                    for (const m of matches) {
                        const t1 = (m.team1?.name || '').toLowerCase().trim();
                        const t2 = (m.team2?.name || '').toLowerCase().trim();
                        if (normalizedTeam && (t1 === normalizedTeam || t2 === normalizedTeam)) {
                            collected.push({
                                ...m,
                                myTeamName: reg.teamName,
                                tournamentInfo: reg.tournament
                            });
                        }
                    }
                }
                // Sort: live first, then pending, then completed
                const rank = { 'in-progress': 0, pending: 1, completed: 2 };
                collected.sort((a, b) => (rank[a.status] ?? 3) - (rank[b.status] ?? 3) || (a.round || 1) - (b.round || 1));
                setMyActiveMatches(collected);
            } else {
                setMyActiveMatches([]);
            }
        } catch (error) {
            console.error("Failed to load player dashboard", error);
        } finally {
            if (!silent) setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        loadDashboard(false);

        let eventSource = null;
        if (typeof window !== 'undefined' && typeof EventSource !== 'undefined') {
            eventSource = new EventSource('/api/public/live/stream');
            eventSource.onmessage = (event) => {
                try {
                    const data = JSON.parse(event.data);
                    if (data.type && data.type !== 'connected') {
                        loadDashboard(true);
                    }
                } catch {
                    loadDashboard(true);
                }
            };
        }

        const handleVisibility = () => {
            if (document.visibilityState === 'visible') {
                loadDashboard(true);
            }
        };
        document.addEventListener('visibilitychange', handleVisibility);

        return () => {
            if (eventSource) eventSource.close();
            document.removeEventListener('visibilitychange', handleVisibility);
        };
    }, [loadDashboard]);

    const myEmail = (user?.email || '').trim().toLowerCase();
    const pendingPartnerInvites = registrations.filter((r) => {
        if (!r || r.status === 'rejected' || !myEmail) return false;
        return (r.teamMembers || []).some(
            (m) => (m.email || '').trim().toLowerCase() === myEmail && m.inviteStatus === 'pending'
        );
    });

    const handlePartnerInviteResponse = async (regId, action) => {
        if (respondingInviteId) return;
        setRespondingInviteId(regId);
        try {
            const res = await api.patch(`/registrations/${regId}/partner-response`, { action });
            if (action === 'accept') {
                popup.success(res.data?.message || 'Partner invite accepted!', 'Invite Accepted');
            } else {
                popup.info(res.data?.message || 'Partner invite declined.', 'Invite Declined');
            }
            await loadDashboard(true);
        } catch (err) {
            popup.error(err.response?.data?.message || 'Failed to respond to partner invite');
        } finally {
            setRespondingInviteId(null);
        }
    };

    const registeredTournamentIds = new Set(
        registrations.map(r => r.tournament?._id).filter(Boolean)
    );

    const activeRegisteredTournaments = registrations.filter(
        (r) => r.tournament && r.tournament.status === 'Active' && r.status !== 'rejected'
    );

    const liveTournaments = upcomingTournaments.filter((t) => t.status === 'Active');

    const getStatusColor = (status) => {
        switch (status) {
            case 'approved': return 'text-green-400 bg-green-500/10 border-green-500/20';
            case 'rejected': return 'text-red-400 bg-red-500/10 border-red-500/20';
            default: return 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20';
        }
    };

    if (isLoading) return <Loader text="Loading Player Dashboard..." />;

    return (
        <div className="space-y-8">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-xl sm:text-2xl font-bold text-white">
                        Welcome back, {profile?.name || user?.name || 'Player'}
                    </h1>
                    <p className="text-sm text-text-muted mt-1">
                        Track your live matches, pools, brackets, and upcoming academy tournaments.
                    </p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Link href="/dashboard/player/directory" className="flex-1 sm:flex-initial">
                        <Button variant="secondary" size="sm" className="w-full justify-center flex items-center gap-2">
                            <Users size={16} />
                            Players Directory
                        </Button>
                    </Link>
                    <Link href="/dashboard/player/profile" className="flex-1 sm:flex-initial">
                        <Button size="sm" className="w-full justify-center flex items-center gap-2">
                            <UserCircle size={16} />
                            My Profile
                        </Button>
                    </Link>
                </div>
            </div>

            {/* Pending Partner Invites (Accept / Decline required to confirm team) */}
            {pendingPartnerInvites.length > 0 && (
                <Card className="p-5 sm:p-6 border-primary/40 bg-gradient-to-br from-primary/10 via-surface to-surface space-y-4">
                    <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-primary/20 border border-primary/40 text-primary flex items-center justify-center shrink-0">
                            <Bell className="w-5 h-5 animate-pulse" />
                        </div>
                        <div>
                            <div className="text-[11px] font-bold uppercase tracking-wider text-primary mb-0.5">
                                Action Required • {pendingPartnerInvites.length} Partner {pendingPartnerInvites.length === 1 ? 'Invite' : 'Invites'}
                            </div>
                            <h2 className="text-lg font-bold text-white">
                                You&apos;ve Been Invited to Play as a Partner
                            </h2>
                            <p className="text-xs sm:text-sm text-text-muted">
                                Accept the invite below to confirm your spot in the tournament team, or decline if you cannot play.
                            </p>
                        </div>
                    </div>

                    <div className="space-y-3">
                        {pendingPartnerInvites.map((reg) => {
                            const inviter = (reg.teamMembers || []).find(
                                (m) => (m.email || '').trim().toLowerCase() !== myEmail
                            );
                            const isBusy = respondingInviteId === reg._id;
                            return (
                                <div
                                    key={reg._id}
                                    className="p-4 rounded-xl bg-background/70 border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                                >
                                    <div className="space-y-1 min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="text-sm font-bold text-white">
                                                {reg.tournament?.title || 'Tournament'}
                                            </span>
                                            {reg.tournament?.event && (
                                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-secondary/15 text-secondary border border-secondary/30">
                                                    {reg.tournament.event}
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-xs text-text-muted">
                                            Team: <strong className="text-white">{reg.teamName}</strong>
                                            {inviter?.name ? (
                                                <> • Invited by <strong className="text-primary">{inviter.name}</strong></>
                                            ) : null}
                                            {reg.tournament?.startDate ? (
                                                <> • {new Date(reg.tournament.startDate).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</>
                                            ) : null}
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0">
                                        <Button
                                            size="sm"
                                            disabled={isBusy}
                                            onClick={() => handlePartnerInviteResponse(reg._id, 'accept')}
                                        >
                                            {isBusy ? 'Saving...' : 'Accept Invite'}
                                        </Button>
                                        <Button
                                            size="sm"
                                            variant="danger"
                                            disabled={isBusy}
                                            onClick={() => handlePartnerInviteResponse(reg._id, 'decline')}
                                        >
                                            Decline
                                        </Button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </Card>
            )}

            {/* Active Tournament Notification Banner + Matches to Play */}
            {activeRegisteredTournaments.length > 0 && (
                <Card className="p-5 sm:p-6 border-green-500/35 bg-gradient-to-br from-green-500/10 via-surface to-surface space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-3">
                            <div className="w-10 h-10 rounded-xl bg-green-500/20 border border-green-500/35 text-green-400 flex items-center justify-center shrink-0">
                                <Bell className="w-5 h-5 animate-pulse" />
                            </div>
                            <div>
                                <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-green-400 mb-0.5">
                                    <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                                    Active Tournament Notification
                                </div>
                                <h2 className="text-lg font-bold text-white">
                                    You are playing in {activeRegisteredTournaments.length} Live Tournament{activeRegisteredTournaments.length > 1 ? 's' : ''}!
                                </h2>
                                <p className="text-xs sm:text-sm text-text-muted">
                                    Here are your scheduled &amp; live matches. Open any tournament to see all matches, pools, and brackets.
                                </p>
                            </div>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {activeRegisteredTournaments.map((reg) => (
                                <Link key={reg._id} href={`/dashboard/player/${reg.tournament.slug || reg.tournament._id}`}>
                                    <Button size="sm">
                                        <GitBranch className="w-4 h-4 mr-1.5" />
                                        {reg.tournament.title}
                                    </Button>
                                </Link>
                            ))}
                        </div>
                    </div>

                    {myActiveMatches.length > 0 ? (
                        <div className="space-y-2.5">
                            <h3 className="text-xs font-bold uppercase tracking-wider text-primary">
                                Your Matches ({myActiveMatches.length})
                            </h3>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                {myActiveMatches.map((m) => {
                                    const isLive = m.status === 'in-progress';
                                    const isDone = m.status === 'completed';
                                    const winnerName =
                                        m.winner === 'team1' ? m.team1?.name : m.winner === 'team2' ? m.team2?.name : null;

                                    return (
                                        <Link
                                            key={m._id}
                                            href={`/dashboard/player/${m.tournamentInfo?.slug || m.tournamentInfo?._id}`}
                                            className={`block p-4 rounded-xl bg-background/70 border transition-all hover:border-primary/50 ${
                                                isLive ? 'border-red-500/40' : 'border-white/10'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-2 mb-2 text-[11px]">
                                                <span className="font-semibold text-primary truncate">
                                                    {m.tournamentInfo?.title} • {m.group || `Round ${m.round || 1}`}
                                                </span>
                                                <div className="flex items-center gap-1.5 shrink-0">
                                                    <MatchTimer match={m} compact />
                                                    <span className={`px-2 py-0.5 rounded-full uppercase font-bold text-[10px] border ${
                                                        isLive
                                                            ? 'bg-red-500/15 text-red-400 border-red-500/30 animate-pulse'
                                                            : isDone
                                                            ? 'bg-green-500/15 text-green-400 border-green-500/30'
                                                            : 'bg-yellow-500/15 text-yellow-400 border-yellow-500/30'
                                                    }`}>
                                                        {isLive ? 'LIVE' : isDone ? 'Completed' : 'To Play'}
                                                    </span>
                                                </div>
                                            </div>
                                            <div className="flex items-center justify-between gap-3 text-sm font-bold">
                                                <span className={`truncate ${m.team1?.name === m.myTeamName ? 'text-primary' : 'text-white'}`}>
                                                    {m.team1?.name || 'TBD'}
                                                </span>
                                                <span className="font-mono text-base text-white shrink-0">
                                                    {m.team1?.score ?? 0} – {m.team2?.score ?? 0}
                                                </span>
                                                <span className={`truncate text-right ${m.team2?.name === m.myTeamName ? 'text-primary' : 'text-white'}`}>
                                                    {m.team2?.name || 'TBD'}
                                                </span>
                                            </div>
                                            {isDone && winnerName && (
                                                <div className="mt-2 pt-2 border-t border-white/5 text-[11px] text-green-400 font-semibold">
                                                    Winner: {winnerName}
                                                </div>
                                            )}
                                        </Link>
                                    );
                                })}
                            </div>
                        </div>
                    ) : (
                        <div className="text-xs sm:text-sm text-text-muted bg-background/50 p-3.5 rounded-xl border border-white/5">
                            Your matches will appear here as soon as the academy admin generates the bracket.
                        </div>
                    )}
                </Card>
            )}

            {/* Personal Stats */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <Card className="p-4 sm:p-5">
                    <div className="text-xs text-text-muted uppercase tracking-wider">Matches Played</div>
                    <div className="text-2xl sm:text-3xl font-bold text-white mt-1">
                        {profile?.matchesPlayed ?? 0}
                    </div>
                </Card>
                <Card className="p-4 sm:p-5">
                    <div className="text-xs text-text-muted uppercase tracking-wider">Matches Won</div>
                    <div className="text-2xl sm:text-3xl font-bold text-green-400 mt-1">
                        {profile?.matchesWon ?? 0}
                    </div>
                </Card>
                <Card className="p-4 sm:p-5">
                    <div className="text-xs text-text-muted uppercase tracking-wider">Win Rate</div>
                    <div className="text-2xl sm:text-3xl font-bold text-primary mt-1">
                        {profile?.winRate ?? 0}%
                    </div>
                </Card>
                <Card className="p-4 sm:p-5">
                    <div className="text-xs text-text-muted uppercase tracking-wider">Tournaments</div>
                    <div className="text-2xl sm:text-3xl font-bold text-white mt-1">
                        {registrations.length}
                    </div>
                </Card>
            </div>

            {/* Live Tournaments (View Live Matches, Pools & Brackets) */}
            {liveTournaments.length > 0 && (
                <div className="space-y-4">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <Radio size={20} className="text-red-400 animate-pulse" />
                            <h2 className="text-lg sm:text-xl font-bold text-white">Live Tournaments — Matches, Pools &amp; Brackets</h2>
                        </div>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {liveTournaments.map((t) => (
                            <Card key={t._id} className="p-5 border-green-500/25 flex flex-col justify-between gap-4 hover:border-primary/50 transition-colors">
                                <div className="space-y-2">
                                    <div className="flex items-start justify-between gap-2">
                                        <h3 className="font-bold text-white text-base line-clamp-1">{t.title}</h3>
                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-green-500/15 text-green-400 border border-green-500/30 shrink-0">
                                            Live
                                        </span>
                                    </div>
                                    <div className="space-y-1 text-xs text-text-muted">
                                        <div className="flex items-center gap-1.5">
                                            <Building2 size={13} className="text-primary" />
                                            <span className="truncate">{t.academy?.name || 'Academy Tournament'}</span>
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            <Award size={13} className="text-secondary" />
                                            <span>{t.game} · {t.event || t.format}</span>
                                        </div>
                                    </div>
                                </div>
                                <Link href={`/dashboard/player/${t.slug || t._id}`} className="w-full">
                                    <Button size="sm" className="w-full justify-center">
                                        View Live Matches, Pools &amp; Brackets
                                    </Button>
                                </Link>
                            </Card>
                        ))}
                    </div>
                </div>
            )}

            {/* Upcoming Tournaments Across All Academies */}
            <div className="space-y-4">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <Trophy size={20} className="text-primary" />
                        <h2 className="text-lg sm:text-xl font-bold text-white">Upcoming Tournaments</h2>
                    </div>
                    <Link href="/dashboard/player/tournaments" className="text-xs sm:text-sm text-primary hover:underline flex items-center gap-1">
                        Browse All <ArrowRight size={14} />
                    </Link>
                </div>

                {upcomingTournaments.length === 0 ? (
                    <Card className="p-8 text-center">
                        <p className="text-text-muted text-sm">No upcoming tournaments available right now.</p>
                    </Card>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {upcomingTournaments.slice(0, 6).map((t) => {
                            const isJoined = registeredTournamentIds.has(t._id);
                            const isOpen = t.status === 'Draft';
                            return (
                                <Card key={t._id} className="p-5 flex flex-col justify-between gap-4 hover:border-primary/40 transition-colors">
                                    <div className="space-y-2">
                                        <div className="flex items-start justify-between gap-2">
                                            <h3 className="font-bold text-white text-base line-clamp-1">{t.title}</h3>
                                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium flex-shrink-0 ${
                                                t.status === 'Active'
                                                    ? 'bg-green-500/10 text-green-400'
                                                    : 'bg-blue-500/10 text-blue-400'
                                            }`}>
                                                {isOpen ? 'Open' : t.status}
                                            </span>
                                        </div>

                                        <div className="space-y-1 text-xs text-text-muted">
                                            <div className="flex items-center gap-1.5">
                                                <Building2 size={13} className="text-primary" />
                                                <span className="truncate">{t.academy?.name || 'Academy Tournament'}</span>
                                            </div>
                                            <div className="flex items-center gap-1.5">
                                                <Award size={13} className="text-secondary" />
                                                <span>{t.game} · {t.event || t.format}{t.ageCategory && t.ageCategory !== 'Open Age' ? ` · ${t.ageCategory}` : ''}</span>
                                            </div>
                                            <div className="flex items-center gap-1.5">
                                                <Calendar size={13} />
                                                <span>{t.startDate ? new Date(t.startDate).toLocaleDateString() : 'Date TBA'}</span>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-2 pt-2 border-t border-white/5">
                                        {isJoined ? (
                                            <Link href={`/dashboard/player/${t.slug || t._id}`} className="w-full">
                                                <Button size="sm" variant="secondary" className="w-full justify-center">
                                                    Registered ✓ · View Matches
                                                </Button>
                                            </Link>
                                        ) : isOpen ? (
                                            <>
                                                <Link href={`/tournaments/${t.slug || t._id}/register`} className="flex-1">
                                                    <Button size="sm" className="w-full justify-center">Register</Button>
                                                </Link>
                                                <Link href={`/dashboard/player/${t.slug || t._id}`}>
                                                    <Button size="sm" variant="secondary">Details</Button>
                                                </Link>
                                            </>
                                        ) : (
                                            <Link href={`/dashboard/player/${t.slug || t._id}`} className="w-full">
                                                <Button size="sm" variant="secondary" className="w-full justify-center">
                                                    View Live Matches &amp; Brackets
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

            {/* My Registered Tournaments */}
            <div className="space-y-4">
                <h2 className="text-lg sm:text-xl font-bold text-white">My Registered Tournaments</h2>
                {registrations.length === 0 ? (
                    <Card className="p-8 text-center">
                        <p className="text-text-muted text-sm">You haven&apos;t registered for any tournaments yet.</p>
                    </Card>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {registrations.filter((reg) => reg.tournament).map((reg) => (
                            <Link key={reg._id} href={`/dashboard/player/${reg.tournament.slug || reg.tournament._id}`}>
                                <Card className="p-5 hover:border-primary/50 transition-colors cursor-pointer h-full flex flex-col justify-between gap-3">
                                    <div>
                                        <div className="flex items-start justify-between gap-2 mb-2">
                                            <span className="text-xs text-primary font-semibold uppercase">
                                                {reg.tournament.game}
                                            </span>
                                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium border capitalize ${getStatusColor(reg.status)}`}>
                                                {reg.status}
                                            </span>
                                        </div>
                                        <h3 className="font-bold text-white text-base line-clamp-1">
                                            {reg.tournament.title}
                                        </h3>
                                        <p className="text-xs text-text-muted mt-1">
                                            Team: <span className="text-white font-medium">{reg.teamName}</span>
                                        </p>
                                    </div>
                                    <div className="flex items-center justify-between pt-3 border-t border-white/5 text-xs">
                                        <span className={reg.tournament.status === 'Active' ? 'text-green-400 font-semibold' : 'text-text-muted'}>
                                            {reg.tournament.status === 'Active' ? '● Live Now' : (reg.tournament.status || 'Open')}
                                        </span>
                                        <span className="text-primary font-medium">Matches &amp; Brackets →</span>
                                    </div>
                                </Card>
                            </Link>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
