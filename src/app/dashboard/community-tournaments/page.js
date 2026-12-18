"use client";

import React, { useEffect, useState } from 'react';
import { Search, Building2, Calendar, Award, Users, Share2 } from 'lucide-react';
import Card from '@/components/ui/Card';
import Loader from '@/components/ui/Loader';
import { ShareRegistrationCard } from '@/components/tournament/ShareRegistrationWidget';
import api from '@/lib/axios';

export default function CommunityTournamentsPage() {
    const [tournaments, setTournaments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [error, setError] = useState('');

    useEffect(() => {
        const load = async () => {
            try {
                const res = await api.get('/tournaments/community');
                setTournaments(res.data?.data || []);
            } catch (err) {
                setError(err.response?.data?.message || 'Failed to load partner tournaments');
            } finally {
                setLoading(false);
            }
        };
        load();
    }, []);

    const filtered = tournaments.filter((t) => {
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return (
            t.title?.toLowerCase().includes(q) ||
            t.game?.toLowerCase().includes(q) ||
            t.event?.toLowerCase().includes(q) ||
            t.academy?.name?.toLowerCase().includes(q) ||
            t.academy?.location?.city?.toLowerCase().includes(q)
        );
    });

    if (loading) return <Loader text="Loading Partner Academy Tournaments..." />;

    return (
        <div className="space-y-6">
            <div>
                <div className="flex items-center gap-2">
                    <Share2 size={20} className="text-primary" />
                    <h1 className="text-xl sm:text-2xl font-bold text-white">Partner Academy Tournaments</h1>
                </div>
                <p className="text-sm text-text-muted mt-1">
                    Tournaments hosted by other academies. Share their registration links directly with your players so they can sign up.
                </p>
            </div>

            {error && (
                <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                    {error}
                </div>
            )}

            <div className="bg-surface border border-white/5 rounded-xl p-3 sm:p-4">
                <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                    <input
                        type="text"
                        placeholder="Search by tournament, hosting academy, sport, or city..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="w-full bg-background border border-white/10 rounded-lg pl-10 pr-4 py-2 text-sm text-white focus:outline-none focus:border-primary/50"
                    />
                </div>
            </div>

            {filtered.length === 0 ? (
                <Card className="p-10 text-center text-text-muted text-sm">
                    No open tournaments from other academies right now.
                </Card>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    {filtered.map((t) => (
                        <Card key={t._id} className="p-5 flex flex-col justify-between gap-5">
                            <div className="space-y-3">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary mb-1">
                                            <Building2 size={13} />
                                            {t.academy?.name || 'Partner Academy'}
                                            {t.academy?.location?.city ? ` · ${t.academy.location.city}` : ''}
                                        </span>
                                        <h3 className="text-lg font-bold text-white truncate">{t.title}</h3>
                                    </div>
                                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium flex-shrink-0 ${
                                        t.status === 'Active'
                                            ? 'bg-green-500/10 text-green-400'
                                            : 'bg-blue-500/10 text-blue-400'
                                    }`}>
                                        {t.status === 'Draft' ? 'Open' : t.status}
                                    </span>
                                </div>

                                <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs text-text-muted">
                                    <span className="inline-flex items-center gap-1.5">
                                        <Award size={13} className="text-secondary" />
                                        {t.game} · {t.event || t.format}
                                    </span>
                                    <span className="inline-flex items-center gap-1.5">
                                        <Calendar size={13} />
                                        {t.startDate ? new Date(t.startDate).toLocaleDateString() : 'Date TBA'}
                                    </span>
                                    <span className="inline-flex items-center gap-1.5">
                                        <Users size={13} />
                                        {t.registeredCount} / {t.maxParticipants || 16} Teams
                                    </span>
                                </div>
                            </div>

                            <div className="pt-4 border-t border-white/5">
                                <div className="text-xs font-medium text-text-muted mb-2">
                                    Share Registration Link with Your Players
                                </div>
                                <ShareRegistrationCard tournamentId={t.slug || t._id} tournament={t} />
                            </div>
                        </Card>
                    ))}
                </div>
            )}
        </div>
    );
}
