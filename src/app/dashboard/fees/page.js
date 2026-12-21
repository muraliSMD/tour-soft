"use client";

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import DatePicker from '@/components/ui/DatePicker';
import Loader from '@/components/ui/Loader';
import api from '@/lib/axios';
import { popup } from '@/store/usePopupStore';
import useAuthStore from '@/store/useAuthStore';
import useMemberStore from '@/store/useMemberStore';
import { dashboardPath } from '@/lib/routes';
import { mergeBatchOptions, getBatchLabel, matchesBatch } from '@/lib/batches';
import useBatchStore from '@/store/useBatchStore';
import {
    IndianRupee,
    CheckCircle2,
    Clock,
    GraduationCap,
    Users,
    ChevronLeft,
    ChevronRight,
    Search,
    Download,
    Sparkles,
    X,
    CreditCard,
    ExternalLink,
    MessageCircle
} from 'lucide-react';

const PAYMENT_METHODS = [
    { value: 'cash', label: 'Cash' },
    { value: 'upi', label: 'UPI' },
    { value: 'card', label: 'Card' },
    { value: 'bank_transfer', label: 'Bank Transfer' },
    { value: 'other', label: 'Other' }
];

function getCurrentMonthStr() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function shiftMonth(monthStr, delta) {
    const [year, month] = monthStr.split('-').map(Number);
    const d = new Date(Date.UTC(year, month - 1 + delta, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(monthStr) {
    const [year, month] = monthStr.split('-').map(Number);
    const d = new Date(Date.UTC(year, month - 1, 1));
    return d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

function formatINR(value) {
    return `₹${(Number(value) || 0).toLocaleString('en-IN')}`;
}

export default function FeesManagementPage() {
    const { user, activeTenantSlug } = useAuthStore();
    const { fetchMembers } = useMemberStore();
    const { customBatches, fetchBatches } = useBatchStore();
    const to = (subpath) => dashboardPath(subpath, user, activeTenantSlug);

    const [month, setMonth] = useState(getCurrentMonthStr);
    const [typeTab, setTypeTab] = useState('all'); // 'all' | 'training' | 'player'
    const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'paid' | 'partial' | 'pending'
    const [batchFilter, setBatchFilter] = useState('all');
    const [searchTerm, setSearchTerm] = useState('');

    const [summary, setSummary] = useState(null);
    const [records, setRecords] = useState([]);
    const [whatsappMode, setWhatsappMode] = useState('wa_me');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [toast, setToast] = useState('');
    const [notifyingId, setNotifyingId] = useState(null);
    const [notifyPhoneModal, setNotifyPhoneModal] = useState(null); // { member, phone, savePhone }

    // Record Payment Modal state
    const [activeMember, setActiveMember] = useState(null);
    const [modalAmount, setModalAmount] = useState('');
    const [modalStatus, setModalStatus] = useState('paid');
    const [modalPaidAmount, setModalPaidAmount] = useState('');
    const [modalMethod, setModalMethod] = useState('upi');
    const [modalRemarks, setModalRemarks] = useState('');
    const [saveAsDefault, setSaveAsDefault] = useState(true);
    const [savingPayment, setSavingPayment] = useState(false);

    // Bulk Generate Dues Modal state
    const [showGenerateModal, setShowGenerateModal] = useState(false);
    const [defaultTrainingFee, setDefaultTrainingFee] = useState('1500');
    const [defaultPlayerFee, setDefaultPlayerFee] = useState('1000');
    const [generatingDues, setGeneratingDues] = useState(false);

    const showToast = (msg) => {
        setToast(msg);
        setTimeout(() => setToast(''), 3500);
    };

    const loadFees = useCallback(async (selectedMonth) => {
        setLoading(true);
        setError('');
        try {
            const res = await api.get(`/fees?month=${encodeURIComponent(selectedMonth)}`);
            setSummary(res.data.summary);
            setRecords(Array.isArray(res.data.records) ? res.data.records : []);
            if (res.data.whatsappMode) {
                setWhatsappMode(res.data.whatsappMode);
            }
        } catch (err) {
            console.error('Failed to load fees:', err);
            setError(err.response?.data?.message || 'Failed to load fees data.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadFees(month);
    }, [month, loadFees]);

    const filteredRecords = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        return records.filter((row) => {
            if (typeTab !== 'all' && row.type !== typeTab) return false;
            if (statusFilter !== 'all' && row.fee.status !== statusFilter) return false;
            if (!matchesBatch(row.batch, batchFilter)) return false;
            if (!q) return true;
            return (
                (row.name || '').toLowerCase().includes(q) ||
                (row.phone || '').toLowerCase().includes(q) ||
                (row.parentWhatsapp || '').toLowerCase().includes(q) ||
                (row.parentName || '').toLowerCase().includes(q)
            );
        });
    }, [records, typeTab, statusFilter, batchFilter, searchTerm]);

    useEffect(() => {
        fetchBatches();
    }, [fetchBatches]);

    const batchOptions = useMemo(() => mergeBatchOptions(customBatches, records), [customBatches, records]);

    const openPaymentModal = (row) => {
        setActiveMember(row);
        const amountVal = row.fee.amount || row.monthlyFee || '';
        setModalAmount(amountVal ? String(amountVal) : '');
        setModalStatus(row.fee.hasRecord && row.fee.status !== 'pending' ? row.fee.status : 'paid');
        setModalPaidAmount(row.fee.paidAmount ? String(row.fee.paidAmount) : '');
        setModalMethod(row.fee.paymentMethod || 'upi');
        setModalRemarks(row.fee.remarks || '');
        setSaveAsDefault(!row.monthlyFee || row.monthlyFee === 0);
    };

    const closePaymentModal = () => {
        setActiveMember(null);
    };

    const handleQuickMarkPaid = async (row) => {
        const amount = row.fee.amount || row.monthlyFee || 0;
        if (amount <= 0) {
            openPaymentModal(row);
            return;
        }
        try {
            await api.post(`/members/${row._id}/fees`, {
                month,
                amount,
                paidAmount: amount,
                status: 'paid',
                paymentMethod: row.fee.paymentMethod || 'cash',
                remarks: row.fee.remarks || ''
            });
            showToast(`Marked ${row.name} as Paid (${formatINR(amount)})`);
            await loadFees(month);
            fetchMembers(null, { force: true });
        } catch (err) {
            console.error(err);
            popup.error(err.response?.data?.message || 'Failed to mark fee as paid');
        }
    };

    const triggerWhatsAppNotify = async (row, customPhone = '', savePhone = false) => {
        setNotifyingId(row._id);
        try {
            const res = await api.post('/fees/notify', {
                memberId: row._id,
                month,
                ...(customPhone ? { customPhone, savePhone } : {})
            });
            const data = res.data;

            if (data.mode === 'cloud_api' && data.sent) {
                showToast(`WhatsApp fee reminder sent to +${data.to} for ${row.name}`);
            } else if (data.waMeUrl) {
                window.open(data.waMeUrl, '_blank', 'noopener,noreferrer');
                showToast(
                    data.mode === 'wa_me_fallback'
                        ? `Cloud API unavailable — opened WhatsApp Web for ${row.name}`
                        : `Opened WhatsApp reminder for ${row.name}`
                );
            }

            setNotifyPhoneModal(null);
            await loadFees(month);
        } catch (err) {
            console.error('Failed to send WhatsApp notification:', err);
            const code = err.response?.data?.code;
            if (code === 'NO_PHONE' || code === 'INVALID_PHONE') {
                setNotifyPhoneModal({
                    member: row,
                    phone: customPhone || row.parentWhatsapp || row.phone || '',
                    savePhone: true
                });
                if (code === 'INVALID_PHONE') {
                    popup.warning(err.response?.data?.message || 'Invalid phone number', 'Invalid WhatsApp Number');
                }
            } else {
                popup.error(err.response?.data?.message || 'Failed to send WhatsApp reminder');
            }
        } finally {
            setNotifyingId(null);
        }
    };

    const handleNotifyClick = (row) => {
        const hasNumber = Boolean((row.parentWhatsapp || row.phone || '').trim());
        if (!hasNumber) {
            setNotifyPhoneModal({
                member: row,
                phone: '',
                savePhone: true
            });
            return;
        }
        triggerWhatsAppNotify(row);
    };

    const handleNotifyModalSubmit = async (e) => {
        e.preventDefault();
        if (!notifyPhoneModal?.member || !notifyPhoneModal.phone.trim()) return;
        await triggerWhatsAppNotify(
            notifyPhoneModal.member,
            notifyPhoneModal.phone.trim(),
            notifyPhoneModal.savePhone
        );
    };

    const handleSavePayment = async (e) => {
        e.preventDefault();
        if (!activeMember) return;

        const amountNum = Number(modalAmount);
        if (!Number.isFinite(amountNum) || amountNum <= 0) {
            popup.warning('Please enter a valid fee amount greater than 0.', 'Invalid Amount');
            return;
        }

        if (modalStatus === 'partial') {
            const paidNum = Number(modalPaidAmount);
            if (!Number.isFinite(paidNum) || paidNum <= 0 || paidNum >= amountNum) {
                popup.warning('For Partial status, enter a paid amount greater than 0 and less than total fee.', 'Invalid Amount');
                return;
            }
        }

        setSavingPayment(true);
        try {
            await api.post(`/members/${activeMember._id}/fees`, {
                month,
                amount: amountNum,
                paidAmount: modalStatus === 'partial' ? Number(modalPaidAmount) : modalStatus === 'paid' ? amountNum : 0,
                status: modalStatus,
                paymentMethod: modalMethod,
                remarks: modalRemarks,
                saveAsMonthlyFee: saveAsDefault
            });
            showToast(`Fee updated for ${activeMember.name}`);
            closePaymentModal();
            await loadFees(month);
            fetchMembers(null, { force: true });
        } catch (err) {
            console.error(err);
            popup.error(err.response?.data?.message || 'Failed to save fee record');
        } finally {
            setSavingPayment(false);
        }
    };

    const handleGenerateDues = async (e) => {
        e.preventDefault();
        setGeneratingDues(true);
        try {
            const res = await api.post('/fees', {
                action: 'generate_dues',
                month,
                defaultTrainingFee: Number(defaultTrainingFee) || 0,
                defaultPlayerFee: Number(defaultPlayerFee) || 0
            });
            showToast(res.data.message || 'Monthly dues generated');
            setShowGenerateModal(false);
            await loadFees(month);
            fetchMembers(null, { force: true });
        } catch (err) {
            console.error(err);
            popup.error(err.response?.data?.message || 'Failed to generate monthly dues');
        } finally {
            setGeneratingDues(false);
        }
    };

    const handleExportCSV = () => {
        if (filteredRecords.length === 0) return;
        const headers = [
            'Name',
            'Type',
            'Batch',
            'Phone',
            'Month',
            'Total Fee (INR)',
            'Paid Amount (INR)',
            'Due Amount (INR)',
            'Status',
            'Payment Method',
            'Paid Date',
            'Remarks'
        ];
        const csvRows = [headers.join(',')];
        for (const r of filteredRecords) {
            const vals = [
                r.name,
                r.type === 'training' ? 'Training Student' : 'Membership Player',
                getBatchLabel(r.batch),
                r.phone || '',
                month,
                r.fee.amount,
                r.fee.paidAmount,
                r.fee.dueAmount,
                r.fee.status,
                r.fee.paymentMethod,
                r.fee.paidDate ? new Date(r.fee.paidDate).toLocaleDateString('en-IN') : '',
                r.fee.remarks || ''
            ].map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`);
            csvRows.push(vals.join(','));
        }
        const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `fees-${month}.csv`;
        link.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                    <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                        Fees Management
                    </h1>
                    <p className="text-sm text-text-muted mt-1">
                        Track monthly fees for <span className="text-primary font-medium">Training Students</span> and{' '}
                        <span className="text-secondary font-medium">Membership Players</span> &bull; {formatMonthLabel(month)}
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                    {/* Month Selector */}
                    <div className="inline-flex items-center bg-surface border border-white/10 rounded-xl p-1">
                        <button
                            type="button"
                            onClick={() => setMonth((m) => shiftMonth(m, -1))}
                            className="p-2 text-gray-300 hover:text-primary rounded-lg hover:bg-white/5 cursor-pointer"
                            aria-label="Previous month"
                        >
                            <ChevronLeft className="w-4 h-4" />
                        </button>
                        <div className="w-44">
                            <DatePicker
                                mode="month"
                                value={month}
                                onChange={(e) => e.target.value && setMonth(e.target.value)}
                                required
                                compact
                            />
                        </div>
                        <button
                            type="button"
                            onClick={() => setMonth((m) => shiftMonth(m, 1))}
                            className="p-2 text-gray-300 hover:text-primary rounded-lg hover:bg-white/5 cursor-pointer"
                            aria-label="Next month"
                        >
                            <ChevronRight className="w-4 h-4" />
                        </button>
                    </div>

                    <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setShowGenerateModal(true)}
                        disabled={loading || records.length === 0}
                        title={records.length === 0 ? 'Add at least one active member before generating monthly dues' : ''}
                    >
                        <Sparkles className="w-4 h-4 mr-1.5" />
                        Generate Dues
                    </Button>

                    <Button
                        size="sm"
                        variant="outline"
                        onClick={handleExportCSV}
                        disabled={filteredRecords.length === 0}
                    >
                        <Download className="w-4 h-4 mr-1.5" />
                        Export CSV
                    </Button>
                </div>
            </div>

            {toast && (
                <div className="p-3.5 rounded-xl bg-green-500/15 border border-green-500/30 text-green-400 text-sm font-medium flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{toast}</span>
                </div>
            )}

            {/* KPI Summary Cards */}
            {summary && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <Card className="p-5 border-primary/25">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-semibold uppercase tracking-wider text-text-muted">
                                Total Collected
                            </span>
                            <IndianRupee className="w-4 h-4 text-primary" />
                        </div>
                        <div className="text-2xl sm:text-3xl font-extrabold text-primary">
                            {formatINR(summary.totalCollected)}
                        </div>
                        <p className="text-xs text-text-muted mt-1">
                            {summary.paidCount} paid &bull; {summary.partialCount} partial of {summary.totalMembers}
                        </p>
                    </Card>

                    <Card className="p-5 border-red-500/25">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-semibold uppercase tracking-wider text-text-muted">
                                Pending Dues
                            </span>
                            <Clock className="w-4 h-4 text-red-400" />
                        </div>
                        <div className="text-2xl sm:text-3xl font-extrabold text-red-400">
                            {formatINR(summary.totalPending)}
                        </div>
                        <p className="text-xs text-text-muted mt-1">
                            {summary.pendingCount + summary.partialCount} members with balance due
                        </p>
                    </Card>

                    <Card className="p-5 border-secondary/30">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-semibold uppercase tracking-wider text-text-muted">
                                Training Students
                            </span>
                            <GraduationCap className="w-4 h-4 text-secondary" />
                        </div>
                        <div className="text-2xl font-extrabold text-white">
                            {formatINR(summary.training.collected)}
                        </div>
                        <p className="text-xs text-text-muted mt-1">
                            {summary.training.paidCount}/{summary.training.total} paid &bull; Pending:{' '}
                            <span className="text-red-400">{formatINR(summary.training.pending)}</span>
                        </p>
                    </Card>

                    <Card className="p-5 border-white/10">
                        <div className="flex items-center justify-between mb-2">
                            <span className="text-xs font-semibold uppercase tracking-wider text-text-muted">
                                Membership Players
                            </span>
                            <Users className="w-4 h-4 text-green-400" />
                        </div>
                        <div className="text-2xl font-extrabold text-white">
                            {formatINR(summary.player.collected)}
                        </div>
                        <p className="text-xs text-text-muted mt-1">
                            {summary.player.paidCount}/{summary.player.total} paid &bull; Pending:{' '}
                            <span className="text-red-400">{formatINR(summary.player.pending)}</span>
                        </p>
                    </Card>
                </div>
            )}

            {/* Tabs & Filters */}
            <Card className="p-4 space-y-4">
                <div className="flex flex-wrap gap-2">
                    {[
                        { id: 'all', label: `All Members (${summary?.totalMembers ?? records.length})` },
                        { id: 'training', label: `Training Students (${summary?.training?.total ?? 0})` },
                        { id: 'player', label: `Membership Players (${summary?.player?.total ?? 0})` }
                    ].map((tab) => {
                        const active = typeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setTypeTab(tab.id)}
                                className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                                    active
                                        ? 'bg-primary text-[#171717] shadow-lg shadow-primary/20'
                                        : 'bg-background/60 text-gray-300 border border-white/10 hover:border-secondary/50 hover:text-white'
                                }`}
                            >
                                {tab.label}
                            </button>
                        );
                    })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="relative">
                        <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                            type="text"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            placeholder="Search name or phone..."
                            className="w-full pl-9 pr-3 py-2 bg-surface-highlight border border-white/10 rounded-lg text-sm text-white placeholder-gray-500 focus:outline-none focus:border-primary/60"
                        />
                    </div>

                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="bg-surface-highlight border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-primary/60"
                    >
                        <option value="all">All Payment Statuses</option>
                        <option value="paid">Paid</option>
                        <option value="partial">Partial</option>
                        <option value="pending">Pending</option>
                    </select>

                    <select
                        value={batchFilter}
                        onChange={(e) => setBatchFilter(e.target.value)}
                        className="bg-surface-highlight border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-primary/60"
                    >
                        <option value="all">All Batches</option>
                        {batchOptions.map((b) => (
                            <option key={b.value} value={b.value}>
                                {b.label}
                            </option>
                        ))}
                    </select>
                </div>
            </Card>

            {/* Fees List */}
            {loading ? (
                <Loader text="Loading monthly fee records..." />
            ) : error ? (
                <Card className="p-8 text-center">
                    <p className="text-red-400 text-sm mb-4">{error}</p>
                    <Button size="sm" onClick={() => loadFees(month)}>
                        Retry
                    </Button>
                </Card>
            ) : filteredRecords.length === 0 ? (
                <Card className="p-10 text-center">
                    <IndianRupee className="w-10 h-10 text-secondary mx-auto mb-3" />
                    <h3 className="text-lg font-bold text-white mb-1">No matching members for {formatMonthLabel(month)}</h3>
                    <p className="text-sm text-text-muted mb-5">
                        Only active members who joined on or before {formatMonthLabel(month)} are shown here.
                    </p>
                    <Link href={to('/indoor-players/add')}>
                        <Button size="sm">+ Add Member</Button>
                    </Link>
                </Card>
            ) : (
                <>
                    {/* Desktop Table */}
                    <Card className="hidden md:block overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead>
                                    <tr className="border-b border-white/10 text-xs uppercase tracking-wider text-text-muted bg-white/[0.02]">
                                        <th className="py-3.5 px-4">Member</th>
                                        <th className="py-3.5 px-4">Type &amp; Batch</th>
                                        <th className="py-3.5 px-4">Fee Amount</th>
                                        <th className="py-3.5 px-4">Paid / Due</th>
                                        <th className="py-3.5 px-4">Status</th>
                                        <th className="py-3.5 px-4 text-right">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-white/5 text-sm">
                                    {filteredRecords.map((row) => {
                                        const isPaid = row.fee.status === 'paid';
                                        const isPartial = row.fee.status === 'partial';
                                        return (
                                            <tr key={row._id} className="hover:bg-white/[0.02] transition-colors">
                                                <td className="py-3.5 px-4">
                                                    <div className="font-semibold text-white">{row.name}</div>
                                                    <div className="text-xs text-text-muted">
                                                        {row.parentWhatsapp
                                                            ? `WA: ${row.parentWhatsapp}${row.parentName ? ` (${row.parentName})` : ''}`
                                                            : row.phone || 'No phone'}
                                                    </div>
                                                </td>
                                                <td className="py-3.5 px-4">
                                                    <span
                                                        className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                                            row.type === 'training'
                                                                ? 'bg-secondary/15 text-secondary border border-secondary/30'
                                                                : 'bg-green-500/15 text-green-400 border border-green-500/30'
                                                        }`}
                                                    >
                                                        {row.type === 'training' ? 'Training Student' : 'Membership Player'}
                                                    </span>
                                                    <div className="text-xs text-text-muted mt-1">
                                                        {getBatchLabel(row.batch)}
                                                    </div>
                                                </td>
                                                <td className="py-3.5 px-4 font-semibold text-white">
                                                    {row.fee.amount > 0 ? formatINR(row.fee.amount) : <span className="text-text-muted">Not Set</span>}
                                                </td>
                                                <td className="py-3.5 px-4">
                                                    <div className="text-green-400 font-medium">
                                                        Paid: {formatINR(row.fee.paidAmount)}
                                                    </div>
                                                    {row.fee.dueAmount > 0 && (
                                                        <div className="text-xs text-red-400">
                                                            Due: {formatINR(row.fee.dueAmount)}
                                                        </div>
                                                    )}
                                                    {row.fee.paidDate && (
                                                        <div className="text-[11px] text-text-muted mt-0.5 uppercase">
                                                            {row.fee.paymentMethod} &bull;{' '}
                                                            {new Date(row.fee.paidDate).toLocaleDateString('en-IN')}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="py-3.5 px-4">
                                                    <span
                                                        className={`inline-flex px-2.5 py-1 rounded-full text-xs font-bold uppercase tracking-wide ${
                                                            isPaid
                                                                ? 'bg-green-500/15 text-green-400 border border-green-500/30'
                                                                : isPartial
                                                                ? 'bg-primary/15 text-primary border border-primary/35'
                                                                : 'bg-red-500/15 text-red-400 border border-red-500/30'
                                                        }`}
                                                    >
                                                        {row.fee.status}
                                                    </span>
                                                    {!isPaid && row.fee.lastNotifiedAt && (
                                                        <div className="text-[11px] text-emerald-400/90 mt-1">
                                                            Notified {new Date(row.fee.lastNotifiedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="py-3.5 px-4">
                                                    <div className="flex items-center justify-end gap-2">
                                                        {!isPaid && (
                                                            <button
                                                                type="button"
                                                                onClick={() => handleNotifyClick(row)}
                                                                disabled={notifyingId === row._id}
                                                                title={
                                                                    whatsappMode === 'cloud_api'
                                                                        ? `Send WhatsApp fee reminder to ${row.parentWhatsapp || row.phone || 'parent'}`
                                                                        : `Open WhatsApp fee reminder for ${row.parentWhatsapp || row.phone || 'parent'}`
                                                                }
                                                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/35 hover:bg-emerald-500/25 disabled:opacity-50 transition-colors cursor-pointer"
                                                            >
                                                                <MessageCircle className="w-3.5 h-3.5" />
                                                                {notifyingId === row._id ? 'Sending...' : 'Notify'}
                                                            </button>
                                                        )}
                                                        {!isPaid && (
                                                            <Button
                                                                size="sm"
                                                                onClick={() => handleQuickMarkPaid(row)}
                                                            >
                                                                Mark Paid
                                                            </Button>
                                                        )}
                                                        <Button
                                                            size="sm"
                                                            variant="secondary"
                                                            onClick={() => openPaymentModal(row)}
                                                        >
                                                            <CreditCard className="w-3.5 h-3.5 mr-1" />
                                                            {isPaid ? 'Edit' : 'Collect'}
                                                        </Button>
                                                        <Link
                                                            href={to(`/indoor-players/${row.slug || row._id}`)}
                                                            className="p-2 text-text-muted hover:text-white rounded-lg hover:bg-white/5"
                                                            title="View full payment history"
                                                        >
                                                            <ExternalLink className="w-4 h-4" />
                                                        </Link>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </Card>

                    {/* Mobile Cards */}
                    <div className="grid gap-3 md:hidden">
                        {filteredRecords.map((row) => {
                            const isPaid = row.fee.status === 'paid';
                            const isPartial = row.fee.status === 'partial';
                            return (
                                <Card key={row._id} className="p-4 space-y-3">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <h3 className="font-bold text-white truncate">{row.name}</h3>
                                            <p className="text-xs text-text-muted">
                                                {row.type === 'training' ? 'Training Student' : 'Membership Player'} &bull;{' '}
                                                {getBatchLabel(row.batch)}
                                            </p>
                                        </div>
                                        <span
                                            className={`shrink-0 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                                                isPaid
                                                    ? 'bg-green-500/15 text-green-400'
                                                    : isPartial
                                                    ? 'bg-primary/15 text-primary'
                                                    : 'bg-red-500/15 text-red-400'
                                            }`}
                                        >
                                            {row.fee.status}
                                        </span>
                                    </div>

                                    <div className="grid grid-cols-3 gap-2 text-xs bg-background/50 rounded-xl p-2.5 border border-white/5">
                                        <div>
                                            <div className="text-text-muted">Fee</div>
                                            <div className="font-bold text-white">{formatINR(row.fee.amount)}</div>
                                        </div>
                                        <div>
                                            <div className="text-text-muted">Paid</div>
                                            <div className="font-bold text-green-400">{formatINR(row.fee.paidAmount)}</div>
                                        </div>
                                        <div>
                                            <div className="text-text-muted">Due</div>
                                            <div className="font-bold text-red-400">{formatINR(row.fee.dueAmount)}</div>
                                        </div>
                                    </div>

                                    <div className="flex flex-wrap gap-2">
                                        {!isPaid && (
                                            <button
                                                type="button"
                                                onClick={() => handleNotifyClick(row)}
                                                disabled={notifyingId === row._id}
                                                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/35 hover:bg-emerald-500/25 disabled:opacity-50 transition-colors cursor-pointer"
                                            >
                                                <MessageCircle className="w-3.5 h-3.5" />
                                                {notifyingId === row._id ? 'Sending...' : 'Notify'}
                                            </button>
                                        )}
                                        {!isPaid && (
                                            <Button size="sm" className="flex-1" onClick={() => handleQuickMarkPaid(row)}>
                                                Mark Paid
                                            </Button>
                                        )}
                                        <Button
                                            size="sm"
                                            variant="secondary"
                                            className="flex-1"
                                            onClick={() => openPaymentModal(row)}
                                        >
                                            {isPaid ? 'Edit Payment' : 'Collect / Partial'}
                                        </Button>
                                    </div>
                                    {!isPaid && row.fee.lastNotifiedAt && (
                                        <p className="text-[11px] text-emerald-400/90">
                                            Last notified on {new Date(row.fee.lastNotifiedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                                        </p>
                                    )}
                                </Card>
                            );
                        })}
                    </div>
                </>
            )}

            {/* Record / Edit Payment Modal */}
            {activeMember && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
                    <Card className="w-full max-w-md p-6 border-primary/30 max-h-[90vh] overflow-y-auto">
                        <div className="flex items-center justify-between mb-4">
                            <div>
                                <h3 className="text-lg font-bold text-white">Record Fee Payment</h3>
                                <p className="text-xs text-text-muted">
                                    {activeMember.name} &bull; {formatMonthLabel(month)}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={closePaymentModal}
                                className="p-1.5 text-text-muted hover:text-white rounded-lg hover:bg-white/5 cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <form onSubmit={handleSavePayment} className="space-y-4">
                            <div>
                                <label className="block text-xs font-medium text-text-muted mb-1">
                                    Monthly Fee Amount (₹)
                                </label>
                                <input
                                    type="number"
                                    min="1"
                                    required
                                    value={modalAmount}
                                    onChange={(e) => setModalAmount(e.target.value)}
                                    placeholder="e.g. 1500"
                                    className="w-full bg-surface-highlight border border-white/10 rounded-lg px-3.5 py-2 text-white focus:border-primary focus:outline-none"
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-medium text-text-muted mb-1">
                                        Payment Status
                                    </label>
                                    <select
                                        value={modalStatus}
                                        onChange={(e) => setModalStatus(e.target.value)}
                                        className="w-full bg-surface-highlight border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:border-primary focus:outline-none"
                                    >
                                        <option value="paid">Paid (Full)</option>
                                        <option value="partial">Partial</option>
                                        <option value="pending">Pending</option>
                                    </select>
                                </div>

                                <div>
                                    <label className="block text-xs font-medium text-text-muted mb-1">
                                        Payment Method
                                    </label>
                                    <select
                                        value={modalMethod}
                                        onChange={(e) => setModalMethod(e.target.value)}
                                        className="w-full bg-surface-highlight border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:border-primary focus:outline-none"
                                    >
                                        {PAYMENT_METHODS.map((m) => (
                                            <option key={m.value} value={m.value}>
                                                {m.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            {modalStatus === 'partial' && (
                                <div>
                                    <label className="block text-xs font-medium text-text-muted mb-1">
                                        Amount Paid Now (₹)
                                    </label>
                                    <input
                                        type="number"
                                        min="1"
                                        required
                                        value={modalPaidAmount}
                                        onChange={(e) => setModalPaidAmount(e.target.value)}
                                        placeholder="Enter partial amount received"
                                        className="w-full bg-surface-highlight border border-white/10 rounded-lg px-3.5 py-2 text-white focus:border-primary focus:outline-none"
                                    />
                                </div>
                            )}

                            <div>
                                <label className="block text-xs font-medium text-text-muted mb-1">
                                    Remarks / Receipt Note (Optional)
                                </label>
                                <input
                                    type="text"
                                    value={modalRemarks}
                                    onChange={(e) => setModalRemarks(e.target.value)}
                                    placeholder="e.g. GPay ref #1234 or shuttle charges"
                                    className="w-full bg-surface-highlight border border-white/10 rounded-lg px-3.5 py-2 text-sm text-white focus:border-primary focus:outline-none"
                                />
                            </div>

                            <label className="flex items-center gap-2 text-xs text-gray-300 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={saveAsDefault}
                                    onChange={(e) => setSaveAsDefault(e.target.checked)}
                                    className="rounded border-white/20"
                                />
                                Save as this member&apos;s default monthly fee
                            </label>

                            <div className="flex justify-end gap-2.5 pt-2">
                                <Button type="button" variant="secondary" size="sm" onClick={closePaymentModal}>
                                    Cancel
                                </Button>
                                <Button
                                    type="submit"
                                    size="sm"
                                    disabled={
                                        savingPayment ||
                                        !(Number(modalAmount) > 0) ||
                                        (modalStatus === 'partial' && !(Number(modalPaidAmount) > 0 && Number(modalPaidAmount) < Number(modalAmount)))
                                    }
                                >
                                    {savingPayment ? 'Saving...' : 'Save Payment'}
                                </Button>
                            </div>
                        </form>
                    </Card>
                </div>
            )}

            {/* Bulk Generate Monthly Dues Modal */}
            {showGenerateModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
                    <Card className="w-full max-w-md p-6 border-secondary/40">
                        <div className="flex items-center justify-between mb-4">
                            <div>
                                <h3 className="text-lg font-bold text-white">Generate Monthly Dues</h3>
                                <p className="text-xs text-text-muted">For {formatMonthLabel(month)}</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowGenerateModal(false)}
                                className="p-1.5 text-text-muted hover:text-white rounded-lg hover:bg-white/5 cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <p className="text-xs text-gray-300 mb-4 leading-relaxed">
                            Creates pending fee entries for active members who don&apos;t have a record for{' '}
                            <strong>{formatMonthLabel(month)}</strong> yet. Members with a custom monthly fee keep their own amount; the values below are used only as defaults for members without one.
                        </p>

                        <form onSubmit={handleGenerateDues} className="space-y-4">
                            <div>
                                <label className="block text-xs font-medium text-text-muted mb-1">
                                    Default Training Student Fee (₹)
                                </label>
                                <input
                                    type="number"
                                    min="0"
                                    value={defaultTrainingFee}
                                    onChange={(e) => setDefaultTrainingFee(e.target.value)}
                                    className="w-full bg-surface-highlight border border-white/10 rounded-lg px-3.5 py-2 text-white focus:border-primary focus:outline-none"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-medium text-text-muted mb-1">
                                    Default Membership Player Fee (₹)
                                </label>
                                <input
                                    type="number"
                                    min="0"
                                    value={defaultPlayerFee}
                                    onChange={(e) => setDefaultPlayerFee(e.target.value)}
                                    className="w-full bg-surface-highlight border border-white/10 rounded-lg px-3.5 py-2 text-white focus:border-primary focus:outline-none"
                                />
                            </div>

                            <div className="flex justify-end gap-2.5 pt-2">
                                <Button
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => setShowGenerateModal(false)}
                                >
                                    Cancel
                                </Button>
                                <Button
                                    type="submit"
                                    size="sm"
                                    disabled={
                                        generatingDues ||
                                        !month ||
                                        records.length === 0 ||
                                        (Number(defaultTrainingFee) <= 0 && Number(defaultPlayerFee) <= 0 && !records.some(r => Number(r.monthlyFee) > 0))
                                    }
                                >
                                    {generatingDues ? 'Generating...' : 'Generate Dues'}
                                </Button>
                            </div>
                        </form>
                    </Card>
                </div>
            )}

            {/* Missing Parent WhatsApp Number Modal */}
            {notifyPhoneModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
                    <Card className="w-full max-w-md p-6 border-emerald-500/35">
                        <div className="flex items-center justify-between mb-4">
                            <div>
                                <h3 className="text-lg font-bold text-white">Parent WhatsApp Number</h3>
                                <p className="text-xs text-text-muted">
                                    {notifyPhoneModal.member.name} &bull; {formatMonthLabel(month)}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setNotifyPhoneModal(null)}
                                className="p-1.5 text-text-muted hover:text-white rounded-lg hover:bg-white/5 cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <p className="text-xs text-gray-300 mb-4 leading-relaxed">
                            No WhatsApp number is saved for <strong>{notifyPhoneModal.member.name}</strong> yet. Enter the parent&apos;s WhatsApp number below to send the monthly fee reminder.
                        </p>

                        <form onSubmit={handleNotifyModalSubmit} className="space-y-4">
                            <div>
                                <label className="block text-xs font-medium text-text-muted mb-1">
                                    Parent WhatsApp Number
                                </label>
                                <input
                                    type="tel"
                                    required
                                    autoFocus
                                    value={notifyPhoneModal.phone}
                                    onChange={(e) =>
                                        setNotifyPhoneModal((prev) => ({ ...prev, phone: e.target.value }))
                                    }
                                    placeholder="e.g. 9876543210 or +91 9876543210"
                                    className="w-full bg-surface-highlight border border-white/10 rounded-lg px-3.5 py-2 text-white focus:border-emerald-400 focus:outline-none"
                                />
                            </div>

                            <label className="flex items-center gap-2 text-xs text-gray-300 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={notifyPhoneModal.savePhone}
                                    onChange={(e) =>
                                        setNotifyPhoneModal((prev) => ({ ...prev, savePhone: e.target.checked }))
                                    }
                                    className="rounded border-white/20"
                                />
                                Save as this member&apos;s parent WhatsApp number
                            </label>

                            <div className="flex justify-end gap-2.5 pt-2">
                                <Button
                                    type="button"
                                    variant="secondary"
                                    size="sm"
                                    onClick={() => setNotifyPhoneModal(null)}
                                >
                                    Cancel
                                </Button>
                                <Button
                                    type="submit"
                                    size="sm"
                                    disabled={
                                        !notifyPhoneModal.phone.trim() ||
                                        notifyingId === notifyPhoneModal.member._id
                                    }
                                >
                                    <MessageCircle className="w-3.5 h-3.5 mr-1.5" />
                                    {notifyingId === notifyPhoneModal.member._id ? 'Sending...' : 'Send WhatsApp'}
                                </Button>
                            </div>
                        </form>
                    </Card>
                </div>
            )}
        </div>
    );
}
