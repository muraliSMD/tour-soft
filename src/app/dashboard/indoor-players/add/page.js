"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { Plus, Clock, Trash2, X } from 'lucide-react';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import useMemberStore from '@/store/useMemberStore';
import useBatchStore from '@/store/useBatchStore';
import { mergeBatchOptions, formatBatchLabel } from '@/lib/batches';
import { useRouter } from 'next/navigation';
import { popup } from '@/store/usePopupStore';

export default function AddMemberPage() {
    const { addMember } = useMemberStore();
    const { customBatches, fetchBatches, addBatch, deleteBatch } = useBatchStore();
    const router = useRouter();
    const [formData, setFormData] = useState({
        name: '',
        email: '',
        phone: '',
        type: 'training',
        batch: 'morning',
        category: 'adult',
        joiningDate: new Date().toISOString().split('T')[0],
        monthlyFee: '',
        notes: ''
    });

    const [submitting, setSubmitting] = useState(false);

    // Inline Custom Batch Creator state
    const [showNewBatchForm, setShowNewBatchForm] = useState(false);
    const [newBatch, setNewBatch] = useState({ name: '', startTime: '', endTime: '' });
    const [creatingBatch, setCreatingBatch] = useState(false);

    useEffect(() => {
        fetchBatches();
    }, [fetchBatches]);

    const batchOptions = useMemo(() => mergeBatchOptions(customBatches), [customBatches]);

    const isNewBatchValid =
        newBatch.name.trim().length > 0 &&
        Boolean(newBatch.startTime) &&
        Boolean(newBatch.endTime);

    const handleCreateBatch = async () => {
        if (!isNewBatchValid || creatingBatch) return;
        setCreatingBatch(true);
        try {
            const created = await addBatch({
                name: newBatch.name.trim(),
                startTime: newBatch.startTime,
                endTime: newBatch.endTime
            });
            const label = created.label || formatBatchLabel(created.name, created.startTime, created.endTime);
            setFormData((prev) => ({ ...prev, batch: label }));
            setNewBatch({ name: '', startTime: '', endTime: '' });
            setShowNewBatchForm(false);
            popup.success(`Batch "${label}" created and selected!`, 'Batch Created');
        } catch (error) {
            popup.error(error.response?.data?.message || 'Failed to create batch');
        } finally {
            setCreatingBatch(false);
        }
    };

    const handleDeleteCustomBatch = async (batchObj) => {
        const confirmed = await popup.confirm({
            title: 'Delete Custom Batch',
            message: `Remove "${batchObj.label}" from saved batch options? Existing members will keep their saved batch label.`,
            confirmText: 'Delete',
            type: 'danger'
        });
        if (!confirmed) return;
        try {
            await deleteBatch(batchObj._id);
            if (formData.batch === batchObj.label) {
                setFormData((prev) => ({ ...prev, batch: 'morning' }));
            }
            popup.success('Custom batch removed.', 'Batch Deleted');
        } catch (error) {
            popup.error(error.response?.data?.message || 'Failed to delete batch');
        }
    };

    const isFormValid =
        formData.name.trim().length > 0 &&
        Boolean(formData.batch) &&
        Boolean(formData.joiningDate) &&
        (formData.monthlyFee === '' || Number(formData.monthlyFee) >= 0);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!isFormValid || submitting) return;
        setSubmitting(true);
        try {
            await addMember({
                ...formData,
                name: formData.name.trim(),
                email: formData.email.trim(),
                phone: formData.phone.trim()
            });
            await popup.success('Member added successfully!', 'Member Added');
            router.push('/dashboard/indoor-players');
        } catch (error) {
            console.error(error);
            popup.error(error.response?.data?.message || 'Failed to add member');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="max-w-2xl mx-auto space-y-6">
            <div className="flex items-center justify-between">
                <Button variant="ghost" onClick={() => router.back()}>← Back</Button>
                <h2 className="text-2xl font-bold text-white">Add New Member</h2>
            </div>

            <Card className="p-6">
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-text-muted mb-1">Full Name</label>
                        <input
                            type="text"
                            required
                            className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2 text-white"
                            value={formData.name}
                            onChange={e => setFormData({ ...formData, name: e.target.value })}
                        />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">Phone</label>
                            <input
                                type="tel"
                                className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2 text-white"
                                value={formData.phone}
                                onChange={e => setFormData({ ...formData, phone: e.target.value })}
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">Email (Optional)</label>
                            <input
                                type="email"
                                className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2 text-white"
                                value={formData.email}
                                onChange={e => setFormData({ ...formData, email: e.target.value })}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">Type</label>
                            <select
                                className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2 text-white"
                                value={formData.type}
                                onChange={e => setFormData({ ...formData, type: e.target.value })}
                            >
                                <option value="training">Training Student</option>
                                <option value="player">Membership Player</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">Category</label>
                            <select
                                className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2 text-white"
                                value={formData.category}
                                onChange={e => setFormData({ ...formData, category: e.target.value })}
                            >
                                <option value="adult">Adult</option>
                                <option value="children">Children</option>
                            </select>
                        </div>
                    </div>

                    {/* Batch Selector + Inline Custom Batch Creator */}
                    <div className="space-y-3">
                        <div className="flex items-center justify-between">
                            <label className="block text-sm font-medium text-text-muted">Batch &amp; Timing</label>
                            <button
                                type="button"
                                onClick={() => setShowNewBatchForm((prev) => !prev)}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:text-primary-glow transition-colors cursor-pointer"
                            >
                                {showNewBatchForm ? (
                                    <>
                                        <X className="w-3.5 h-3.5" /> Close
                                    </>
                                ) : (
                                    <>
                                        <Plus className="w-3.5 h-3.5" /> Create Custom Batch
                                    </>
                                )}
                            </button>
                        </div>

                        <select
                            className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2.5 text-white"
                            value={formData.batch}
                            onChange={e => setFormData({ ...formData, batch: e.target.value })}
                        >
                            {batchOptions.map((b) => (
                                <option key={b.value} value={b.value}>{b.label}</option>
                            ))}
                        </select>

                        {showNewBatchForm && (
                            <div className="p-4 rounded-xl bg-background/70 border border-primary/30 space-y-3">
                                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary">
                                    <Clock className="w-3.5 h-3.5" />
                                    New Batch Name &amp; Timing
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                    <div className="sm:col-span-3">
                                        <label className="block text-xs text-text-muted mb-1">Batch Name</label>
                                        <input
                                            type="text"
                                            placeholder="e.g. Junior Morning, Pro Evening, Weekend Batch"
                                            value={newBatch.name}
                                            onChange={(e) => setNewBatch({ ...newBatch, name: e.target.value })}
                                            className="w-full bg-surface border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-primary"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs text-text-muted mb-1">Start Time</label>
                                        <input
                                            type="time"
                                            value={newBatch.startTime}
                                            onChange={(e) => setNewBatch({ ...newBatch, startTime: e.target.value })}
                                            className="w-full bg-surface border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-primary"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs text-text-muted mb-1">End Time</label>
                                        <input
                                            type="time"
                                            value={newBatch.endTime}
                                            onChange={(e) => setNewBatch({ ...newBatch, endTime: e.target.value })}
                                            className="w-full bg-surface border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-primary"
                                        />
                                    </div>
                                    <div className="flex items-end">
                                        <Button
                                            type="button"
                                            size="sm"
                                            onClick={handleCreateBatch}
                                            disabled={!isNewBatchValid || creatingBatch}
                                            className="w-full justify-center"
                                        >
                                            {creatingBatch ? 'Saving...' : 'Save & Use Batch'}
                                        </Button>
                                    </div>
                                </div>

                                {isNewBatchValid && (
                                    <p className="text-xs text-green-400">
                                        Preview: <span className="font-semibold">{formatBatchLabel(newBatch.name, newBatch.startTime, newBatch.endTime)}</span>
                                    </p>
                                )}

                                {customBatches.length > 0 && (
                                    <div className="pt-2 border-t border-white/10">
                                        <p className="text-[11px] text-text-muted mb-2">Saved Custom Batches:</p>
                                        <div className="flex flex-wrap gap-2">
                                            {customBatches.map((cb) => (
                                                <span
                                                    key={cb._id}
                                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-xs text-white"
                                                >
                                                    <span>{cb.label}</span>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDeleteCustomBatch(cb)}
                                                        className="text-text-muted hover:text-red-400 transition-colors cursor-pointer"
                                                        title="Delete custom batch"
                                                    >
                                                        <Trash2 className="w-3 h-3" />
                                                    </button>
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">Joining Date</label>
                            <input
                                type="date"
                                required
                                className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2 text-white"
                                value={formData.joiningDate}
                                onChange={e => setFormData({ ...formData, joiningDate: e.target.value })}
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">Monthly Fee (₹)</label>
                            <input
                                type="number"
                                min="0"
                                placeholder="e.g. 1500"
                                className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2 text-white"
                                value={formData.monthlyFee}
                                onChange={e => setFormData({ ...formData, monthlyFee: e.target.value })}
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-text-muted mb-1">Initial Notes</label>
                        <textarea
                            className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2 text-white"
                            rows="3"
                            placeholder="Checking pending fees, grip charges..."
                            value={formData.notes}
                            onChange={e => setFormData({ ...formData, notes: e.target.value })}
                        ></textarea>
                    </div>

                    <Button type="submit" className="w-full mt-4" disabled={submitting || !isFormValid}>
                        {submitting ? 'Adding...' : 'Add Member'}
                    </Button>
                </form>
            </Card>
        </div>
    );
}
