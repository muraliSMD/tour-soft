"use client";

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import useMemberStore from '@/store/useMemberStore';
import api from '@/lib/axios';
import { getBatchLabel } from '@/lib/batches';
import { popup } from '@/store/usePopupStore'; // Keep for fees/notes if store doesn't handle them
import { useState, useEffect } from 'react'; // Explicit import

export default function MemberProfilePage() {
    const params = useParams();
    const router = useRouter();
    const [member, setMember] = useState(null);
    const [loading, setLoading] = useState(true);

    const { deleteMember } = useMemberStore();
    const [showDeleteModal, setShowDeleteModal] = useState(false);

    // Fee Form State
    const [feeMonth, setFeeMonth] = useState(new Date().toISOString().slice(0, 7)); // YYYY-MM
    const [feeAmount, setFeeAmount] = useState('');
    const [feeStatus, setFeeStatus] = useState('paid');
    const [feePaidAmount, setFeePaidAmount] = useState('');
    const [feeMethod, setFeeMethod] = useState('upi');
    const [feeRemarks, setFeeRemarks] = useState('');

    useEffect(() => {
        const fetchMember = async () => {
            try {
                const res = await api.get(`/members/${params.id}`);
                setMember(res.data);
                setContactParentName(res.data?.parentName || '');
                setContactParentWhatsapp(res.data?.parentWhatsapp || '');
                if (res.data?.monthlyFee) {
                    setFeeAmount(String(res.data.monthlyFee));
                }
                setLoading(false);
            } catch (error) {
                console.error(error);
                setLoading(false);
            }
        };
        fetchMember();
    }, [params.id]);

    const [savingFee, setSavingFee] = useState(false);
    const [savingNotes, setSavingNotes] = useState(false);
    const [editingContact, setEditingContact] = useState(false);
    const [contactParentName, setContactParentName] = useState('');
    const [contactParentWhatsapp, setContactParentWhatsapp] = useState('');
    const [savingContact, setSavingContact] = useState(false);

    const isFeeFormValid =
        Boolean(feeMonth) &&
        Number(feeAmount) > 0 &&
        (feeStatus !== 'partial' || (Number(feePaidAmount) > 0 && Number(feePaidAmount) < Number(feeAmount)));

    const handleAddFee = async (e) => {
        e.preventDefault();
        if (!isFeeFormValid || savingFee) return;
        setSavingFee(true);
        try {
            const amountNum = Number(feeAmount);
            const res = await api.post(`/members/${params.id}/fees`, {
                month: feeMonth,
                amount: amountNum,
                paidAmount: feeStatus === 'partial' ? Number(feePaidAmount) : feeStatus === 'paid' ? amountNum : 0,
                status: feeStatus,
                paymentMethod: feeMethod,
                remarks: feeRemarks
            });
            setMember(res.data);
            setFeePaidAmount('');
            setFeeRemarks('');
            popup.success('Fee recorded successfully!', 'Fee Recorded');
        } catch (error) {
            console.error(error);
            popup.error(error.response?.data?.message || 'Failed to record fee');
        } finally {
            setSavingFee(false);
        }
    };

    const handleUpdateNotes = async () => {
        if (savingNotes) return;
        setSavingNotes(true);
        try {
            const res = await api.put(`/members/${params.id}`, { notes: member.notes });
            setMember(res.data);
            popup.success('Notes updated successfully.', 'Notes Saved');
        } catch (error) {
            console.error(error);
            popup.error(error.response?.data?.message || 'Failed to update notes');
        } finally {
            setSavingNotes(false);
        }
    };

    const handleSaveContact = async (e) => {
        e.preventDefault();
        if (savingContact) return;
        setSavingContact(true);
        try {
            const res = await api.put(`/members/${params.id}`, {
                parentName: contactParentName.trim(),
                parentWhatsapp: contactParentWhatsapp.trim()
            });
            setMember(res.data);
            setEditingContact(false);
            popup.success('Parent WhatsApp details updated.', 'Contact Saved');
        } catch (error) {
            console.error(error);
            popup.error(error.response?.data?.message || 'Failed to update WhatsApp details');
        } finally {
            setSavingContact(false);
        }
    };

    if (loading) return <div className="text-white">Loading profile...</div>;
    if (!member) return <div className="text-white">Member not found</div>;

    const handleDeleteClick = () => {
        setShowDeleteModal(true);
    };

    const confirmDelete = async () => {
        try {
            await deleteMember(member._id);
            await popup.success('Member deleted successfully.', 'Member Deleted');
            router.push('/dashboard/indoor-players');
        } catch (error) {
            console.error("Failed to delete member", error);
            popup.error(error.response?.data?.message || 'Failed to delete member');
            setShowDeleteModal(false);
        }
    };

    // ... (rest of render until delete button)

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between">
                <Button variant="ghost" onClick={() => router.push('/dashboard/indoor-players')}>← Back</Button>
                <div className="flex gap-2">
                    <Button variant="danger" size="sm" onClick={handleDeleteClick}>Delete Member</Button>
                </div>
            </div>

            {/* Delete Modal */}
             {showDeleteModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
                    <Card className="w-full max-w-md p-6 border-red-500/30">
                        <h3 className="text-xl font-bold text-white mb-4">Delete Member?</h3>
                        <p className="text-text-muted mb-6">
                            Are you sure you want to delete {member.name}?
                        </p>
                        <div className="flex justify-end gap-3">
                            <Button variant="secondary" onClick={() => setShowDeleteModal(false)}>
                                Cancel
                            </Button>
                            <Button variant="danger" onClick={confirmDelete}>
                                Yes, Delete
                            </Button>
                        </div>
                    </Card>
                </div>
            )}

            {/* Header Card */}
            <Card className="p-6">
                <div className="flex justify-between items-start">
                    <div>
                        <h1 className="text-3xl font-bold text-white mb-2">{member.name}</h1>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-text-muted text-sm">
                            <span>Phone: {member.phone || 'N/A'}</span>
                            <span>•</span>
                            <span className="text-green-400">
                                Parent WhatsApp: {member.parentWhatsapp || 'Not set'}
                                {member.parentName ? ` (${member.parentName})` : ''}
                            </span>
                            <span>•</span>
                            <span>Joined: {new Date(member.joiningDate).toLocaleDateString()}</span>
                            <span>•</span>
                            <span className="capitalize text-primary">{member.type}</span>
                        </div>
                        <div className="mt-2">
                            {!editingContact ? (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setContactParentName(member.parentName || '');
                                        setContactParentWhatsapp(member.parentWhatsapp || '');
                                        setEditingContact(true);
                                    }}
                                    className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                                >
                                    {member.parentWhatsapp ? 'Edit Parent WhatsApp' : '+ Add Parent WhatsApp Number'}
                                </button>
                            ) : (
                                <form onSubmit={handleSaveContact} className="mt-2 flex flex-wrap items-center gap-2">
                                    <input
                                        type="text"
                                        value={contactParentName}
                                        onChange={e => setContactParentName(e.target.value)}
                                        placeholder="Parent name (optional)"
                                        className="bg-surface border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white focus:border-primary focus:outline-none"
                                    />
                                    <input
                                        type="tel"
                                        value={contactParentWhatsapp}
                                        onChange={e => setContactParentWhatsapp(e.target.value)}
                                        placeholder="WhatsApp number (e.g. 9876543210)"
                                        className="bg-surface border border-white/10 rounded-lg px-3 py-1.5 text-xs text-white focus:border-primary focus:outline-none"
                                    />
                                    <Button type="submit" size="sm" disabled={savingContact}>
                                        {savingContact ? 'Saving...' : 'Save'}
                                    </Button>
                                    <Button type="button" size="sm" variant="secondary" onClick={() => setEditingContact(false)}>
                                        Cancel
                                    </Button>
                                </form>
                            )}
                        </div>
                    </div>
                    <div className="text-right">
                         <span className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wide ${
                            member.status === 'active' ? 'bg-green-500/10 text-green-500' : 'bg-red-500/10 text-red-500'
                        }`}>
                            {member.status}
                        </span>
                        <p className="text-sm text-text-muted mt-2">{getBatchLabel(member.batch)}</p>
                    </div>
                </div>
            </Card>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                
                {/* Fees Section */}
                <div className="space-y-4">
                    <Card className="p-6">
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="text-lg font-bold text-white">Record Payment</h3>
                            {member.monthlyFee > 0 && (
                                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-primary/15 text-primary">
                                    Monthly Fee: ₹{member.monthlyFee}
                                </span>
                            )}
                        </div>
                        <form onSubmit={handleAddFee} className="space-y-3">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="text-xs text-text-muted block mb-1">Month</label>
                                    <input 
                                        type="month" 
                                        value={feeMonth}
                                        onChange={e => setFeeMonth(e.target.value)}
                                        className="w-full bg-surface border border-white/10 rounded px-2.5 py-1.5 text-white text-sm"
                                        required
                                    />
                                </div>
                                <div>
                                    <label className="text-xs text-text-muted block mb-1">Total Fee (₹)</label>
                                    <input 
                                        type="number" 
                                        min="1"
                                        value={feeAmount}
                                        onChange={e => setFeeAmount(e.target.value)}
                                        className="w-full bg-surface border border-white/10 rounded px-2.5 py-1.5 text-white text-sm"
                                        placeholder="1500"
                                        required
                                    />
                                </div>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="text-xs text-text-muted block mb-1">Status</label>
                                    <select
                                        value={feeStatus}
                                        onChange={e => setFeeStatus(e.target.value)}
                                        className="w-full bg-surface border border-white/10 rounded px-2.5 py-1.5 text-white text-sm"
                                    >
                                        <option value="paid">Paid (Full)</option>
                                        <option value="partial">Partial</option>
                                        <option value="pending">Pending</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="text-xs text-text-muted block mb-1">Payment Method</label>
                                    <select
                                        value={feeMethod}
                                        onChange={e => setFeeMethod(e.target.value)}
                                        className="w-full bg-surface border border-white/10 rounded px-2.5 py-1.5 text-white text-sm"
                                    >
                                        <option value="upi">UPI</option>
                                        <option value="cash">Cash</option>
                                        <option value="card">Card</option>
                                        <option value="bank_transfer">Bank Transfer</option>
                                        <option value="other">Other</option>
                                    </select>
                                </div>
                            </div>
                            {feeStatus === 'partial' && (
                                <div>
                                    <label className="text-xs text-text-muted block mb-1">Paid Amount (₹)</label>
                                    <input
                                        type="number"
                                        min="1"
                                        max={Math.max(1, Number(feeAmount) - 1)}
                                        value={feePaidAmount}
                                        onChange={e => setFeePaidAmount(e.target.value)}
                                        className="w-full bg-surface border border-white/10 rounded px-2.5 py-1.5 text-white text-sm"
                                        placeholder="Enter partial amount"
                                        required
                                    />
                                </div>
                            )}
                            <div className="flex gap-2 items-center">
                                <input
                                    type="text"
                                    value={feeRemarks}
                                    onChange={e => setFeeRemarks(e.target.value)}
                                    className="flex-1 bg-surface border border-white/10 rounded px-2.5 py-1.5 text-white text-sm"
                                    placeholder="Remarks (optional)"
                                />
                                <Button type="submit" size="sm" disabled={savingFee || !isFeeFormValid}>
                                    {savingFee ? 'Saving...' : 'Save Fee'}
                                </Button>
                            </div>
                        </form>
                    </Card>

                    <Card className="p-6">
                        <h3 className="text-lg font-bold text-white mb-4">Payment History</h3>
                        <div className="space-y-3 max-h-64 overflow-y-auto">
                            {member.fees.length === 0 && <p className="text-text-muted text-sm">No payment history.</p>}
                            {[...member.fees].reverse().map((fee, idx) => (
                                <div key={idx} className="flex justify-between items-center py-2 border-b border-white/5 last:border-0">
                                    <div>
                                        <p className="text-white font-medium">
                                            {fee.month}{' '}
                                            {fee.paymentMethod && fee.status !== 'pending' && (
                                                <span className="text-[11px] uppercase text-secondary ml-1">({fee.paymentMethod})</span>
                                            )}
                                        </p>
                                        <p className="text-xs text-text-muted">
                                            {fee.status === 'paid' && fee.paidDate
                                                ? `Paid on ${new Date(fee.paidDate).toLocaleDateString('en-IN')}`
                                                : fee.status === 'partial'
                                                ? `Partial: ₹${fee.paidAmount || 0} / ₹${fee.amount}`
                                                : 'Pending'}
                                            {fee.remarks ? ` • ${fee.remarks}` : ''}
                                        </p>
                                    </div>
                                    <span className={`font-bold ${
                                        fee.status === 'paid' ? 'text-green-400' :
                                        fee.status === 'partial' ? 'text-primary' : 'text-red-400'
                                    }`}>
                                        ₹{fee.amount}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </Card>
                </div>

                {/* Notes & Extra Info */}
                <div className="space-y-4">
                    <Card className="p-6 h-full flex flex-col">
                        <h3 className="text-lg font-bold text-white mb-4">Notes & Remarks</h3>
                        <textarea
                            className="flex-1 w-full bg-surface/50 border border-white/10 rounded-lg p-4 text-white resize-none focus:outline-none focus:border-primary/50"
                            placeholder="Enter pending amounts, grip charges, or other notes..."
                            value={member.notes}
                            onChange={e => setMember({...member, notes: e.target.value})}
                        ></textarea>
                        <div className="mt-4 flex justify-end">
                            <Button size="sm" onClick={handleUpdateNotes} disabled={savingNotes}>
                                {savingNotes ? 'Saving...' : 'Save Notes'}
                            </Button>
                        </div>
                    </Card>
                </div>
            </div>
        </div>
    );
}
