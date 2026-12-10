"use client";

import React, { useEffect, useState, use } from 'react';
import Link from 'next/link';
import { ArrowLeft, Building2, MapPin, Trophy, Award } from 'lucide-react';
import Card from '@/components/ui/Card';
import Loader from '@/components/ui/Loader';
import api from '@/lib/axios';

export default function PlayerPublicProfilePage({ params }) {
    const { id } = use(params);
    const [data, setData] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        const load = async () => {
            try {
                const res = await api.get(`/players/${id}`);
                setData(res.data);
            } catch (err) {
                setError(err.response?.data?.message || 'Failed to load player profile');
            } finally {
                setLoading(false);
            }
        };
        if (id) load();
    }, [id]);

    if (loading) return <Loader text="Loading Player Profile..." />;

    if (error || !data?.profile) {
        return (
            <div className="max-w-3xl mx-auto space-y-4">
                <Link href="/dashboard/player/directory" className="inline-flex items-center gap-2 text-sm text-text-muted hover:text-white">
                    <ArrowLeft size={16} /> Back to Players Directory
                </Link>
                <Card className="p-8 text-center text-red-400">{error || 'Player not found'}</Card>
            </div>
        );
    }

    const { profile, tournaments = [], recentMatches = [] } = data;

    return (
        <div className="max-w-4xl mx-auto space-y-6">
            <Link href="/dashboard/player/directory" className="inline-flex items-center gap-2 text-sm text-text-muted hover:text-white transition-colors">
                <ArrowLeft size={16} /> Back to Players Directory
            </Link>

            {/* Profile Header Card */}
            <Card className="p-6">
                <div className="flex flex-col sm:flex-row sm:items-center gap-5">
                    <div className="w-16 h-16 sm:w-20 sm:h-20 flex-shrink-0 rounded-2xl bg-gradient-to-br from-primary to-secondary flex items-center justify-center text-2xl sm:text-3xl font-bold text-white">
                        {profile.name?.charAt(0).toUpperCase() || 'P'}
                    </div>
                    <div className="flex-1 min-w-0 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className="text-xl sm:text-2xl font-bold text-white">{profile.name}</h1>
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-primary/15 text-primary">
                                {profile.skillLevel || 'Intermediate'}
                            </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm text-text-muted">
                            <span className="inline-flex items-center gap-1.5">
                                <Building2 size={14} className="text-primary" />
                                {profile.academy?.name || 'Independent Player'}
                            </span>
                            {profile.city && (
                                <span className="inline-flex items-center gap-1.5">
                                    <MapPin size={14} />
                                    {profile.city}{profile.state ? `, ${profile.state}` : ''}
                                </span>
                            )}
                            <span className="inline-flex items-center gap-1.5">
                                <Award size={14} className="text-secondary" />
                                {profile.playingHand || 'Right'}-Handed · {profile.preferredCategory || 'Singles'}
                            </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5 pt-1">
                            {(profile.sports || ['Badminton']).map((sport) => (
                                <span key={sport} className="px-2.5 py-0.5 rounded-md bg-white/5 border border-white/10 text-xs text-white">
                                    {sport}
                                </span>
                            ))}
                        </div>
                        {profile.bio && (
                            <p className="text-sm text-text-muted pt-2">{profile.bio}</p>
                        )}
                    </div>
                </div>
            </Card>

            {/* Stats Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                <Card className="p-4 text-center">
                    <div className="text-xs text-text-muted uppercase">Matches Played</div>
                    <div className="text-2xl sm:text-3xl font-bold text-white mt-1">{profile.matchesPlayed}</div>
                </Card>
                <Card className="p-4 text-center">
                    <div className="text-xs text-text-muted uppercase">Matches Won</div>
                    <div className="text-2xl sm:text-3xl font-bold text-green-400 mt-1">{profile.matchesWon}</div>
                </Card>
                <Card className="p-4 text-center">
                    <div className="text-xs text-text-muted uppercase">Matches Lost</div>
                    <div className="text-2xl sm:text-3xl font-bold text-red-400 mt-1">{profile.matchesLost}</div>
                </Card>
                <Card className="p-4 text-center">
                    <div className="text-xs text-text-muted uppercase">Win Rate</div>
                    <div className="text-2xl sm:text-3xl font-bold text-primary mt-1">{profile.winRate}%</div>
                </Card>
            </div>

            {/* Recent Matches */}
            <Card className="p-5 sm:p-6">
                <div className="flex items-center gap-2 mb-4">
                    <Trophy size={18} className="text-primary" />
                    <h2 className="text-lg font-semibold text-white">Recent Matches</h2>
                </div>
                {recentMatches.length === 0 ? (
                    <p className="text-sm text-text-muted">No completed matches recorded yet.</p>
                ) : (
                    <div className="space-y-3">
                        {recentMatches.map((m) => (
                            <div key={m._id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg bg-background border border-white/5">
                                <div>
                                    <div className="text-sm font-medium text-white">
                                        {m.team1?.name} <span className="text-primary font-bold">{m.team1?.score}</span>
                                        {' - '}
                                        <span className="text-primary font-bold">{m.team2?.score}</span> {m.team2?.name}
                                    </div>
                                    <div className="text-xs text-text-muted">{m.tournament?.title || 'Tournament'}</div>
                                </div>
                                <span className={`self-start sm:self-auto px-2.5 py-0.5 rounded-full text-xs font-medium uppercase ${
                                    m.result === 'won' ? 'bg-green-500/10 text-green-400' :
                                    m.result === 'lost' ? 'bg-red-500/10 text-red-400' :
                                    'bg-yellow-500/10 text-yellow-400'
                                }`}>
                                    {m.result}
                                </span>
                            </div>
                        ))}
                    </div>
                )}
            </Card>

            {/* Tournaments History */}
            <Card className="p-5 sm:p-6">
                <h2 className="text-lg font-semibold text-white mb-4">Tournaments ({tournaments.length})</h2>
                {tournaments.length === 0 ? (
                    <p className="text-sm text-text-muted">No tournament registrations yet.</p>
                ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {tournaments.map((reg) => (
                            <div key={reg._id} className="p-3.5 rounded-lg bg-background border border-white/5">
                                <div className="font-semibold text-white text-sm">{reg.tournament?.title || 'Tournament'}</div>
                                <div className="text-xs text-text-muted mt-1">
                                    {reg.tournament?.game} · Team: {reg.teamName}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </Card>
        </div>
    );
}
