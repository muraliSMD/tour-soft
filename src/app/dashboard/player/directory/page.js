"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Search, Trophy, Building2, UserCircle, ArrowRight, Mail } from 'lucide-react';
import Card from '@/components/ui/Card';
import Loader from '@/components/ui/Loader';
import api from '@/lib/axios';
import useAuthStore from '@/store/useAuthStore';

export default function PlayersDirectoryPage() {
    const { user } = useAuthStore();
    const isSuperAdmin = user?.role === 'owner';
    const [players, setPlayers] = useState([]);
    const [academies, setAcademies] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [selectedAcademy, setSelectedAcademy] = useState('');
    const [selectedSport, setSelectedSport] = useState('');
    const [error, setError] = useState('');

    useEffect(() => {
        const loadDirectory = async () => {
            try {
                const [playersRes, academiesRes] = await Promise.all([
                    api.get('/players'),
                    api.get('/academies?public=true')
                ]);
                setPlayers(playersRes.data?.data || []);
                setAcademies(academiesRes.data?.data || []);
            } catch (err) {
                setError(err.response?.data?.message || 'Failed to load players directory');
            } finally {
                setLoading(false);
            }
        };
        loadDirectory();
    }, []);

    // Collect distinct sports across players
    const availableSports = Array.from(
        new Set(players.flatMap(p => p.sports || []))
    ).sort();

    const filteredPlayers = players.filter((p) => {
        if (selectedAcademy && p.academy?._id !== selectedAcademy) return false;
        if (selectedSport && !(p.sports || []).includes(selectedSport)) return false;
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return (
            p.name?.toLowerCase().includes(q) ||
            (isSuperAdmin && p.email?.toLowerCase().includes(q)) ||
            p.city?.toLowerCase().includes(q) ||
            p.academy?.name?.toLowerCase().includes(q) ||
            p.sports?.some(s => s.toLowerCase().includes(q))
        );
    });

    if (loading) return <Loader text="Loading All-Academy Players..." />;

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h1 className="text-xl sm:text-2xl font-bold text-white">All-Academy Players Directory</h1>
                    <p className="text-sm text-text-muted mt-1">
                        Competitive players across all academies with sports and match records (excludes training students).
                    </p>
                </div>
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-surface border border-white/10 text-xs text-text-muted self-start sm:self-auto">
                    <Trophy size={14} className="text-primary" />
                    <span><strong className="text-white">{filteredPlayers.length}</strong> Players</span>
                </div>
            </div>

            {error && (
                <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                    {error}
                </div>
            )}

            {/* Search & Filters */}
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-surface border border-white/5 rounded-xl p-3 sm:p-4">
                <div className="relative md:col-span-2">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                    <input
                        type="text"
                        placeholder={isSuperAdmin ? "Search by player, email, academy, sport, or city..." : "Search by player, academy, sport, or city..."}
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="w-full bg-background border border-white/10 rounded-lg pl-10 pr-4 py-2 text-sm text-white focus:outline-none focus:border-primary/50"
                    />
                </div>
                <select
                    value={selectedAcademy}
                    onChange={(e) => setSelectedAcademy(e.target.value)}
                    className="w-full bg-background border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-primary/50"
                >
                    <option value="">All Academies</option>
                    {academies.map((a) => (
                        <option key={a._id} value={a._id}>{a.name}</option>
                    ))}
                </select>
                <select
                    value={selectedSport}
                    onChange={(e) => setSelectedSport(e.target.value)}
                    className="w-full bg-background border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-primary/50"
                >
                    <option value="">All Sports</option>
                    {availableSports.map((sport) => (
                        <option key={sport} value={sport}>{sport}</option>
                    ))}
                </select>
            </div>

            {/* Mobile Card View */}
            <div className="grid grid-cols-1 gap-3 md:hidden">
                {filteredPlayers.length === 0 ? (
                    <Card className="p-8 text-center text-text-muted text-sm">
                        No players match your filter.
                    </Card>
                ) : (
                    filteredPlayers.map((player) => (
                        <Link key={player._id} href={`/dashboard/player/profile/${player.slug || player._id}`}>
                            <Card className="p-4 space-y-3 hover:border-primary/40 transition-colors">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <span className={`px-2 py-0.5 rounded-md text-xs font-extrabold shrink-0 ${
                                            player.rank === 1 ? 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/40' :
                                            player.rank === 2 ? 'bg-slate-400/20 text-slate-300 border border-slate-400/40' :
                                            player.rank === 3 ? 'bg-amber-700/25 text-amber-400 border border-amber-600/40' :
                                            'bg-white/5 text-text-muted border border-white/10'
                                        }`}>
                                            #{player.rank || '—'}
                                        </span>
                                        <div className="w-10 h-10 flex-shrink-0 rounded-full bg-gradient-to-br from-primary/30 to-secondary/30 flex items-center justify-center text-white font-bold">
                                            {player.name?.charAt(0).toUpperCase() || 'P'}
                                        </div>
                                        <div className="min-w-0">
                                            <div className="font-semibold text-white truncate">{player.name}</div>
                                            {isSuperAdmin && player.email && (
                                                <div className="text-xs text-primary/90 flex items-center gap-1 truncate">
                                                    <Mail size={11} className="shrink-0" />
                                                    <span className="truncate">{player.email}</span>
                                                </div>
                                            )}
                                            <div className="text-xs text-text-muted flex items-center gap-1 truncate">
                                                <Building2 size={12} />
                                                {player.academy?.name || player.academyName || 'Independent'}
                                            </div>
                                        </div>
                                    </div>
                                    <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-primary/15 text-primary flex-shrink-0">
                                        {(player.rankingPoints || 0).toLocaleString()} pts
                                    </span>
                                </div>

                                <div className="flex flex-wrap gap-1.5">
                                    {(player.sports || ['Badminton']).map((s) => (
                                        <span key={s} className="px-2 py-0.5 rounded bg-white/5 text-xs text-white">
                                            {s}
                                        </span>
                                    ))}
                                </div>

                                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/5 text-center">
                                    <div>
                                        <div className="text-[11px] text-text-muted">Played</div>
                                        <div className="text-sm font-bold text-white">{player.matchesPlayed}</div>
                                    </div>
                                    <div>
                                        <div className="text-[11px] text-text-muted">Won</div>
                                        <div className="text-sm font-bold text-green-400">{player.matchesWon}</div>
                                    </div>
                                    <div>
                                        <div className="text-[11px] text-text-muted">Win Rate</div>
                                        <div className="text-sm font-bold text-primary">{player.winRate}%</div>
                                    </div>
                                </div>
                            </Card>
                        </Link>
                    ))
                )}
            </div>

            {/* Desktop Single Unified Table */}
            <div className="hidden md:block bg-surface border border-white/5 rounded-xl overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-white/5 bg-white/5 text-xs font-semibold text-text-muted uppercase tracking-wider">
                                <th className="p-4 text-center w-20">Rank</th>
                                <th className="p-4">Player</th>
                                {isSuperAdmin && <th className="p-4">Email</th>}
                                <th className="p-4">Academy</th>
                                <th className="p-4 text-center">Points</th>
                                <th className="p-4 text-center">Played</th>
                                <th className="p-4 text-center">Won</th>
                                <th className="p-4 text-center">Win Rate</th>
                                <th className="p-4 text-right">Profile</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                            {filteredPlayers.length === 0 ? (
                                <tr>
                                    <td colSpan={isSuperAdmin ? 9 : 8} className="p-8 text-center text-text-muted">
                                        No players found.
                                    </td>
                                </tr>
                            ) : (
                                filteredPlayers.map((player) => (
                                    <tr key={player._id} className="hover:bg-white/5 transition-colors">
                                        <td className="p-4 text-center">
                                            <span className={`inline-flex items-center justify-center min-w-[36px] px-2 py-1 rounded-md text-xs font-extrabold ${
                                                player.rank === 1 ? 'bg-yellow-500/20 text-yellow-400 border border-yellow-500/40' :
                                                player.rank === 2 ? 'bg-slate-400/20 text-slate-300 border border-slate-400/40' :
                                                player.rank === 3 ? 'bg-amber-700/25 text-amber-400 border border-amber-600/40' :
                                                'bg-white/5 text-text-muted border border-white/10'
                                            }`}>
                                                #{player.rank || '—'}
                                            </span>
                                        </td>
                                        <td className="p-4">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div className="w-10 h-10 flex-shrink-0 rounded-full bg-gradient-to-br from-primary/30 to-secondary/30 flex items-center justify-center text-white font-bold">
                                                    {player.name?.charAt(0).toUpperCase() || 'P'}
                                                </div>
                                                <div className="min-w-0">
                                                    <Link
                                                        href={`/dashboard/player/profile/${player.slug || player._id}`}
                                                        className="font-semibold text-white hover:text-primary transition-colors block truncate"
                                                    >
                                                        {player.name}
                                                    </Link>
                                                    <span className="text-xs text-text-muted truncate block">
                                                        {player.skillLevel || 'Intermediate'}{player.city ? ` · ${player.city}` : ''}
                                                    </span>
                                                </div>
                                            </div>
                                        </td>
                                        {isSuperAdmin && (
                                            <td className="p-4">
                                                {player.email ? (
                                                    <span className="inline-flex items-center gap-1.5 text-sm text-text-muted">
                                                        <Mail size={13} className="text-primary shrink-0" />
                                                        <span className="truncate max-w-[220px]">{player.email}</span>
                                                    </span>
                                                ) : (
                                                    <span className="text-xs text-text-muted italic">—</span>
                                                )}
                                            </td>
                                        )}
                                        <td className="p-4">
                                            <div className="text-sm text-white font-medium">
                                                {player.academy?.name || player.academyName || <span className="text-text-muted italic">Independent</span>}
                                            </div>
                                            {player.academy?.location?.city && (
                                                <div className="text-xs text-text-muted">{player.academy.location.city}</div>
                                            )}
                                        </td>
                                        <td className="p-4 text-center">
                                            <span className="font-mono font-bold text-primary text-sm">
                                                {(player.rankingPoints || 0).toLocaleString()}
                                            </span>
                                            <span className="block text-[10px] text-text-muted">pts</span>
                                        </td>
                                        <td className="p-4 text-center font-semibold text-white">
                                            {player.matchesPlayed}
                                        </td>
                                        <td className="p-4 text-center font-semibold text-green-400">
                                            {player.matchesWon}
                                        </td>
                                        <td className="p-4 text-center">
                                            <div className="inline-flex flex-col items-center gap-1 min-w-[60px]">
                                                <span className="text-xs font-semibold text-primary">{player.winRate}%</span>
                                                <div className="w-16 h-1.5 bg-white/10 rounded-full overflow-hidden">
                                                    <div
                                                        className="h-full bg-gradient-to-r from-primary to-secondary"
                                                        style={{ width: `${player.winRate}%` }}
                                                    />
                                                </div>
                                            </div>
                                        </td>
                                        <td className="p-4 text-right whitespace-nowrap">
                                            <Link
                                                href={`/dashboard/player/profile/${player.slug || player._id}`}
                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/5 text-white hover:bg-primary/20 hover:text-primary transition-colors"
                                            >
                                                <UserCircle size={14} />
                                                View
                                                <ArrowRight size={12} />
                                            </Link>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
