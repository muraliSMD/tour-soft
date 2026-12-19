"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Plus, Calendar, Trophy, UserCog, Building2, Users, ShieldCheck, ShieldOff, Tv } from 'lucide-react';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import AcademyTenantStatusModal from '@/components/academy/AcademyTenantStatusModal';
import OwnerLivePresenceCards from '@/components/dashboard/OwnerLivePresenceCards';
import useTournamentStore from '@/store/useTournamentStore';
import useMatchStore from '@/store/useMatchStore';
import useAuthStore from '@/store/useAuthStore';
import { dashboardPath } from '@/lib/routes';
import api from '@/lib/axios';
import PlayerDashboardPage from './player/page';

export default function DashboardPage() {
    const { user, activeTenantSlug } = useAuthStore();
    const to = (subpath = '') => dashboardPath(subpath, user, activeTenantSlug);
    const { tournaments, getTournaments } = useTournamentStore();
    const { matches, getMatches, fetchAssignedMatches } = useMatchStore();
    const [academies, setAcademies] = useState([]);
    const [statusModalAcademy, setStatusModalAcademy] = useState(null);
    const [nowTs] = useState(() => Date.now());

    useEffect(() => {
        if (!user) return;
        if (user.role === 'player' || user.role === 'user') return;

        if (user.role === 'referee') {
            fetchAssignedMatches();
        } else if (user.role === 'owner') {
            getTournaments();
        } else {
            getTournaments();
            getMatches();
        }
    }, [getTournaments, getMatches, fetchAssignedMatches, user]);

    useEffect(() => {
        if (user?.role === 'owner' || user?.role === 'admin') {
            const fetchAcademies = async () => {
                try {
                    const response = await api.get('/academies');
                    setAcademies(response.data.data || []);
                } catch (error) {
                    console.error("Failed to fetch academies", error);
                }
            };
            fetchAcademies();
        }
    }, [user]);

    if (user?.role === 'player' || user?.role === 'user') {
        return <PlayerDashboardPage />;
    }

    // Referee View Logic
    const refereeTournaments = [];
    if (user?.role === 'referee' && matches) {
        const map = new Map();
        matches.forEach(m => {
            if (m.tournament && !map.has(m.tournament._id)) {
                map.set(m.tournament._id, m.tournament);
            }
        });
        refereeTournaments.push(...map.values());
    }

    // Derived stats for non-owner/admin fallback view
    const stats = {
        activeTournaments: tournaments ? tournaments.filter(t => t.status === 'Active').length : 0,
        totalMatches: matches ? matches.length : 0,
        recentMatches: matches ? matches.filter(m => (nowTs - new Date(m.createdAt).getTime()) / (1000 * 60 * 60 * 24) <= 7).length : 0,
        completedMatches: matches ? matches.filter(m => m.status === 'completed').length : 0
    };

    const recentMatchesList = matches?.slice(0, 5) || [];

    // --- REFEREE VIEW ---
    if (user?.role === 'referee') {
        return (
            <div className="space-y-8">
                 <div>
                    <h1 className="text-xl sm:text-2xl font-bold text-white">Referee Dashboard</h1>
                    <p className="text-text-muted">Welcome back, {user?.name}. Here are your assigned tournaments.</p>
                </div>
                
                <div>
                     <h2 className="text-lg font-semibold text-white mb-4">Tournaments</h2>
                     <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                        {refereeTournaments.length > 0 ? (
                            refereeTournaments.map(tournament => (
                                <Link key={tournament._id} href={`/dashboard/referee/tournaments/${tournament.slug || tournament._id}`}>
                                    <Card className="group hover:border-primary/30 transition-colors cursor-pointer p-6">
                                        <div className="flex items-center gap-4 mb-4">
                                             <div className="h-12 w-12 rounded-lg bg-surface-highlight flex items-center justify-center font-bold text-xl text-primary">
                                                {tournament.title?.charAt(0) || 'T'}
                                            </div>
                                            <div>
                                                <h3 className="font-semibold text-white group-hover:text-primary transition-colors">
                                                    {tournament.title || 'Unnamed Tournament'}
                                                </h3>
                                                <p className="text-sm text-text-muted">Assigned Matches</p>
                                            </div>
                                        </div>
                                        <div className="flex justify-between items-center border-t border-white/5 pt-4">
                                             <span className="text-sm text-text-muted">
                                                Click to view matches
                                             </span>
                                             <Button size="sm" variant="secondary">View</Button>
                                        </div>
                                    </Card>
                                </Link>
                            ))
                        ) : (
                            <Card className="p-8 text-center col-span-3">
                                <p className="text-text-muted">No tournaments assigned yet.</p>
                            </Card>
                        )}
                     </div>
                </div>
            </div>
        );
    }

    // --- OWNER VIEW (Focused: Add Academies, Assign Academy Admins, View Upcoming Tournaments) ---
    if (user?.role === 'owner') {
        const upcomingTournaments = (tournaments || []).filter((t) => t.status !== 'Completed');

        return (
            <div className="space-y-10">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <h1 className="text-xl sm:text-2xl font-bold text-white">Owner Dashboard</h1>
                        <p className="text-sm text-text-muted">
                            Add academies, assign academy admins, and monitor upcoming tournaments
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2.5 w-full sm:w-auto">
                        <Link href={to('/player/directory')} className="w-full sm:w-auto">
                            <Button variant="secondary" className="w-full sm:w-auto justify-center">
                                <Users className="w-4 h-4 mr-1.5" />
                                Players Directory
                            </Button>
                        </Link>
                        <Link href={to('/users')} className="w-full sm:w-auto">
                            <Button variant="secondary" className="w-full sm:w-auto justify-center">
                                <UserCog className="w-4 h-4 mr-1.5" />
                                Manage Academy Admins
                            </Button>
                        </Link>
                        <Link href="/dashboard/academies/create" className="w-full sm:w-auto">
                            <Button className="w-full sm:w-auto justify-center">+ Create New Academy</Button>
                        </Link>
                    </div>
                </div>

                {/* Live Active Website Visitors & Logged-In Users Cards */}
                <OwnerLivePresenceCards />

                {/* Academies Section */}
                <section className="space-y-4">
                    <div className="flex items-center justify-between">
                        <h2 className="text-lg font-bold text-white flex items-center gap-2">
                            <Building2 className="w-5 h-5 text-primary" />
                            Academies ({academies.length})
                        </h2>
                    </div>

                    {academies.length === 0 ? (
                        <Card className="p-12 text-center">
                            <p className="text-text-muted mb-4">No academies created yet.</p>
                            <Link href="/dashboard/academies/create">
                                <Button>Create Your First Academy</Button>
                            </Link>
                        </Card>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {academies.map((academy) => {
                                const isTenantActive = academy.isActive !== false;
                                return (
                                <Card key={academy._id} className={`p-6 transition-all h-full flex flex-col ${
                                    isTenantActive ? 'hover:border-primary/30' : 'border-red-500/35 bg-red-950/10'
                                }`}>
                                    <div className="flex items-start justify-between gap-2 mb-4">
                                        <div className="flex items-center gap-3 min-w-0">
                                            {academy.logo && academy.logo !== 'no-photo.jpg' ? (
                                                <img src={academy.logo} alt={academy.name} className={`h-14 w-14 rounded-xl object-cover border border-white/10 ${!isTenantActive ? 'opacity-50 grayscale' : ''}`} />
                                            ) : (
                                                <div className="h-14 w-14 rounded-xl bg-surface-highlight flex items-center justify-center text-xl font-bold text-primary border border-white/5">
                                                    {academy.name.charAt(0).toUpperCase()}
                                                </div>
                                            )}
                                            <div className="min-w-0">
                                                <h3 className="text-lg font-bold text-white line-clamp-1">
                                                    {academy.name}
                                                </h3>
                                                <p className="text-xs text-text-muted uppercase tracking-wider">
                                                    {academy.location?.city || 'No Location'}
                                                </p>
                                                {academy.tenantId && (
                                                    <p className="text-[11px] font-mono text-primary/90 truncate mt-0.5">
                                                        {academy.tenantId}
                                                    </p>
                                                )}
                                            </div>
                                        </div>
                                        <span className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                                            isTenantActive
                                                ? 'bg-green-500/15 text-green-400 border-green-500/30'
                                                : 'bg-red-500/15 text-red-400 border-red-500/30'
                                        }`}>
                                            {isTenantActive ? 'Active' : 'Deactivated'}
                                        </span>
                                    </div>
                                    <div className="space-y-2 text-sm text-text-muted flex-1">
                                        <div className="flex items-center gap-2">
                                            <Trophy className="w-4 h-4 text-secondary shrink-0" />
                                            <span>{academy.sports && academy.sports.length > 0 ? academy.sports.join(', ') : 'Badminton'}</span>
                                        </div>
                                        {academy.subscription && (
                                            <div className="text-xs text-text-muted">
                                                Subscription: <span className="text-white font-semibold">{academy.subscription.plan || 'Basic'}</span>{' '}
                                                (<span className="capitalize">{academy.subscription.status || 'trial'}</span>)
                                            </div>
                                        )}
                                    </div>
                                    <div className="mt-6 pt-4 border-t border-white/5 flex flex-wrap items-center justify-between gap-2">
                                        <Link href={`/dashboard/academies/${academy.slug || academy._id}/team`} className="flex-1">
                                            <Button size="sm" variant="secondary" className="w-full">
                                                Manage Admins
                                            </Button>
                                        </Link>
                                        <button
                                            type="button"
                                            onClick={() => setStatusModalAcademy(academy)}
                                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                                                isTenantActive
                                                    ? 'bg-red-500/15 hover:bg-red-500/25 text-red-400 border-red-500/30'
                                                    : 'bg-green-500/15 hover:bg-green-500/25 text-green-400 border-green-500/30'
                                            }`}
                                        >
                                            {isTenantActive ? <ShieldOff className="w-3.5 h-3.5" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                                            {isTenantActive ? 'Deactivate' : 'Activate'}
                                        </button>
                                        <Link href={`/dashboard/academies/${academy.slug || academy._id}`}>
                                            <Button size="sm" variant="ghost">Details &rarr;</Button>
                                        </Link>
                                    </div>
                                </Card>
                                );
                            })}

                            {/* Add New Academy Card */}
                            <Link href="/dashboard/academies/create">
                                <Card className="p-6 h-full flex flex-col items-center justify-center border-dashed border-white/10 hover:border-primary/50 hover:bg-white/5 transition-all cursor-pointer min-h-[200px]">
                                    <div className="h-12 w-12 rounded-full bg-primary/10 flex items-center justify-center text-2xl text-primary mb-3">
                                        <Plus />
                                    </div>
                                    <span className="font-medium text-white">Add New Academy</span>
                                </Card>
                            </Link>
                        </div>
                    )}
                    <AcademyTenantStatusModal
                        academy={statusModalAcademy}
                        onClose={() => setStatusModalAcademy(null)}
                        onUpdated={(updated) => {
                            if (!updated) return;
                            setAcademies((prev) =>
                                prev.map((a) => (a._id === updated._id ? { ...a, ...updated } : a))
                            );
                        }}
                    />
                </section>

                {/* Upcoming Tournaments Section */}
                <section className="space-y-4">
                    <div className="flex items-center justify-between">
                        <h2 className="text-lg font-bold text-white flex items-center gap-2">
                            <Trophy className="w-5 h-5 text-primary" />
                            Upcoming Tournaments ({upcomingTournaments.length})
                        </h2>
                        <Link href={to('/tournaments')}>
                            <Button variant="ghost" size="sm">View All &rarr;</Button>
                        </Link>
                    </div>

                    {upcomingTournaments.length === 0 ? (
                        <Card className="p-8 text-center">
                            <p className="text-sm text-text-muted">No upcoming tournaments posted by academies yet.</p>
                        </Card>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                            {upcomingTournaments.slice(0, 6).map((t) => (
                                <Card key={t._id} className="p-5 flex flex-col justify-between hover:border-primary/40 transition-colors">
                                    <div>
                                        <div className="flex items-center justify-between gap-2 mb-3">
                                            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-secondary/15 text-secondary border border-secondary/30">
                                                {t.game}{t.event ? ` • ${t.event}` : ''}
                                            </span>
                                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                                                t.status === 'Active'
                                                    ? 'bg-green-500/15 text-green-400'
                                                    : 'bg-primary/15 text-primary'
                                            }`}>
                                                {t.status === 'Draft' ? 'Open' : t.status}
                                            </span>
                                        </div>
                                        <h3 className="text-base font-bold text-white mb-2 line-clamp-1">{t.title}</h3>
                                        <div className="space-y-1 text-xs text-text-muted mb-4">
                                            <div className="flex items-center gap-1.5 text-primary/90">
                                                <Building2 className="w-3.5 h-3.5" />
                                                <span>{t.academy?.name || 'Academy'}</span>
                                            </div>
                                            <div className="flex items-center gap-1.5">
                                                <Calendar className="w-3.5 h-3.5" />
                                                <span>
                                                    {t.startDate
                                                        ? new Date(t.startDate).toLocaleDateString('en-IN', {
                                                              day: 'numeric',
                                                              month: 'short',
                                                              year: 'numeric'
                                                          })
                                                        : 'Date TBA'}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                    <Link href={`/tournaments/${t.slug || t._id}`} className="block">
                                        <Button size="sm" variant="secondary" className="w-full">
                                            View Tournament
                                        </Button>
                                    </Link>
                                </Card>
                            ))}
                        </div>
                    )}
                </section>
            </div>
        );
    }

    // --- ADMIN VIEW ---
    if (user?.role === 'admin') {
        return (
            <div className="space-y-8">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                     <div>
                        <h1 className="text-xl sm:text-2xl font-bold text-white">Admin Dashboard</h1>
                        <p className="text-sm text-text-muted">Manage your Academies</p>
                     </div>
                     <Link href={to('/live-tv')} target="_blank" rel="noopener noreferrer">
                        <Button size="sm" className="bg-red-600 hover:bg-red-500 text-white border-0">
                            <Tv className="w-4 h-4 mr-1.5" />
                            Live TV Broadcast
                        </Button>
                     </Link>
                </div>

                {academies.length === 0 ? (
                     <Card className="p-12 text-center">
                        <p className="text-text-muted mb-4">You are not associated with any academies yet.</p>
                    </Card>
                ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {academies.map((academy) => (
                        <Link key={academy._id} href={`/dashboard/academies/${academy.slug || academy._id}`}>
                            <Card className="p-6 hover:border-primary/30 transition-all cursor-pointer group h-full flex flex-col">
                                <div className="flex items-center gap-4 mb-4">
                                    {academy.logo && academy.logo !== 'no-photo.jpg' ? (
                                        <img src={academy.logo} alt={academy.name} className="h-14 w-14 rounded-xl object-cover border border-white/10" />
                                    ) : (
                                        <div className="h-14 w-14 rounded-xl bg-surface-highlight flex items-center justify-center text-xl font-bold text-primary border border-white/5">
                                            {academy.name.charAt(0).toUpperCase()}
                                        </div>
                                    )}
                                    <div>
                                        <h3 className="text-lg font-bold text-white group-hover:text-primary transition-colors line-clamp-1">
                                            {academy.name}
                                        </h3>
                                        <p className="text-xs text-text-muted uppercase tracking-wider">{academy.location?.city || 'No Location'}</p>
                                    </div>
                                </div>
                                <div className="space-y-2 text-sm text-text-muted flex-1">
                                    <div className="flex items-center gap-2">
                                        <span className="w-4 h-4 opacity-50">🏆</span>
                                        {academy.sports && academy.sports.length > 0 ? academy.sports.join(', ') : 'Badminton'}
                                    </div>
                                </div>
                                <div className="mt-6 pt-4 border-t border-white/5 flex justify-between items-center">
                                    <span className="text-xs font-medium text-text-muted group-hover:text-white transition-colors">Manage Academy</span>
                                    <span className="text-primary group-hover:translate-x-1 transition-transform">→</span>
                                </div>
                            </Card>
                        </Link>
                    ))}
                </div>
                )}
            </div>
        );
    }
    return (
        <div className="space-y-8">
            {/* Header / Stats */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-xl sm:text-2xl font-bold text-white">Dashboard</h1>
                    <p className="text-text-muted">
                        Welcome back, {user?.name || 'organizer'}.
                        {user?.role === 'admin' && user?.sports?.length > 0 && (
                            <span> Managing: {user.sports.join(', ')}</span>
                        )}
                    </p>
                </div>
                <Link href="/dashboard/tournaments/create">
                    <Button>+ Create Tournament</Button>
                </Link>
            </div>

            {/* Quick Stats */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-6">
                <Card className="p-4 sm:p-6">
                    <div className="text-text-muted text-xs sm:text-sm font-medium mb-1">Active Tournaments</div>
                    <div className="text-2xl sm:text-3xl font-bold text-white">{stats.activeTournaments}</div>
                </Card>
                <Card className="p-4 sm:p-6">
                    <div className="text-text-muted text-xs sm:text-sm font-medium mb-1">Total Matches</div>
                    <div className="text-2xl sm:text-3xl font-bold text-white">{stats.totalMatches}</div>
                </Card>
                <Card className="p-4 sm:p-6">
                    <div className="text-text-muted text-xs sm:text-sm font-medium mb-1">Recent Matches (7d)</div>
                    <div className="text-2xl sm:text-3xl font-bold text-white">{stats.recentMatches}</div>
                </Card>
                <Card className="p-4 sm:p-6">
                    <div className="text-text-muted text-xs sm:text-sm font-medium mb-1">Completed Matches</div>
                    <div className="text-2xl sm:text-3xl font-bold text-white">{stats.completedMatches}</div>
                </Card>
            </div>

            {/* Recent Matches */}
            {recentMatchesList.length > 0 && (
                <div>
                    <div className="flex items-center justify-between mb-4">
                        <h2 className="text-lg font-semibold text-white">Recent Matches</h2>
                        <Link href="/dashboard/tournaments">
                            <Button variant="ghost" size="sm">View All Tournaments</Button>
                        </Link>
                    </div>
                    
                    <div className="grid gap-4">
                        {recentMatchesList.map((match) => (
                            <Card key={match._id} className="p-4">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div className="flex-1">
                                        <div className="flex items-center gap-4 mb-2">
                                            <span className="text-text-muted text-sm">Match #{match.matchNumber}</span>
                                            <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                                                match.status === 'completed' ? 'bg-green-500/10 text-green-500' :
                                                match.status === 'in-progress' ? 'bg-blue-500/10 text-blue-500' :
                                                'bg-yellow-500/10 text-yellow-500'
                                            }`}>
                                                {match.status}
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-6">
                                            <div className="text-center">
                                                <p className="text-white font-medium">{match.team1.name}</p>
                                                <p className="text-2xl font-bold text-primary">{match.team1.score}</p>
                                            </div>
                                            <span className="text-text-muted">vs</span>
                                            <div className="text-center">
                                                <p className="text-white font-medium">{match.team2.name}</p>
                                                <p className="text-2xl font-bold text-primary">{match.team2.score}</p>
                                            </div>
                                        </div>
                                        {match.winner && (
                                            <p className="text-green-500 text-sm mt-2">
                                                Winner: {match.winner === 'team1' ? match.team1.name : match.team2.name}
                                            </p>
                                        )}
                                    </div>
                                    <div className="text-right">
                                        <p className="text-xs text-text-muted mb-2">Target: {match.targetScore}</p>
                                        {match.referee && (
                                            <p className="text-xs text-text-muted">Ref: {match.referee.name}</p>
                                        )}
                                    </div>
                                </div>
                            </Card>
                        ))}
                    </div>
                </div>
            )}

            {/* Recent Tournaments */}
            <div>
                <div className="flex items-center justify-between mb-4">
                    <h2 className="text-lg font-semibold text-white">Your Tournaments</h2>
                    <Link href="/dashboard/tournaments">
                        <Button variant="ghost" size="sm">View All</Button>
                    </Link>
                </div>
                
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {tournaments && tournaments.length > 0 ? (
                        tournaments.slice(0, 4).map((tournament) => (
                            <Link key={tournament._id} href={`/dashboard/tournaments/${tournament.slug || tournament._id}`}>
                                <Card className="group hover:border-primary/30 transition-colors cursor-pointer">
                                    <div className="flex items-start justify-between mb-4">
                                        <div className="flex items-center gap-4">
                                            <div className="h-12 w-12 rounded-lg bg-surface-highlight flex items-center justify-center font-bold text-xl text-primary">
                                                {tournament.title.charAt(0)}
                                            </div>
                                            <div>
                                                <h3 className="font-semibold text-white group-hover:text-primary transition-colors">
                                                    {tournament.title}
                                                </h3>
                                                <p className="text-sm text-text-muted">{tournament.game}</p>
                                            </div>
                                        </div>
                                        <span className={`px-2 py-1 rounded-full text-xs font-medium border ${
                                            tournament.status === 'Active' ? 'bg-green-500/10 text-green-500 border-green-500/20' :
                                            tournament.status === 'Draft' ? 'bg-yellow-500/10 text-yellow-500 border-yellow-500/20' :
                                            'bg-white/5 text-text-muted border-white/10'
                                        }`}>
                                            {tournament.status}
                                        </span>
                                    </div>
                                    
                                    <div className="grid grid-cols-2 gap-4 my-4">
                                        <div>
                                            <div className="text-xs text-text-muted">Event Type</div>
                                            <div className="font-medium text-white text-sm">
                                                {tournament.event || tournament.format}
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-xs text-text-muted">Max Participants</div>
                                            <div className="font-medium text-white text-sm">{tournament.maxParticipants}</div>
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-between pt-4 border-t border-white/5">
                                        <span className="text-xs text-text-muted">
                                            {tournament.startDate ? new Date(tournament.startDate).toLocaleDateString() : 'Date TBD'}
                                        </span>
                                        <Button size="sm" variant="secondary">Manage</Button>
                                    </div>
                                </Card>
                            </Link>
                        ))
                    ) : (
                        <Card className="p-8 text-center col-span-2">
                            <p className="text-text-muted mb-4">No tournaments yet</p>
                            <Link href="/dashboard/tournaments/create">
                                <Button>Create Your First Tournament</Button> 
                            </Link>
                        </Card>
                    )}
                </div>
            </div>
        </div>
    );
}
