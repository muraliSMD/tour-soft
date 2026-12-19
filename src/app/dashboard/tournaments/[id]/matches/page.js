"use client";

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import useMatchStore from '@/store/useMatchStore';
import useAuthStore from '@/store/useAuthStore';
import { dashboardPath } from '@/lib/routes';
import Link from 'next/link';
import DeleteConfirmationModal from '@/components/ui/DeleteConfirmationModal';
import { popup } from '@/store/usePopupStore';
import { Tv } from 'lucide-react';

export default function TournamentMatchesPage() {
    const params = useParams();
    const { user, activeTenantSlug } = useAuthStore();
    const to = (subpath) => dashboardPath(subpath, user, activeTenantSlug);
    const { matches, getTournamentMatches, createMatch, assignReferee, deleteMatch, updateMatchStatus, isLoading } = useMatchStore();
    const [showCreateForm, setShowCreateForm] = useState(false);
    const [formData, setFormData] = useState({
        matchNumber: 1,
        courtNumber: 1,
        team1: '',
        team2: '',
        targetScore: 20
    });
    
    const [deleteModal, setDeleteModal] = useState({ isOpen: false, id: null });

    const [referees, setReferees] = useState([]);
    const [registeredTeams, setRegisteredTeams] = useState([]);
    const [academyCourts, setAcademyCourts] = useState(4);
    const [creatingMatch, setCreatingMatch] = useState(false);

    useEffect(() => {
        const fetchData = async () => {
            if (params.id) {
                getTournamentMatches(params.id);
                
                try {
                    if (user?.role === 'owner' || user?.role === 'admin') {
                        const { default: api } = await import('@/lib/axios');

                        // Fetch Registrations (Approved Teams only) for manual match creation
                        const regResponse = await api.get(`/tournaments/${params.id}/registrations`);
                        const regs = Array.isArray(regResponse.data) ? regResponse.data : [];
                        setRegisteredTeams(regs.filter(r => r.status === 'approved'));

                        // Fetch Referees
                        const userResponse = await api.get('/users');
                        const refs = (Array.isArray(userResponse.data) ? userResponse.data : []).filter(u => u.role === 'referee');
                        setReferees(refs);

                        // Fetch Academy Court Count
                        const acadResponse = await api.get('/academies');
                        const acadList = acadResponse.data?.data || [];
                        if (acadList.length > 0 && acadList[0]?.numberOfCourts) {
                            setAcademyCourts(Math.max(1, Number(acadList[0].numberOfCourts) || 2));
                        }
                    }
                } catch (error) {
                    console.error("Failed to fetch data", error);
                }
            }
        };
        
        fetchData();
    }, [params.id, getTournamentMatches, user]);

    const canManageMatches = user?.role === 'owner' || user?.role === 'admin';
    const isReferee = user?.role === 'referee';

    const canCreateMatch =
        registeredTeams.length >= 2 &&
        Boolean(formData.team1) &&
        Boolean(formData.team2) &&
        formData.team1 !== formData.team2 &&
        Number(formData.matchNumber) >= 1 &&
        Number(formData.targetScore) >= 1;

    const handleCreateMatch = async (e) => {
        e.preventDefault();
        if (!canCreateMatch || creatingMatch) return;
        setCreatingMatch(true);
        try {
            await createMatch({
                tournament: params.id,
                ...formData,
                matchNumber: Number(formData.matchNumber),
                courtNumber: Number(formData.courtNumber) || 1,
                targetScore: Number(formData.targetScore)
            });
            setShowCreateForm(false);
            setFormData({ matchNumber: matches.length + 2, courtNumber: ((matches.length + 1) % academyCourts) + 1, team1: '', team2: '', targetScore: 20 });
        } catch (error) {
            console.error('Error creating match:', error);
            popup.error(error.response?.data?.message || 'Failed to create match');
        } finally {
            setCreatingMatch(false);
        }
    };

    const handleAssignReferee = async (matchId, refereeId) => {
        try {
            await assignReferee(matchId, refereeId);
        } catch (error) {
            console.error('Error assigning referee:', error);
        }
    };

    const handleDeleteClick = (matchId) => {
        setDeleteModal({ isOpen: true, id: matchId });
    };

    const confirmDelete = async () => {
        if (!deleteModal.id) return;
        try {
            await deleteMatch(deleteModal.id);
            setDeleteModal({ isOpen: false, id: null });
        } catch (error) {
            console.error('Error deleting match:', error);
            popup.error(error.response?.data?.message || 'Failed to delete match');
        }
    };

    const handleUpdateStatus = async (matchId, status) => {
        try {
            await updateMatchStatus(matchId, status);
        } catch (error) {
            console.error('Error updating status:', error);
        }
    };

    const handleAssignCourt = async (matchId, courtNumber) => {
        try {
            const { default: api } = await import('@/lib/axios');
            await api.put(`/matches/${matchId}`, { courtNumber: courtNumber ? Number(courtNumber) : null });
            getTournamentMatches(params.id);
        } catch (error) {
            console.error('Error assigning court:', error);
            popup.error(error.response?.data?.message || 'Failed to update court');
        }
    };

    const courtOptions = Array.from({ length: Math.max(1, academyCourts) }, (_, idx) => idx + 1);

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h2 className="text-2xl font-bold text-white">Matches</h2>
                    <p className="text-text-muted">Manage tournament matches</p>
                </div>
                <div className="flex flex-wrap items-center gap-2.5">
                    <Link href={to(`/live-tv?tournament=${encodeURIComponent(params.id)}`)} target="_blank" rel="noopener noreferrer">
                        <Button variant="secondary" size="sm">
                            <Tv className="w-4 h-4 mr-1.5 text-red-400" />
                            Live TV Broadcast
                        </Button>
                    </Link>
                    {canManageMatches && (
                        <Button
                            onClick={() => setShowCreateForm(!showCreateForm)}
                            disabled={!showCreateForm && registeredTeams.length < 2}
                            title={registeredTeams.length < 2 ? 'Add and approve at least 2 teams before creating a match' : ''}
                        >
                            {showCreateForm ? 'Cancel' : '+ Create Match'}
                        </Button>
                    )}
                </div>
            </div>

            <DeleteConfirmationModal
                isOpen={deleteModal.isOpen}
                onClose={() => setDeleteModal({ ...deleteModal, isOpen: false })}
                onConfirm={confirmDelete}
                title="Delete Match"
                message="Are you sure you want to delete this match? This action cannot be undone."
            />

            {showCreateForm && canManageMatches && (
                <Card className="p-6">
                    <h3 className="text-lg font-semibold text-white mb-4">Create New Match</h3>
                    <form onSubmit={handleCreateMatch} className="space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-text-muted mb-1.5">Match Number</label>
                                <input
                                    type="number"
                                    min={1}
                                    value={formData.matchNumber}
                                    onChange={(e) => setFormData({ ...formData, matchNumber: e.target.value })}
                                    className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2.5 text-white"
                                    required
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-text-muted mb-1.5">Target Score</label>
                                <input
                                    type="number"
                                    min={1}
                                    value={formData.targetScore}
                                    onChange={(e) => setFormData({ ...formData, targetScore: e.target.value })}
                                    className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2.5 text-white"
                                    required
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-text-muted mb-1.5">Round Name</label>
                                <input
                                    type="text"
                                    value={formData.group || ''}
                                    onChange={(e) => setFormData({ ...formData, group: e.target.value })}
                                    className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2.5 text-white"
                                    placeholder="e.g. Semi-Final, Final, Group A"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-text-muted mb-1.5">Playing Court</label>
                                <select
                                    value={formData.courtNumber || 1}
                                    onChange={(e) => setFormData({ ...formData, courtNumber: Number(e.target.value) })}
                                    className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2.5 text-white focus:outline-none focus:border-primary"
                                >
                                    {courtOptions.map((c) => (
                                        <option key={c} value={c}>Court {c}</option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-text-muted mb-1.5">Team 1</label>
                                <select
                                    value={formData.team1}
                                    onChange={(e) => setFormData({ ...formData, team1: e.target.value })}
                                    className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2.5 text-white focus:outline-none focus:border-primary"
                                    required
                                >
                                    <option value="">Select Team 1</option>
                                    {registeredTeams.map((reg) => (
                                        <option key={reg._id} value={reg.teamName}>
                                            {reg.teamName}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-text-muted mb-1.5">Team 2</label>
                                <select
                                    value={formData.team2}
                                    onChange={(e) => setFormData({ ...formData, team2: e.target.value })}
                                    className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2.5 text-white focus:outline-none focus:border-primary"
                                    required
                                >
                                    <option value="">Select Team 2</option>
                                    {registeredTeams.map((reg) => (
                                        <option key={reg._id} value={reg.teamName}>
                                            {reg.teamName}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>
                        <Button type="submit" disabled={!canCreateMatch || creatingMatch}>
                            {creatingMatch ? 'Creating...' : 'Create Match'}
                        </Button>
                    </form>
                </Card>
            )}

            <div className="grid gap-4">
                {isLoading && <div className="text-white text-center py-10">Loading matches...</div>}
                {!isLoading && matches.length === 0 && (
                    <Card className="p-8 text-center">
                        <p className="text-text-muted">No matches created yet</p>
                    </Card>
                )}
                {matches.map((match) => (
                    <Card key={match._id} className="p-6">
                        <div className="flex justify-between items-start mb-4">
                            <div>
                                <div className="flex flex-wrap items-center gap-2 mb-2">
                                    <h3 className="text-lg font-semibold text-white">
                                        Match #{match.matchNumber} {match.group ? `- ${match.group}` : ''}
                                    </h3>
                                    {match.courtNumber && (
                                        <span className="px-2.5 py-0.5 rounded-full bg-primary/15 text-primary border border-primary/35 text-xs font-bold uppercase tracking-wider">
                                            Court {match.courtNumber}
                                        </span>
                                    )}
                                </div>
                                <div className="flex gap-8 text-sm">
                                    <div>
                                        <p className="text-text-muted">Team 1</p>
                                        <p className="text-white font-medium">{match.team1.name}</p>
                                        <p className="text-primary text-xl font-bold">{match.team1.score}</p>
                                    </div>
                                    <div className="flex items-center">
                                        <span className="text-text-muted">vs</span>
                                    </div>
                                    <div>
                                        <p className="text-text-muted">Team 2</p>
                                        <p className="text-white font-medium">{match.team2.name}</p>
                                        <p className="text-primary text-xl font-bold">{match.team2.score}</p>
                                    </div>
                                </div>
                            </div>
                            <div className="text-right flex flex-col items-end gap-2">
                                {canManageMatches || isReferee ? (
                                    <select
                                        value={match.status}
                                        onChange={(e) => handleUpdateStatus(match._id, e.target.value)}
                                        className={`px-3 py-1 rounded text-xs font-medium border focus:outline-none cursor-pointer ${
                                            match.status === 'completed' ? 'bg-green-500/10 text-green-500 border-green-500/20' :
                                            match.status === 'in-progress' ? 'bg-blue-500/10 text-blue-500 border-blue-500/20' :
                                            'bg-yellow-500/10 text-yellow-500 border-yellow-500/20'
                                        }`}
                                    >
                                        <option value="pending" className="bg-surface text-yellow-500">Pending</option>
                                        <option value="in-progress" className="bg-surface text-blue-500">In Progress</option>
                                        <option value="completed" className="bg-surface text-green-500">Completed</option>
                                    </select>
                                ) : (
                                    <span className={`px-3 py-1 rounded-full text-xs font-medium ${
                                        match.status === 'completed' ? 'bg-green-500/10 text-green-500' :
                                        match.status === 'in-progress' ? 'bg-blue-500/10 text-blue-500' :
                                        'bg-yellow-500/10 text-yellow-500'
                                    }`}>
                                        {match.status}
                                    </span>
                                )}
                                
                                {match.winner && (
                                    <p className="text-green-500 text-sm mt-2">
                                        Winner: {match.winner === 'team1' ? match.team1.name : match.team2.name}
                                    </p>
                                )}
                            </div>
                        </div>
                        
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-white/5 pt-4">
                            <div className="text-xs sm:text-sm text-text-muted flex flex-wrap items-center gap-3 sm:gap-4">
                                <div className="flex items-center gap-2">
                                    <span>Court:</span>
                                    {canManageMatches ? (
                                        <select
                                            value={match.courtNumber || ''}
                                            onChange={(e) => handleAssignCourt(match._id, e.target.value)}
                                            className="bg-surface border border-white/10 rounded px-2 py-1 text-white text-xs focus:outline-none focus:border-primary"
                                        >
                                            <option value="">Unassigned</option>
                                            {Array.from(
                                                new Set([...courtOptions, ...(match.courtNumber ? [match.courtNumber] : [])])
                                            ).sort((a, b) => a - b).map((c) => (
                                                <option key={c} value={c}>Court {c}</option>
                                            ))}
                                        </select>
                                    ) : (
                                        <span className="text-primary font-semibold">
                                            {match.courtNumber ? `Court ${match.courtNumber}` : 'TBD'}
                                        </span>
                                    )}
                                </div>
                                <div className="flex items-center gap-2">
                                    <span>Referee:</span>
                                    {canManageMatches ? (
                                        <select
                                            value={match.referee?._id || ''}
                                            onChange={(e) => handleAssignReferee(match._id, e.target.value)}
                                            className="bg-surface border border-white/10 rounded px-2 py-1 text-white text-xs focus:outline-none focus:border-primary"
                                        >
                                            <option value="">Select Referee</option>
                                            {referees.map(ref => (
                                                <option key={ref._id} value={ref._id}>
                                                    {ref.name}
                                                </option>
                                            ))}
                                        </select>
                                    ) : (
                                        <span>{match.referee?.name || 'Not assigned'}</span>
                                    )}
                                </div>
                                <p>Target: {match.targetScore} pts</p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {canManageMatches && (
                                    <Button size="sm" variant="danger" onClick={() => handleDeleteClick(match._id)}>
                                        Delete
                                    </Button>
                                )}
                                {match.referee && match.referee._id === user?._id && (
                                    <Link href={`/dashboard/matches/${match._id}/score`}>
                                        <Button size="sm">Score Match</Button>
                                    </Link>
                                )}
                                <Link href={`/dashboard/tournaments/${params.id}/matches/${match._id}`}>
                                    <Button variant="secondary" size="sm">View Details</Button>
                                </Link>
                            </div>
                        </div>
                    </Card>
                ))}
            </div>
        </div>
    );
}
