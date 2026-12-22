"use client";

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { Plus, Search, Users, Trophy, CheckCircle, XCircle, DollarSign, X } from 'lucide-react';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import Loader from '@/components/ui/Loader';
import ViewModeToggle from '@/components/ui/ViewModeToggle';
import api from '@/lib/axios';
import { popup } from '@/store/usePopupStore';

export default function TeamsPage() {
    const [teams, setTeams] = useState([]);
    const [tournaments, setTournaments] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [selectedTournament, setSelectedTournament] = useState('');
    const [isAddOpen, setIsAddOpen] = useState(false);
    const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');

    const [newTeam, setNewTeam] = useState({
        tournamentId: '',
        teamName: '',
        city: '',
        paymentAmount: 0,
        member1Name: '',
        member1Phone: '',
        member2Name: '',
        member2Phone: ''
    });

    const loadData = async () => {
        setLoading(true);
        try {
            const [teamsRes, tourRes] = await Promise.all([
                api.get('/teams'),
                api.get('/tournaments')
            ]);
            setTeams(Array.isArray(teamsRes.data) ? teamsRes.data : []);
            const tourList = Array.isArray(tourRes.data) ? tourRes.data : [];
            setTournaments(tourList);
            if (tourList.length > 0 && !newTeam.tournamentId) {
                setNewTeam(prev => ({ ...prev, tournamentId: tourList[0]._id }));
            }
        } catch (err) {
            setError(err.response?.data?.message || 'Failed to load teams');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, []);

    const handleApprove = async (id) => {
        try {
            const res = await api.put(`/registrations/${id}/approve`);
            setTeams(prev => prev.map(t => t._id === id ? { ...t, status: res.data.status } : t));
            popup.success('Team approved successfully!', 'Approved');
        } catch (err) {
            popup.error(err.response?.data?.message || 'Failed to approve team');
        }
    };

    const handleReject = async (id) => {
        try {
            const res = await api.put(`/registrations/${id}/reject`);
            setTeams(prev => prev.map(t => t._id === id ? { ...t, status: res.data.status } : t));
            popup.info('Team registration rejected.', 'Rejected');
        } catch (err) {
            popup.error(err.response?.data?.message || 'Failed to reject team');
        }
    };

    const handleMarkPaid = async (id) => {
        try {
            const res = await api.put(`/registrations/${id}/mark-paid`, { notes: 'Marked paid from Teams page' });
            setTeams(prev => prev.map(t => t._id === id ? { ...t, paymentStatus: res.data.paymentStatus } : t));
            popup.success('Registration marked as paid!', 'Payment Recorded');
        } catch (err) {
            popup.error(err.response?.data?.message || 'Failed to mark paid');
        }
    };

    const handleAddTeam = async (e) => {
        e.preventDefault();
        if (!newTeam.tournamentId || !newTeam.teamName.trim() || !newTeam.member1Name.trim()) {
            popup.warning('Please select a tournament, team name, and at least one player.', 'Missing Information');
            return;
        }
        setSubmitting(true);
        try {
            const teamMembers = [{ name: newTeam.member1Name.trim(), phone: newTeam.member1Phone.trim() }];
            if (newTeam.member2Name.trim()) {
                teamMembers.push({ name: newTeam.member2Name.trim(), phone: newTeam.member2Phone.trim() });
            }

            await api.post(`/tournaments/${newTeam.tournamentId}/manual-register`, {
                teamName: newTeam.teamName.trim(),
                city: newTeam.city.trim(),
                paymentAmount: Number(newTeam.paymentAmount) || 0,
                teamMembers
            });

            setIsAddOpen(false);
            setNewTeam({
                tournamentId: tournaments[0]?._id || '',
                teamName: '',
                city: '',
                paymentAmount: 0,
                member1Name: '',
                member1Phone: '',
                member2Name: '',
                member2Phone: ''
            });
            await loadData();
            popup.success('Team added successfully!', 'Team Added');
        } catch (err) {
            popup.error(err.response?.data?.message || 'Failed to add team');
        } finally {
            setSubmitting(false);
        }
    };

    const filteredTeams = teams.filter((team) => {
        if (selectedTournament && team.tournament?._id !== selectedTournament) return false;
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return (
            team.teamName?.toLowerCase().includes(q) ||
            team.city?.toLowerCase().includes(q) ||
            team.tournament?.title?.toLowerCase().includes(q) ||
            team.teamMembers?.some(m => m.name?.toLowerCase().includes(q))
        );
    });

    if (loading) return <Loader fullScreen text="Loading Teams..." />;

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-xl sm:text-2xl font-bold text-white">Teams & Registrations</h1>
                    <p className="text-sm text-text-muted">Manage registered teams across your academy&apos;s tournaments.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                    <ViewModeToggle value={viewMode} onChange={setViewMode} />
                    <Button onClick={() => setIsAddOpen(true)} className="w-full sm:w-auto flex items-center justify-center gap-2">
                        <Plus size={18} />
                        Add Team
                    </Button>
                </div>
            </div>

            {error && (
                <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                    {error}
                </div>
            )}

            {/* Filters */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-surface border border-white/5 rounded-xl p-3 sm:p-4">
                <div className="relative md:col-span-2">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                    <input
                        type="text"
                        placeholder="Search by team, player, city, or tournament..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="w-full bg-background border border-white/10 rounded-lg pl-10 pr-4 py-2 text-sm text-white focus:outline-none focus:border-primary/50"
                    />
                </div>
                <select
                    value={selectedTournament}
                    onChange={(e) => setSelectedTournament(e.target.value)}
                    className="w-full bg-background border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-primary/50"
                >
                    <option value="">All Tournaments</option>
                    {tournaments.map(t => (
                        <option key={t._id} value={t._id}>{t.title}</option>
                    ))}
                </select>
            </div>

            {/* Teams List */}
            {filteredTeams.length === 0 ? (
                <Card className="p-12 text-center flex flex-col items-center justify-center border-dashed border-white/10 bg-transparent">
                    <div className="w-16 h-16 bg-surface-highlight rounded-full flex items-center justify-center mb-4 text-text-muted">
                        <Users size={28} />
                    </div>
                    <h3 className="text-xl font-medium text-white mb-2">No Teams Found</h3>
                    <p className="text-text-muted mb-6 text-sm">
                        Teams will appear here once they register for your tournaments or you add them manually.
                    </p>
                    {tournaments.length > 0 && (
                        <Button onClick={() => setIsAddOpen(true)}>+ Add First Team</Button>
                    )}
                </Card>
            ) : viewMode === 'list' ? (
                <Card className="p-0 overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-white/5 text-text-muted text-xs uppercase font-semibold">
                                <tr>
                                    <th className="px-4 py-3.5">Team &amp; Tournament</th>
                                    <th className="px-4 py-3.5">Players</th>
                                    <th className="px-4 py-3.5">City &amp; Fee</th>
                                    <th className="px-4 py-3.5">Status</th>
                                    <th className="px-4 py-3.5 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5">
                                {filteredTeams.map((team) => (
                                    <tr key={team._id} className="hover:bg-white/[0.02] transition-colors">
                                        <td className="px-4 py-3.5">
                                            <div className="font-bold text-white">{team.teamName}</div>
                                            {team.tournament ? (
                                                <Link
                                                    href={`/dashboard/tournaments/${team.tournament.slug || team.tournament._id}`}
                                                    className="inline-flex items-center gap-1 text-xs text-primary hover:underline mt-0.5"
                                                >
                                                    <Trophy size={12} />
                                                    {team.tournament.title}
                                                </Link>
                                            ) : (
                                                <span className="text-xs text-text-muted">Unknown Tournament</span>
                                            )}
                                        </td>
                                        <td className="px-4 py-3.5 text-xs text-text-muted">
                                            {team.teamMembers?.map((m) => `${m.name}${m.phone ? ` (${m.phone})` : ''}`).join(', ')}
                                        </td>
                                        <td className="px-4 py-3.5 text-xs text-text-muted">
                                            {team.city ? `${team.city} · ` : ''}₹{team.paymentAmount || 0}
                                        </td>
                                        <td className="px-4 py-3.5">
                                            <div className="flex flex-wrap gap-1.5">
                                                <span className={`px-2 py-0.5 rounded-full text-xs font-medium capitalize ${
                                                    team.status === 'approved' ? 'bg-green-500/10 text-green-400' :
                                                    team.status === 'rejected' ? 'bg-red-500/10 text-red-400' :
                                                    'bg-yellow-500/10 text-yellow-400'
                                                }`}>
                                                    {team.status}
                                                </span>
                                                <span className={`px-2 py-0.5 rounded-full text-xs font-medium capitalize ${
                                                    team.paymentStatus === 'completed' ? 'bg-blue-500/10 text-blue-400' :
                                                    'bg-white/5 text-text-muted'
                                                }`}>
                                                    {team.paymentStatus === 'completed' ? 'Paid' : 'Unpaid'}
                                                </span>
                                            </div>
                                        </td>
                                        <td className="px-4 py-3.5">
                                            <div className="flex items-center justify-end gap-1.5">
                                                {team.status !== 'approved' && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleApprove(team._id)}
                                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium bg-green-500/10 text-green-400 hover:bg-green-500/20 cursor-pointer"
                                                    >
                                                        <CheckCircle size={13} /> Approve
                                                    </button>
                                                )}
                                                {team.status === 'pending' && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleReject(team._id)}
                                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium bg-red-500/10 text-red-400 hover:bg-red-500/20 cursor-pointer"
                                                    >
                                                        <XCircle size={13} /> Reject
                                                    </button>
                                                )}
                                                {team.paymentStatus !== 'completed' && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleMarkPaid(team._id)}
                                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium bg-blue-500/10 text-blue-400 hover:bg-blue-500/20 cursor-pointer"
                                                    >
                                                        <DollarSign size={13} /> Paid
                                                    </button>
                                                )}
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </Card>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {filteredTeams.map((team) => (
                        <Card key={team._id} className="p-5 flex flex-col justify-between gap-4">
                            <div className="space-y-3">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <h3 className="text-lg font-bold text-white truncate">{team.teamName}</h3>
                                        {team.tournament ? (
                                            <Link
                                                href={`/dashboard/tournaments/${team.tournament.slug || team.tournament._id}`}
                                                className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline mt-0.5"
                                            >
                                                <Trophy size={13} />
                                                {team.tournament.title}
                                            </Link>
                                        ) : (
                                            <span className="text-xs text-text-muted">Unknown Tournament</span>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-1.5 flex-shrink-0">
                                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium capitalize ${
                                            team.status === 'approved' ? 'bg-green-500/10 text-green-400' :
                                            team.status === 'rejected' ? 'bg-red-500/10 text-red-400' :
                                            'bg-yellow-500/10 text-yellow-400'
                                        }`}>
                                            {team.status}
                                        </span>
                                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium capitalize ${
                                            team.paymentStatus === 'completed' ? 'bg-blue-500/10 text-blue-400' :
                                            'bg-white/5 text-text-muted'
                                        }`}>
                                            {team.paymentStatus === 'completed' ? 'Paid' : 'Unpaid'}
                                        </span>
                                    </div>
                                </div>

                                <div className="space-y-1">
                                    <div className="text-xs text-text-muted uppercase tracking-wider">Players</div>
                                    <div className="flex flex-wrap gap-2">
                                        {team.teamMembers?.map((m, idx) => (
                                            <span key={idx} className="px-2.5 py-1 rounded-md bg-background border border-white/5 text-xs text-white">
                                                {m.name}{m.phone ? ` · ${m.phone}` : ''}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/5">
                                <span className="text-xs text-text-muted">
                                    {team.city ? `${team.city} · ` : ''}Fee: ₹{team.paymentAmount || 0}
                                </span>
                                <div className="flex items-center gap-2">
                                    {team.status !== 'approved' && (
                                        <button
                                            onClick={() => handleApprove(team._id)}
                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-green-500/10 text-green-400 hover:bg-green-500/20"
                                        >
                                            <CheckCircle size={14} /> Approve
                                        </button>
                                    )}
                                    {team.status === 'pending' && (
                                        <button
                                            onClick={() => handleReject(team._id)}
                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-red-500/10 text-red-400 hover:bg-red-500/20"
                                        >
                                            <XCircle size={14} /> Reject
                                        </button>
                                    )}
                                    {team.paymentStatus !== 'completed' && (
                                        <button
                                            onClick={() => handleMarkPaid(team._id)}
                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium bg-blue-500/10 text-blue-400 hover:bg-blue-500/20"
                                        >
                                            <DollarSign size={14} /> Mark Paid
                                        </button>
                                    )}
                                </div>
                            </div>
                        </Card>
                    ))}
                </div>
            )}

            {/* Add Team Modal */}
            {isAddOpen && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm"
                    onClick={(e) => { if (e.target === e.currentTarget) setIsAddOpen(false); }}
                >
                    <div className="bg-surface border border-white/10 rounded-xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
                        <div className="flex items-center justify-between px-5 py-4 border-b border-white/5 flex-shrink-0">
                            <h2 className="text-lg font-bold text-white">Add Team to Tournament</h2>
                            <button onClick={() => setIsAddOpen(false)} className="text-text-muted hover:text-white">
                                <X size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleAddTeam} className="flex flex-col flex-1 min-h-0">
                            <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
                                <div>
                                    <label className="block text-sm font-medium text-text-muted mb-1">Tournament</label>
                                    <select
                                        value={newTeam.tournamentId}
                                        onChange={(e) => setNewTeam({ ...newTeam, tournamentId: e.target.value })}
                                        className="w-full bg-background border border-white/10 rounded-lg px-3 py-2 text-white"
                                        required
                                    >
                                        <option value="">Select Tournament</option>
                                        {tournaments.map(t => (
                                            <option key={t._id} value={t._id}>{t.title}</option>
                                        ))}
                                    </select>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-text-muted mb-1">Team Name</label>
                                        <input
                                            type="text"
                                            value={newTeam.teamName}
                                            onChange={(e) => setNewTeam({ ...newTeam, teamName: e.target.value })}
                                            placeholder="Smashers"
                                            className="w-full bg-background border border-white/10 rounded-lg px-3 py-2 text-white"
                                            required
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-text-muted mb-1">City</label>
                                        <input
                                            type="text"
                                            value={newTeam.city}
                                            onChange={(e) => setNewTeam({ ...newTeam, city: e.target.value })}
                                            placeholder="Bangalore"
                                            className="w-full bg-background border border-white/10 rounded-lg px-3 py-2 text-white"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-text-muted mb-1">Player 1 Name</label>
                                        <input
                                            type="text"
                                            value={newTeam.member1Name}
                                            onChange={(e) => setNewTeam({ ...newTeam, member1Name: e.target.value })}
                                            className="w-full bg-background border border-white/10 rounded-lg px-3 py-2 text-white"
                                            required
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-text-muted mb-1">Player 1 Phone</label>
                                        <input
                                            type="tel"
                                            value={newTeam.member1Phone}
                                            onChange={(e) => setNewTeam({ ...newTeam, member1Phone: e.target.value })}
                                            className="w-full bg-background border border-white/10 rounded-lg px-3 py-2 text-white"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-text-muted mb-1">Player 2 Name (Optional)</label>
                                        <input
                                            type="text"
                                            value={newTeam.member2Name}
                                            onChange={(e) => setNewTeam({ ...newTeam, member2Name: e.target.value })}
                                            className="w-full bg-background border border-white/10 rounded-lg px-3 py-2 text-white"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-text-muted mb-1">Player 2 Phone</label>
                                        <input
                                            type="tel"
                                            value={newTeam.member2Phone}
                                            onChange={(e) => setNewTeam({ ...newTeam, member2Phone: e.target.value })}
                                            className="w-full bg-background border border-white/10 rounded-lg px-3 py-2 text-white"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-sm font-medium text-text-muted mb-1">Entry Fee (₹)</label>
                                    <input
                                        type="number"
                                        min="0"
                                        value={newTeam.paymentAmount}
                                        onChange={(e) => setNewTeam({ ...newTeam, paymentAmount: e.target.value })}
                                        className="w-full bg-background border border-white/10 rounded-lg px-3 py-2 text-white"
                                    />
                                </div>
                            </div>

                            <div className="flex items-center justify-end gap-3 px-5 py-4 border-t border-white/10 bg-surface flex-shrink-0">
                                <Button type="button" variant="secondary" onClick={() => setIsAddOpen(false)}>
                                    Cancel
                                </Button>
                                <Button type="submit" disabled={submitting}>
                                    {submitting ? 'Adding...' : 'Add Team'}
                                </Button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
