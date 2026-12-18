"use client";

import React, { useState } from 'react';
import { X, ShieldCheck, ShieldOff, CreditCard } from 'lucide-react';
import Button from '@/components/ui/Button';
import Card from '@/components/ui/Card';
import api from '@/lib/axios';
import { popup } from '@/store/usePopupStore';

export default function AcademyTenantStatusModal({ academy, onClose, onUpdated }) {
    if (!academy) return null;
    return (
        <AcademyTenantStatusModalInner
            key={`${academy._id}-${academy.isActive === false ? 'inactive' : 'active'}`}
            academy={academy}
            onClose={onClose}
            onUpdated={onUpdated}
        />
    );
}

function AcademyTenantStatusModalInner({ academy, onClose, onUpdated }) {
    const isCurrentlyActive = academy.isActive !== false;

    // Deactivate form state
    const [reason, setReason] = useState(academy.deactivatedReason || 'Subscription payment pending');
    const [subStatusOnDeactivate, setSubStatusOnDeactivate] = useState('past_due');

    // Activate + manual subscription form state
    const [activateSubscription, setActivateSubscription] = useState(true);
    const [plan, setPlan] = useState(academy.subscription?.plan || 'Pro');
    const [durationDays, setDurationDays] = useState('30');
    const [paymentReference, setPaymentReference] = useState('');
    const [manualNotes, setManualNotes] = useState('');

    const [submitting, setSubmitting] = useState(false);

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (submitting) return;

        setSubmitting(true);
        try {
            const payload = isCurrentlyActive
                ? {
                    action: 'deactivate',
                    reason: reason.trim(),
                    subscriptionStatus: subStatusOnDeactivate
                }
                : {
                    action: 'activate',
                    activateSubscription,
                    plan,
                    durationDays: Number(durationDays),
                    paymentReference: paymentReference.trim(),
                    manualNotes: manualNotes.trim()
                };

            const res = await api.patch(`/academies/${academy._id}/status`, payload);
            if (res.data?.success) {
                popup.success(
                    res.data.message || (isCurrentlyActive ? 'Academy deactivated' : 'Academy activated'),
                    isCurrentlyActive ? 'Tenant Deactivated' : 'Tenant Activated'
                );
                if (onUpdated) onUpdated(res.data.data);
                onClose();
            }
        } catch (err) {
            console.error('Failed to update academy status:', err);
            popup.error(err.response?.data?.error || 'Failed to update academy status');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <Card className={`w-full max-w-md p-6 ${isCurrentlyActive ? 'border-red-500/35' : 'border-green-500/35'}`}>
                <div className="flex items-start justify-between gap-3 mb-4">
                    <div className="flex items-center gap-2.5">
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${
                            isCurrentlyActive
                                ? 'bg-red-500/15 text-red-400 border border-red-500/30'
                                : 'bg-green-500/15 text-green-400 border border-green-500/30'
                        }`}>
                            {isCurrentlyActive ? <ShieldOff className="w-5 h-5" /> : <ShieldCheck className="w-5 h-5" />}
                        </div>
                        <div>
                            <h3 className="text-lg font-bold text-white">
                                {isCurrentlyActive ? 'Deactivate Academy Tenant' : 'Activate Academy & Subscription'}
                            </h3>
                            <p className="text-xs text-text-muted">
                                {academy.name} &bull; <span className="font-mono text-primary">{academy.tenantId}</span>
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 text-text-muted hover:text-white rounded-lg hover:bg-white/5 cursor-pointer"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                    {isCurrentlyActive ? (
                        <>
                            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/25 text-xs text-red-300 leading-relaxed">
                                Deactivating this tenant will immediately block <strong>Academy Admins</strong> and <strong>internal staff/referees</strong> from logging in or accessing the dashboard until you reactivate it.
                            </div>

                            <div>
                                <label className="block text-xs font-medium text-text-muted mb-1">
                                    Subscription Status
                                </label>
                                <select
                                    value={subStatusOnDeactivate}
                                    onChange={(e) => setSubStatusOnDeactivate(e.target.value)}
                                    className="w-full bg-surface-highlight border border-white/10 rounded-lg px-3.5 py-2 text-sm text-white focus:border-red-400 focus:outline-none"
                                >
                                    <option value="past_due">Past Due (Payment Pending)</option>
                                    <option value="expired">Expired</option>
                                    <option value="cancelled">Cancelled</option>
                                </select>
                            </div>

                            <div>
                                <label className="block text-xs font-medium text-text-muted mb-1">
                                    Deactivation Reason (Shown to Admin on Login)
                                </label>
                                <input
                                    type="text"
                                    value={reason}
                                    onChange={(e) => setReason(e.target.value)}
                                    placeholder="e.g. Subscription payment pending"
                                    className="w-full bg-surface-highlight border border-white/10 rounded-lg px-3.5 py-2 text-sm text-white focus:border-red-400 focus:outline-none"
                                />
                            </div>
                        </>
                    ) : (
                        <>
                            <div className="p-3 rounded-xl bg-green-500/10 border border-green-500/25 text-xs text-green-300 leading-relaxed">
                                Activating this tenant will restore login and dashboard access for all academy admins and internal users of <strong>{academy.name}</strong>.
                            </div>

                            <label className="flex items-center gap-2 text-xs text-gray-200 cursor-pointer font-medium">
                                <input
                                    type="checkbox"
                                    checked={activateSubscription}
                                    onChange={(e) => setActivateSubscription(e.target.checked)}
                                    className="rounded border-white/20"
                                />
                                <CreditCard className="w-3.5 h-3.5 text-primary" />
                                Mark Subscription as Paid &amp; Active (Manual)
                            </label>

                            {activateSubscription && (
                                <div className="space-y-3 pt-1">
                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <label className="block text-xs font-medium text-text-muted mb-1">
                                                Plan
                                            </label>
                                            <select
                                                value={plan}
                                                onChange={(e) => setPlan(e.target.value)}
                                                className="w-full bg-surface-highlight border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:border-primary focus:outline-none"
                                            >
                                                <option value="Pro">Pro Plan</option>
                                                <option value="Basic">Basic Plan</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-xs font-medium text-text-muted mb-1">
                                                Validity Duration
                                            </label>
                                            <select
                                                value={durationDays}
                                                onChange={(e) => setDurationDays(e.target.value)}
                                                className="w-full bg-surface-highlight border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:border-primary focus:outline-none"
                                            >
                                                <option value="30">30 Days (1 Month)</option>
                                                <option value="90">90 Days (3 Months)</option>
                                                <option value="180">180 Days (6 Months)</option>
                                                <option value="365">365 Days (1 Year)</option>
                                                <option value="0">Lifetime / No Expiry</option>
                                            </select>
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-medium text-text-muted mb-1">
                                            Payment Reference / Receipt ID (Optional)
                                        </label>
                                        <input
                                            type="text"
                                            value={paymentReference}
                                            onChange={(e) => setPaymentReference(e.target.value)}
                                            placeholder="e.g. UPI Ref #123456 or Invoice #INV-09"
                                            className="w-full bg-surface-highlight border border-white/10 rounded-lg px-3.5 py-2 text-sm text-white focus:border-primary focus:outline-none"
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-xs font-medium text-text-muted mb-1">
                                            Admin Notes (Optional)
                                        </label>
                                        <input
                                            type="text"
                                            value={manualNotes}
                                            onChange={(e) => setManualNotes(e.target.value)}
                                            placeholder="e.g. Paid via GPay / Bank transfer"
                                            className="w-full bg-surface-highlight border border-white/10 rounded-lg px-3.5 py-2 text-sm text-white focus:border-primary focus:outline-none"
                                        />
                                    </div>
                                </div>
                            )}
                        </>
                    )}

                    <div className="flex justify-end gap-2.5 pt-2">
                        <Button type="button" variant="secondary" size="sm" onClick={onClose}>
                            Cancel
                        </Button>
                        <Button
                            type="submit"
                            size="sm"
                            variant={isCurrentlyActive ? 'danger' : 'primary'}
                            disabled={submitting}
                        >
                            {submitting
                                ? 'Updating...'
                                : isCurrentlyActive
                                ? 'Deactivate Tenant'
                                : 'Activate Academy'}
                        </Button>
                    </div>
                </form>
            </Card>
        </div>
    );
}
