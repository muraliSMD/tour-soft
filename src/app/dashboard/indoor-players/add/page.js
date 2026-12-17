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
        parentName: '',
        parentWhatsapp: '',
        type: 'training',
        batch: 'morning',
        category: 'adult',
        joiningDate: new Date().toISOString().split('T')[0],
        monthlyFee: '',
        notes: ''
    });

    const [submitting, setSubmitting] = useState(false);
    const [fieldErrors, setFieldErrors] = useState({});

    // Inline Custom Batch Creator state
    const [showNewBatchForm, setShowNewBatchForm] = useState(false);
    const [newBatch, setNewBatch] = useState({ name: '', startTime: '', endTime: '' });
    const [batchErrors, setBatchErrors] = useState({});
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
        if (creatingBatch) return;
        const errs = {};
        if (!newBatch.name.trim()) errs.name = 'Batch name is required.';
        if (!newBatch.startTime) errs.startTime = 'Start time is required.';
        if (!newBatch.endTime) errs.endTime = 'End time is required.';
        setBatchErrors(errs);
        if (Object.keys(errs).length > 0) return;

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
            setBatchErrors({});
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

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (submitting) return;

        const errs = {};
        if (!formData.name.trim()) errs.name = 'Full name is required.';
        if (formData.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
            errs.email = 'Please enter a valid email address.';
        }
        if (!formData.batch) errs.batch = 'Please select a batch.';
        if (!formData.joiningDate) errs.joiningDate = 'Joining date is required.';
        if (formData.monthlyFee !== '' && Number(formData.monthlyFee) < 0) {
            errs.monthlyFee = 'Monthly fee cannot be negative.';
        }
        setFieldErrors(errs);
        if (Object.keys(errs).length > 0) return;

        setSubmitting(true);
        try {
            await addMember({
                ...formData,
                name: formData.name.trim(),
                email: formData.email.trim(),
                phone: formData.phone.trim(),
                parentName: formData.parentName.trim(),
                parentWhatsapp: formData.parentWhatsapp.trim()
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
                <Button variant="ghost" onClick={() => router.push('/dashboard/indoor-players')}>← Back</Button>
                <h2 className="text-2xl font-bold text-white">Add New Member</h2>
            </div>

            <Card className="p-6">
                <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                    <div>
                        <label className="block text-sm font-medium text-text-muted mb-1">Full Name</label>
                        <input
                            type="text"
                            required
                            className={`w-full bg-surface-highlight border rounded-lg px-4 py-2 text-white focus:outline-none ${
                                fieldErrors.name
                                    ? 'border-red-500 focus:border-red-500'
                                    : 'border-white/10 focus:border-primary'
                            }`}
                            value={formData.name}
                            onChange={e => {
                                setFormData({ ...formData, name: e.target.value });
                                if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: '' }));
                            }}
                        />
                        {fieldErrors.name && (
                            <p className="mt-1 text-xs text-red-400">{fieldErrors.name}</p>
                        )}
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
                                className={`w-full bg-surface-highlight border rounded-lg px-4 py-2 text-white focus:outline-none ${
                                    fieldErrors.email
                                        ? 'border-red-500 focus:border-red-500'
                                        : 'border-white/10 focus:border-primary'
                                }`}
                                value={formData.email}
                                onChange={e => {
                                    setFormData({ ...formData, email: e.target.value });
                                    if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: '' }));
                                }}
                            />
                            {fieldErrors.email && (
                                <p className="mt-1 text-xs text-red-400">{fieldErrors.email}</p>
                            )}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">
                                Parent / Guardian Name (Optional)
                            </label>
                            <input
                                type="text"
                                placeholder="e.g. Rajesh Kumar"
                                className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-primary"
                                value={formData.parentName}
                                onChange={e => setFormData({ ...formData, parentName: e.target.value })}
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">
                                Parent / WhatsApp Number (for Fee Reminders)
                            </label>
                            <input
                                type="tel"
                                placeholder="e.g. 9876543210 or +91 9876543210"
                                className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2 text-white focus:outline-none focus:border-primary"
                                value={formData.parentWhatsapp}
                                onChange={e => setFormData({ ...formData, parentWhatsapp: e.target.value })}
                            />
                            <p className="mt-1 text-[11px] text-text-muted">
                                Used when clicking Notify on unpaid fees (falls back to Phone if empty).
                            </p>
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
                                            onChange={(e) => {
                                                setNewBatch({ ...newBatch, name: e.target.value });
                                                if (batchErrors.name) setBatchErrors((prev) => ({ ...prev, name: '' }));
                                            }}
                                            className={`w-full bg-surface border rounded-lg px-3 py-2 text-sm text-white focus:outline-none ${
                                                batchErrors.name ? 'border-red-500' : 'border-white/10 focus:border-primary'
                                            }`}
                                        />
                                        {batchErrors.name && (
                                            <p className="mt-1 text-xs text-red-400">{batchErrors.name}</p>
                                        )}
                                    </div>
                                    <div>
                                        <label className="block text-xs text-text-muted mb-1">Start Time</label>
                                        <input
                                            type="time"
                                            value={newBatch.startTime}
                                            onChange={(e) => {
                                                setNewBatch({ ...newBatch, startTime: e.target.value });
                                                if (batchErrors.startTime) setBatchErrors((prev) => ({ ...prev, startTime: '' }));
                                            }}
                                            className={`w-full bg-surface border rounded-lg px-3 py-2 text-sm text-white focus:outline-none ${
                                                batchErrors.startTime ? 'border-red-500' : 'border-white/10 focus:border-primary'
                                            }`}
                                        />
                                        {batchErrors.startTime && (
                                            <p className="mt-1 text-xs text-red-400">{batchErrors.startTime}</p>
                                        )}
                                    </div>
                                    <div>
                                        <label className="block text-xs text-text-muted mb-1">End Time</label>
                                        <input
                                            type="time"
                                            value={newBatch.endTime}
                                            onChange={(e) => {
                                                setNewBatch({ ...newBatch, endTime: e.target.value });
                                                if (batchErrors.endTime) setBatchErrors((prev) => ({ ...prev, endTime: '' }));
                                            }}
                                            className={`w-full bg-surface border rounded-lg px-3 py-2 text-sm text-white focus:outline-none ${
                                                batchErrors.endTime ? 'border-red-500' : 'border-white/10 focus:border-primary'
                                            }`}
                                        />
                                        {batchErrors.endTime && (
                                            <p className="mt-1 text-xs text-red-400">{batchErrors.endTime}</p>
                                        )}
                                    </div>
                                    <div className="flex items-end">
                                        <Button
                                            type="button"
                                            size="sm"
                                            onClick={handleCreateBatch}
                                            disabled={creatingBatch}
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
                                className={`w-full bg-surface-highlight border rounded-lg px-4 py-2 text-white focus:outline-none ${
                                    fieldErrors.joiningDate
                                        ? 'border-red-500 focus:border-red-500'
                                        : 'border-white/10 focus:border-primary'
                                }`}
                                value={formData.joiningDate}
                                onChange={e => {
                                    setFormData({ ...formData, joiningDate: e.target.value });
                                    if (fieldErrors.joiningDate) setFieldErrors((prev) => ({ ...prev, joiningDate: '' }));
                                }}
                            />
                            {fieldErrors.joiningDate && (
                                <p className="mt-1 text-xs text-red-400">{fieldErrors.joiningDate}</p>
                            )}
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">Monthly Fee (₹)</label>
                            <input
                                type="number"
                                min="0"
                                placeholder="e.g. 1500"
                                className={`w-full bg-surface-highlight border rounded-lg px-4 py-2 text-white focus:outline-none ${
                                    fieldErrors.monthlyFee
                                        ? 'border-red-500 focus:border-red-500'
                                        : 'border-white/10 focus:border-primary'
                                }`}
                                value={formData.monthlyFee}
                                onChange={e => {
                                    setFormData({ ...formData, monthlyFee: e.target.value });
                                    if (fieldErrors.monthlyFee) setFieldErrors((prev) => ({ ...prev, monthlyFee: '' }));
                                }}
                            />
                            {fieldErrors.monthlyFee && (
                                <p className="mt-1 text-xs text-red-400">{fieldErrors.monthlyFee}</p>
                            )}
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

                    <Button type="submit" className="w-full mt-4" disabled={submitting}>
                        {submitting ? 'Adding...' : 'Add Member'}
                    </Button>
                </form>
            </Card>
        </div>
    );
}
