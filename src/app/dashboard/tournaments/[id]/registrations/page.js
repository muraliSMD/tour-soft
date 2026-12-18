"use client";

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import DeleteConfirmationModal from '@/components/ui/DeleteConfirmationModal';
import ViewModeToggle from '@/components/ui/ViewModeToggle';
import { popup } from '@/store/usePopupStore';
import { ShareRegistrationButton } from '@/components/tournament/ShareRegistrationWidget';
import useRegistrationStore from '@/store/useRegistrationStore';
import useTournamentStore from '@/store/useTournamentStore';
import useAuthStore from '@/store/useAuthStore';

export default function RegistrationsManagementPage() {
    const params = useParams();
    const { user } = useAuthStore();
    const { activeTournament } = useTournamentStore();
    const { 
        registrations, 
        getTournamentRegistrations, 
        approveRegistration,
        rejectRegistration,
        deleteRegistration,
        markAsPaid,
        isLoading 
    } = useRegistrationStore();

    const [paymentNotes, setPaymentNotes] = useState({});
    const [selectedReg, setSelectedReg] = useState(null);
    const [rejectModal, setRejectModal] = useState({ isOpen: false, id: null, name: '' });
    const [deleteModal, setDeleteModal] = useState({ isOpen: false, id: null, name: '' });
    const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'

    useEffect(() => {
        if (params.id) {
            getTournamentRegistrations(params.id);
        }
    }, [params.id, getTournamentRegistrations]);

    // Modal State
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [formData, setFormData] = useState({
        teamName: '',
        player1: '',
        player2: '',
        phone: '',
        city: ''
    });

    const canManage = user?.role === 'owner' || user?.role === 'admin';
    const [submittingTeam, setSubmittingTeam] = useState(false);

    const isAddTeamValid =
        formData.teamName.trim().length > 0 &&
        formData.player1.trim().length > 0 &&
        formData.phone.trim().length > 0 &&
        formData.city.trim().length > 0;

    // Manual Registration Handler
    const handleAddTeam = async (e) => {
        e.preventDefault();
        if (!isAddTeamValid || submittingTeam) return;
        setSubmittingTeam(true);
        try {
            const { default: api } = await import('@/lib/axios');
            
            const payload = {
                teamName: formData.teamName.trim(),
                teamMembers: [
                    { name: formData.player1.trim(), phone: formData.phone.trim() }
                ],
                city: formData.city.trim()
            };
            
            if (formData.player2.trim()) {
                 payload.teamMembers.push({ name: formData.player2.trim(), phone: formData.phone.trim() });
            }

            await api.post(`/tournaments/${params.id}/manual-register`, payload);
            
            setIsAddModalOpen(false);
            setFormData({ teamName: '', player1: '', player2: '', phone: '', city: '' });
            getTournamentRegistrations(params.id); // Refresh
            popup.success('Team added successfully!', 'Team Added');
        } catch (error) {
            console.error(error);
            popup.error(error.response?.data?.message || 'Failed to add team');
        } finally {
            setSubmittingTeam(false);
        }
    };

    const handleApprove = async (regId) => {
        try {
            await approveRegistration(regId);
            popup.success('Registration approved successfully!', 'Approved');
        } catch (error) {
            console.error('Error approving:', error);
            popup.error(error.response?.data?.message || 'Failed to approve registration');
        }
    };

    const handleRejectClick = (reg) => {
        setRejectModal({
            isOpen: true,
            id: reg._id,
            name: reg.teamName
        });
    };

    const confirmReject = async () => {
        if (!rejectModal.id) return;
        try {
            await rejectRegistration(rejectModal.id);
            setRejectModal({ isOpen: false, id: null, name: '' });
            popup.info('Registration has been rejected.', 'Registration Rejected');
        } catch (error) {
            console.error('Error rejecting:', error);
            popup.error(error.response?.data?.message || 'Failed to reject registration');
        }
    };

    const handleDeleteClick = (reg) => {
        setDeleteModal({
            isOpen: true,
            id: reg._id,
            name: reg.teamName
        });
    };

    const confirmDelete = async () => {
        if (!deleteModal.id) return;
        try {
            await deleteRegistration(deleteModal.id);
            setDeleteModal({ isOpen: false, id: null, name: '' });
            popup.success('Team deleted successfully.', 'Team Deleted');
        } catch (error) {
            console.error('Error deleting:', error);
            popup.error(error.response?.data?.message || 'Failed to delete team.');
        }
    };

    const handleMarkPaid = async (regId) => {
        try {
            await markAsPaid(regId, paymentNotes[regId] || '');
            popup.success('Registration marked as paid!', 'Payment Recorded');
            setPaymentNotes({ ...paymentNotes, [regId]: '' });
        } catch (error) {
            console.error('Error marking as paid:', error);
            popup.error(error.response?.data?.message || 'Failed to mark as paid');
        }
    };

    const getStatusColor = (status) => {
        switch (status) {
            case 'approved': return 'bg-green-500/10 text-green-500 border-green-500/20';
            case 'rejected': return 'bg-red-500/10 text-red-500 border-red-500/20';
            default: return 'bg-yellow-500/10 text-yellow-500 border-yellow-500/20';
        }
    };

    const getPaymentStatusColor = (status) => {
        switch (status) {
            case 'completed': return 'bg-green-500/10 text-green-500 border-green-500/20';
            case 'failed': return 'bg-red-500/10 text-red-500 border-red-500/20';
            default: return 'bg-orange-500/10 text-orange-500 border-orange-500/20';
        }
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h2 className="text-xl sm:text-2xl font-bold text-white mb-1">Teams</h2>
                    <p className="text-sm text-text-muted">Manage tournament teams and registrations</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <ViewModeToggle value={viewMode} onChange={setViewMode} />
                    <ShareRegistrationButton tournamentId={params.id} tournament={activeTournament} />
                    {canManage && (
                        <Button size="sm" onClick={() => setIsAddModalOpen(true)}>+ Add Team</Button>
                    )}
                </div>
            </div>

            {isLoading && <div className="text-white text-center py-10">Loading registrations...</div>}

            {!isLoading && registrations.length === 0 && (
                <Card className="p-8 text-center">
                    <p className="text-text-muted">No registrations yet</p>
                </Card>
            )}
            
            {/* Modal for Reject */}
            <DeleteConfirmationModal
                isOpen={rejectModal.isOpen}
                onClose={() => setRejectModal({ ...rejectModal, isOpen: false })}
                onConfirm={confirmReject}
                itemName={rejectModal.name}
                title="Reject Registration"
                message={`Are you sure you want to reject the registration for "${rejectModal.name}"?`}
                confirmText="Reject"
            />
            
            {/* Modal for Delete */}
            <DeleteConfirmationModal
                isOpen={deleteModal.isOpen}
                onClose={() => setDeleteModal({ ...deleteModal, isOpen: false })}
                onConfirm={confirmDelete}
                itemName={deleteModal.name}
                title="Delete Team"
                message={`Are you sure you want to PERMANENTLY delete the team "${deleteModal.name}"? This action cannot be undone.`}
                confirmText="Delete Team"
            />

            {/* Add Team Modal */}
            {isAddModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-3 sm:p-4">
                    <Card className="w-full max-w-lg max-h-[90vh] overflow-y-auto p-5 sm:p-6 relative">
                        <button 
                            onClick={() => setIsAddModalOpen(false)}
                            className="absolute top-4 right-4 text-text-muted hover:text-white"
                        >
                            ✕
                        </button>
                        <h3 className="text-lg font-bold text-white mb-4">Add Team</h3>
                        
                        <form onSubmit={handleAddTeam} className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium text-text-muted mb-1">Team Name</label>
                                <input
                                    type="text"
                                    value={formData.teamName}
                                    onChange={(e) => setFormData({...formData, teamName: e.target.value})}
                                    className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2 text-white"
                                    required
                                    placeholder="Enter Team Name"
                                />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-text-muted mb-1">Player 1 Name</label>
                                    <input
                                        type="text"
                                        value={formData.player1}
                                        onChange={(e) => setFormData({...formData, player1: e.target.value})}
                                        className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2 text-white"
                                        required
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-text-muted mb-1">Player 2 Name (Optional)</label>
                                    <input
                                        type="text"
                                        value={formData.player2}
                                        onChange={(e) => setFormData({...formData, player2: e.target.value})}
                                        className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2 text-white"
                                        placeholder="For Doubles"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-text-muted mb-1">Phone Number</label>
                                    <input
                                        type="tel"
                                        value={formData.phone}
                                        onChange={(e) => setFormData({...formData, phone: e.target.value})}
                                        className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2 text-white"
                                        required
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-text-muted mb-1">City</label>
                                    <input
                                        type="text"
                                        value={formData.city}
                                        onChange={(e) => setFormData({...formData, city: e.target.value})}
                                        className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2 text-white"
                                        required
                                    />
                                </div>
                            </div>

                            <div className="flex justify-end gap-3 mt-6">
                                <Button type="button" variant="secondary" onClick={() => setIsAddModalOpen(false)}>Cancel</Button>
                                <Button type="submit" disabled={!isAddTeamValid || submittingTeam}>
                                    {submittingTeam ? 'Adding...' : 'Add Team'}
                                </Button>
                            </div>
                        </form>
                    </Card>
                </div>
            )}

            {viewMode === 'list' ? (
                <Card className="p-0 overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-white/5 text-text-muted text-xs uppercase font-semibold">
                                <tr>
                                    <th className="px-4 py-3.5">Team</th>
                                    <th className="px-4 py-3.5">Players</th>
                                    <th className="px-4 py-3.5">Fee</th>
                                    <th className="px-4 py-3.5">Status</th>
                                    <th className="px-4 py-3.5">Payment</th>
                                    <th className="px-4 py-3.5 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5">
                                {registrations.map((reg) => (
                                    <tr key={reg._id} className="hover:bg-white/[0.02] transition-colors">
                                        <td className="px-4 py-3.5">
                                            <div className="font-semibold text-white">{reg.teamName}</div>
                                            <div className="text-xs text-text-muted">
                                                {new Date(reg.registrationDate).toLocaleDateString()}
                                            </div>
                                        </td>
                                        <td className="px-4 py-3.5 text-xs text-text-muted">
                                            {reg.teamMembers?.map((m) => m.name).join(', ') || '—'}
                                        </td>
                                        <td className="px-4 py-3.5 font-semibold text-primary">
                                            ₹{reg.paymentAmount || 0}
                                        </td>
                                        <td className="px-4 py-3.5">
                                            <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium border ${getStatusColor(reg.status)}`}>
                                                {reg.status}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3.5">
                                            <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium border ${getPaymentStatusColor(reg.paymentStatus)}`}>
                                                {reg.paymentStatus}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3.5">
                                            <div className="flex items-center justify-end gap-2">
                                                {canManage && reg.status === 'pending' && (
                                                    <>
                                                        <Button size="sm" onClick={() => handleApprove(reg._id)}>Approve</Button>
                                                        <Button size="sm" variant="danger" onClick={() => handleRejectClick(reg)}>Reject</Button>
                                                    </>
                                                )}
                                                {canManage && reg.paymentStatus === 'pending' && reg.status === 'approved' && (
                                                    <Button size="sm" variant="secondary" onClick={() => handleMarkPaid(reg._id)}>
                                                        Mark Paid
                                                    </Button>
                                                )}
                                                {canManage && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDeleteClick(reg)}
                                                        className="px-2 py-1 text-xs text-text-muted hover:text-red-400 cursor-pointer"
                                                    >
                                                        Delete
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
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {registrations.map((reg) => (
                    <Card key={reg._id} className="p-6">
                        <div className="space-y-4">
                            {/* Header */}
                            <div className="flex justify-between items-start">
                                <div>
                                    <h3 className="text-xl font-bold text-white mb-1">{reg.teamName}</h3>
                                    <p className="text-text-muted text-sm">
                                        Registered by: {reg.user?.name || 'Unknown'} ({reg.user?.email})
                                    </p>
                                    <p className="text-text-muted text-sm">
                                        {new Date(reg.registrationDate).toLocaleDateString()}
                                    </p>
                                </div>
                                <div className="flex flex-col items-end gap-2">
                                    <div className="flex gap-2">
                                        <span className={`px-3 py-1 rounded-full text-xs font-medium border ${getStatusColor(reg.status)}`}>
                                            {reg.status}
                                        </span>
                                        <span className={`px-3 py-1 rounded-full text-xs font-medium border ${getPaymentStatusColor(reg.paymentStatus)}`}>
                                            {reg.paymentStatus}
                                        </span>
                                    </div>
                                    {canManage && (
                                        <button 
                                            onClick={() => handleDeleteClick(reg)}
                                            className="text-text-muted hover:text-red-500 text-xs flex items-center gap-1 transition-colors mt-1"
                                        >
                                            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                            </svg>
                                            Delete Team
                                        </button>
                                    )}
                                </div>
                            </div>

                            {/* Team Members */}
                            <div className="bg-surface-highlight p-4 rounded-lg">
                                <h4 className="text-sm font-semibold text-white mb-2">Team Members</h4>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                                    {reg.teamMembers?.map((member, idx) => (
                                        <div key={idx} className="text-sm text-text-muted">
                                            <span className="text-white">{member.name}</span>
                                            {member.email && ` • ${member.email}`}
                                            {member.phone && ` • ${member.phone}`}
                                        </div>
                                    ))}
                                </div>
                            </div>

                            {/* Payment Info */}
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-surface-highlight rounded-lg">
                                <div>
                                    <p className="text-sm text-text-muted">Registration Fee</p>
                                    <p className="text-2xl font-bold text-primary">₹{reg.paymentAmount}</p>
                                    {reg.paymentMethod && (
                                        <p className="text-xs text-text-muted mt-1">
                                            Method: {reg.paymentMethod} 
                                            {reg.paidBy && ` • Marked by ${reg.paidBy}`}
                                        </p>
                                    )}
                                </div>
                                {canManage && reg.paymentStatus === 'pending' && reg.status === 'approved' && (
                                    <div className="flex gap-2 sm:items-end flex-col w-full sm:w-auto">
                                        <input
                                            type="text"
                                            placeholder="Payment notes (optional)"
                                            value={paymentNotes[reg._id] || ''}
                                            onChange={(e) => setPaymentNotes({ ...paymentNotes, [reg._id]: e.target.value })}
                                            className="w-full sm:w-56 bg-surface border border-white/10 rounded px-3 py-1.5 text-white text-sm"
                                        />
                                        <Button size="sm" onClick={() => handleMarkPaid(reg._id)} className="w-full sm:w-auto justify-center">
                                            Mark as Paid (Manual)
                                        </Button>
                                    </div>
                                )}
                                {reg.paymentStatus === 'completed' && (
                                    <div className="sm:text-right">
                                        <p className="text-green-500 text-sm font-medium">✓ Payment Received</p>
                                        {reg.paidAt && (
                                            <p className="text-xs text-text-muted">
                                                {new Date(reg.paidAt).toLocaleString()}
                                            </p>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* Notes */}
                            {reg.notes && (
                                <div className="p-3 bg-blue-500/10 border border-blue-500/20 rounded">
                                    <p className="text-sm text-blue-400">
                                        <strong>Notes:</strong> {reg.notes}
                                    </p>
                                </div>
                            )}

                            {/* Admin Actions */}
                            {canManage && reg.status === 'pending' && (
                                <div className="flex gap-2 pt-2 border-t border-white/5">
                                    <Button size="sm" onClick={() => handleApprove(reg._id)}>
                                        ✓ Approve
                                    </Button>
                                    <Button size="sm" variant="danger" onClick={() => handleRejectClick(reg)}>
                                        ✕ Reject
                                    </Button>
                                </div>
                            )}
                        </div>
                    </Card>
                ))}
            </div>
            )}
        </div>
    );
}
