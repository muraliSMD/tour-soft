"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Search, Trophy, Calendar, Building2, Award } from 'lucide-react';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Loader from '@/components/ui/Loader';
import api from '@/lib/axios';

export default function PlayerExploreTournamentsPage() {
    const [tournaments, setTournaments] = useState([]);
    const [registrations, setRegistrations] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');

    useEffect(() => {
        const load = async () => {
            try {
                const [tourRes, regRes] = await Promise.all([
                    api.get('/tournaments'),
                    api.get('/player/registrations')
                ]);
                setTournaments(Array.isArray(tourRes.data) ? tourRes.data : []);
                setRegistrations(Array.isArray(regRes.data) ? regRes.data : []);
            } catch (err) {
                console.error('Failed to load tournaments', err);
            } finally {
                setLoading(false);
            }
        };
        load();
    }, []);

    const registeredIds = new Set(registrations.map(r => r.tournament?._id).filter(Boolean));

    const filtered = tournaments.filter((t) => {
        if (statusFilter === 'upcoming' && t.status === 'Completed') return false;
        if (statusFilter === 'active' && t.status !== 'Active') return false;
        if (statusFilter === 'completed' && t.status !== 'Completed') return false;
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return (
            t.title?.toLowerCase().includes(q) ||
            t.game?.toLowerCase().includes(q) ||
            t.format?.toLowerCase().includes(q) ||
            t.academy?.name?.toLowerCase().includes(q)
        );
    });

    if (loading) return <Loader text="Loading Tournaments..." />;

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h1 className="text-xl sm:text-2xl font-bold text-white">Explore Tournaments</h1>
                    <p className="text-sm text-text-muted mt-1">
                        Browse upcoming and live tournaments across all academies and register your team.
                    </p>
                </div>
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-surface border border-white/10 text-xs text-text-muted self-start sm:self-auto">
                    <Trophy size={14} className="text-primary" />
                    <span><strong className="text-white">{filtered.length}</strong> Tournaments</span>
                </div>
            </div>

            {/* Search & Status Filter */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-surface border border-white/5 rounded-xl p-3 sm:p-4">
                <div className="relative md:col-span-2">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                    <input
                        type="text"
                        placeholder="Search by tournament name, academy, or sport..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="w-full bg-background border border-white/10 rounded-lg pl-10 pr-4 py-2 text-sm text-white focus:outline-none focus:border-primary/50"
                    />
                </div>
                <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="w-full bg-background border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-primary/50"
                >
                    <option value="all">All Tournaments</option>
                    <option value="upcoming">Open & Active</option>
                    <option value="active">Live / Active Only</option>
                    <option value="completed">Completed</option>
                </select>
            </div>

            {/* Tournament Cards */}
            {filtered.length === 0 ? (
                <Card className="p-10 text-center text-text-muted text-sm">
                    No tournaments match your filter.
                </Card>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filtered.map((t) => {
                        const isJoined = registeredIds.has(t._id);
                        return (
                            <Card key={t._id} className="p-5 flex flex-col justify-between gap-4 hover:border-primary/40 transition-colors">
                                <div className="space-y-2.5">
                                    <div className="flex items-start justify-between gap-2">
                                        <h3 className="font-bold text-white text-base line-clamp-1">{t.title}</h3>
                                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium flex-shrink-0 ${
                                            t.status === 'Active' ? 'bg-green-500/10 text-green-400' :
                                            t.status === 'Completed' ? 'bg-white/10 text-text-muted' :
                                            'bg-blue-500/10 text-blue-400'
                                        }`}>
                                            {t.status === 'Draft' ? 'Open' : t.status}
                                        </span>
                                    </div>

                                    <div className="space-y-1.5 text-xs text-text-muted">
                                        <div className="flex items-center gap-1.5">
                                            <Building2 size={13} className="text-primary flex-shrink-0" />
                                            <span className="truncate">{t.academy?.name || 'Academy Tournament'}</span>
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            <Award size={13} className="text-secondary flex-shrink-0" />
                                            <span>{t.game} · {t.event || t.format}{t.ageCategory && t.ageCategory !== 'Open Age' ? ` · ${t.ageCategory}` : ''}</span>
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            <Calendar size={13} className="flex-shrink-0" />
                                            <span>{t.startDate ? new Date(t.startDate).toLocaleDateString() : 'Date TBA'}</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="flex items-center gap-2 pt-3 border-t border-white/5">
                                    <Link href={`/dashboard/player/${t.slug || t._id}`} className="flex-1">
                                        <Button variant="secondary" size="sm" className="w-full justify-center">
                                            Details
                                        </Button>
                                    </Link>
                                    {isJoined ? (
                                        <Link href={`/dashboard/player/${t.slug || t._id}`} className="flex-1">
                                            <Button size="sm" variant="ghost" className="w-full justify-center text-green-400">
                                                Registered ✓
                                            </Button>
                                        </Link>
                                    ) : t.status === 'Draft' ? (
                                        <Link href={`/dashboard/tournaments/${t.slug || t._id}/register`} className="flex-1">
                                            <Button size="sm" className="w-full justify-center">
                                                Register
                                            </Button>
                                        </Link>
                                    ) : t.status === 'Active' ? (
                                        <Link href={`/dashboard/player/${t.slug || t._id}`} className="flex-1">
                                            <Button size="sm" className="w-full justify-center">
                                                Live Matches
                                            </Button>
                                        </Link>
                                    ) : (
                                        <span className="flex-1 text-center text-xs text-text-muted">Ended</span>
                                    )}
                                </div>
                            </Card>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
