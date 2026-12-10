"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Trophy, Users, UserCircle, Calendar, Building2, Award, ArrowRight } from 'lucide-react';
import Card from '@/components/ui/Card';
import Loader from '@/components/ui/Loader';
import Button from '@/components/ui/Button';
import api from '@/lib/axios';
import useAuthStore from '@/store/useAuthStore';

export default function PlayerDashboardPage() {
    const { user } = useAuthStore();
    const [profile, setProfile] = useState(null);
    const [registrations, setRegistrations] = useState([]);
    const [upcomingTournaments, setUpcomingTournaments] = useState([]);
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        const loadDashboard = async () => {
            try {
                const [meRes, regRes, tourRes] = await Promise.all([
                    api.get('/players/me'),
                    api.get('/player/registrations'),
                    api.get('/tournaments')
                ]);

                setProfile(meRes.data?.profile || null);
                setRegistrations(Array.isArray(regRes.data) ? regRes.data : []);

                const allTours = Array.isArray(tourRes.data) ? tourRes.data : [];
                const upcoming = allTours.filter(t => t.status !== 'Completed');
                setUpcomingTournaments(upcoming);
            } catch (error) {
                console.error("Failed to load player dashboard", error);
            } finally {
                setIsLoading(false);
            }
        };
        loadDashboard();
    }, []);

    const registeredTournamentIds = new Set(
        registrations.map(r => r.tournament?._id).filter(Boolean)
    );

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
                        Discover upcoming tournaments, track your match stats, and explore players across academies.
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
                                                {t.status === 'Draft' ? 'Open' : t.status}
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
                                            <div className="flex items-center gap-1.5">
                                                <Calendar size={13} />
                                                <span>{t.startDate ? new Date(t.startDate).toLocaleDateString() : 'Date TBA'}</span>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-2 pt-3 border-t border-white/5">
                                        <Link href={`/dashboard/player/${t._id}`} className="flex-1">
                                            <Button variant="secondary" size="sm" className="w-full justify-center">
                                                Details
                                            </Button>
                                        </Link>
                                        {isJoined ? (
                                            <Link href={`/dashboard/player/${t._id}`} className="flex-1">
                                                <Button size="sm" variant="ghost" className="w-full justify-center text-green-400">
                                                    Registered ✓
                                                </Button>
                                            </Link>
                                        ) : (
                                            <Link href={`/dashboard/tournaments/${t._id}/register`} className="flex-1">
                                                <Button size="sm" className="w-full justify-center">
                                                    Register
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
                        <p className="text-text-muted mb-4 text-sm">You haven&apos;t registered for any tournaments yet.</p>
                        <Link href="/dashboard/player/tournaments">
                            <Button>Explore Tournaments</Button>
                        </Link>
                    </Card>
                ) : (
                    <div className="grid gap-4">
                        {registrations.map((reg) => (
                            <Link key={reg._id} href={`/dashboard/player/${reg.tournament?._id}`}>
                                <Card className="p-5 hover:border-primary/50 transition-all cursor-pointer group">
                                    <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
                                        <div>
                                            <h3 className="text-lg font-bold text-white group-hover:text-primary transition-colors">
                                                {reg.tournament?.title || 'Unknown Tournament'}
                                            </h3>
                                            <div className="flex flex-wrap gap-2 text-xs text-text-muted mt-1">
                                                <span>{reg.tournament?.game}</span>
                                                <span>•</span>
                                                <span>{reg.tournament?.startDate ? new Date(reg.tournament.startDate).toLocaleDateString() : 'Date TBA'}</span>
                                                <span>•</span>
                                                <span>Team: <strong className="text-white">{reg.teamName}</strong></span>
                                            </div>
                                        </div>

                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className={`px-2.5 py-1 rounded-full text-xs font-medium border ${getStatusColor(reg.status)}`}>
                                                {reg.status.toUpperCase()}
                                            </span>
                                            <span className={`px-2.5 py-1 rounded-full text-xs font-medium border ${
                                                reg.paymentStatus === 'completed'
                                                    ? 'text-green-400 bg-green-500/10 border-green-500/20'
                                                    : 'text-orange-400 bg-orange-500/10 border-orange-500/20'
                                            }`}>
                                                {reg.paymentStatus === 'completed' ? 'PAID' : `FEE PENDING (₹${reg.paymentAmount || 0})`}
                                            </span>
                                        </div>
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
