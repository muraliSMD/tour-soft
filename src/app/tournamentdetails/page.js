"use client";

import React, { useEffect, useState, useMemo } from 'react';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import Card from '@/components/ui/Card';
import Link from 'next/link';
import Button from '@/components/ui/Button';
import Breadcrumbs from '@/components/ui/Breadcrumbs';
import { Trophy, Calendar, Users, Building2, Search, UserPlus, RefreshCw, MapPin } from 'lucide-react';

const STATUS_FILTERS = [
    { id: 'all', label: 'All Tournaments' },
    { id: 'Draft', label: 'Open for Registration' },
    { id: 'Active', label: 'Live' },
    { id: 'Completed', label: 'Completed' }
];

export default function TournamentDetailsPage() {
    const [tournaments, setTournaments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');

    const fetchTournaments = async (silent = false) => {
        if (!silent) setLoading(true);
        setError('');
        try {
            const res = await fetch('/api/public/tournaments', { cache: 'no-store' });
            if (!res.ok) {
                throw new Error('Failed to load tournaments');
            }
            const data = await res.json();
            setTournaments(Array.isArray(data) ? data : []);
        } catch (err) {
            console.error('Failed to fetch tournaments', err);
            if (!silent) setError('Could not load tournaments right now. Please try again.');
        } finally {
            if (!silent) setLoading(false);
        }
    };

    useEffect(() => {
        fetchTournaments(false);

        let eventSource = null;
        if (typeof window !== 'undefined' && typeof EventSource !== 'undefined') {
            eventSource = new EventSource('/api/public/live/stream');
            eventSource.onmessage = (event) => {
                try {
                    const data = JSON.parse(event.data);
                    if (data.type && data.type !== 'connected') {
                        fetchTournaments(true);
                    }
                } catch {
                    fetchTournaments(true);
                }
            };
        }

        const handleVisibility = () => {
            if (document.visibilityState === 'visible') {
                fetchTournaments(true);
            }
        };
        document.addEventListener('visibilitychange', handleVisibility);

        return () => {
            if (eventSource) eventSource.close();
            document.removeEventListener('visibilitychange', handleVisibility);
        };
    }, []);

    const filteredTournaments = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        return tournaments.filter((t) => {
            if (statusFilter !== 'all' && t.status !== statusFilter) {
                return false;
            }
            if (!q) return true;
            return (
                (t.title || '').toLowerCase().includes(q) ||
                (t.academy?.name || '').toLowerCase().includes(q) ||
                (t.game || '').toLowerCase().includes(q) ||
                (t.event || '').toLowerCase().includes(q)
            );
        });
    }, [tournaments, searchTerm, statusFilter]);

    return (
        <div className="min-h-screen bg-background flex flex-col">
            <Navbar />
            <main className="flex-1 pt-24 pb-16 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full">
                <Breadcrumbs
                    items={[
                        { label: 'Home', href: '/' },
                        { label: 'Tournaments' }
                    ]}
                />

                <div className="flex flex-col md:flex-row justify-between md:items-end mt-4 mb-8 gap-4">
                    <div>
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/15 border border-primary/35 text-primary text-xs font-semibold uppercase tracking-wider mb-3">
                            <Trophy className="w-3.5 h-3.5" />
                            Academy Tournaments
                        </div>
                        <h1 className="text-3xl sm:text-4xl font-extrabold text-white">
                            Upcoming Tournaments
                        </h1>
                        <p className="text-text-muted mt-2 text-sm sm:text-base">
                            Browse tournaments hosted by academies and register directly as a player.
                        </p>
                    </div>

                    <div className="flex items-center gap-2 w-full md:w-auto">
                        <div className="relative flex-1 md:w-72">
                            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                                type="text"
                                placeholder="Search title, academy, sport..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full bg-surface border border-white/10 rounded-xl pl-10 pr-4 py-2.5 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-primary/60"
                            />
                        </div>
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={fetchTournaments}
                            disabled={loading}
                            aria-label="Refresh tournaments"
                        >
                            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                        </Button>
                    </div>
                </div>

                {/* Status Filter Pills */}
                <div className="flex flex-wrap gap-2 mb-8">
                    {STATUS_FILTERS.map((f) => {
                        const active = statusFilter === f.id;
                        return (
                            <button
                                key={f.id}
                                type="button"
                                onClick={() => setStatusFilter(f.id)}
                                className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                                    active
                                        ? 'bg-primary text-[#171717] shadow-lg shadow-primary/20'
                                        : 'bg-surface text-gray-300 border border-white/10 hover:border-secondary/50 hover:text-white'
                                }`}
                            >
                                {f.label}
                            </button>
                        );
                    })}
                </div>

                {loading ? (
                    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {Array.from({ length: 6 }).map((_, idx) => (
                            <div
                                key={idx}
                                className="rounded-2xl bg-surface border border-white/10 p-6 animate-pulse space-y-4"
                            >
                                <div className="h-5 w-24 bg-white/10 rounded-full" />
                                <div className="h-6 w-3/4 bg-white/10 rounded" />
                                <div className="h-4 w-1/2 bg-white/5 rounded" />
                                <div className="h-10 w-full bg-white/10 rounded-xl" />
                            </div>
                        ))}
                    </div>
                ) : error ? (
                    <Card className="p-8 text-center max-w-md mx-auto">
                        <p className="text-red-400 text-sm mb-4">{error}</p>
                        <Button size="sm" onClick={fetchTournaments}>
                            Try Again
                        </Button>
                    </Card>
                ) : filteredTournaments.length === 0 ? (
                    <Card className="p-10 text-center">
                        <Trophy className="w-10 h-10 text-secondary mx-auto mb-3" />
                        <h2 className="text-lg font-bold text-white mb-1">No tournaments found</h2>
                        <p className="text-sm text-text-muted">
                            Try clearing your search or switching status filters.
                        </p>
                    </Card>
                ) : (
                    <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {filteredTournaments.map((tournament) => {
                            const isOpen = tournament.status === 'Draft';
                            const isFull =
                                tournament.maxParticipants > 0 &&
                                (tournament.registeredCount || 0) >= tournament.maxParticipants;

                            return (
                                <Card
                                    key={tournament._id}
                                    className="p-6 flex flex-col justify-between group hover:border-primary/50 transition-colors"
                                >
                                    <div>
                                        <div className="flex justify-between items-start gap-2 mb-4">
                                            <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-secondary/15 text-secondary border border-secondary/30">
                                                {tournament.game}
                                                {tournament.event ? ` • ${tournament.event}` : ''}
                                                {tournament.ageCategory && tournament.ageCategory !== 'Open Age' ? ` • ${tournament.ageCategory}` : ''}
                                            </span>
                                            <span
                                                className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wide shrink-0 ${
                                                    tournament.status === 'Active'
                                                        ? 'bg-green-500/15 text-green-400 border border-green-500/30'
                                                        : tournament.status === 'Completed'
                                                        ? 'bg-blue-500/15 text-blue-400 border border-blue-500/30'
                                                        : 'bg-primary/15 text-primary border border-primary/35'
                                                }`}
                                            >
                                                {isOpen ? 'Open' : tournament.status}
                                            </span>
                                        </div>

                                        <h3 className="text-xl font-bold text-white mb-3 group-hover:text-primary transition-colors">
                                            {tournament.title}
                                        </h3>

                                        <div className="space-y-2 text-sm text-text-muted mb-6">
                                            <div className="flex items-center gap-2 text-primary">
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
                                                <Users className="w-4 h-4 shrink-0" />
                                                <span>
                                                    {tournament.registeredCount || 0} / {tournament.maxParticipants || 16} Registered
                                                    {tournament.format ? ` • ${tournament.format}` : ''}
                                                </span>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex flex-col sm:flex-row gap-2.5 pt-3 border-t border-white/10">
                                        {isOpen && !isFull ? (
                                            <>
                                                <Link href={`/tournaments/${tournament.slug || tournament._id}/register`} className="flex-1">
                                                    <Button className="w-full" size="sm">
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
                                                <Button variant="secondary" className="w-full" size="sm">
                                                    {isFull && isOpen
                                                        ? 'Slots Full • View Details'
                                                        : 'View Live Scores & Results'}
                                                </Button>
                                            </Link>
                                        )}
                                    </div>
                                </Card>
                            );
                        })}
                    </div>
                )}
            </main>
            <Footer />
        </div>
    );
}
