"use client";

import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
    LifeBuoy,
    Plus,
    Send,
    MessageSquare,
    Phone,
    Mail,
    CheckCircle2,
    Clock,
    AlertCircle,
    Building2,
    X,
    MessageCircle
} from 'lucide-react';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Loader from '@/components/ui/Loader';
import api from '@/lib/axios';
import useAuthStore from '@/store/useAuthStore';
import useAcademyStore from '@/store/useAcademyStore';
import { popup } from '@/store/usePopupStore';

const CATEGORIES = [
    'Subscription & Billing',
    'Academy / Tenant Access',
    'Tournament & Brackets',
    'Fees & WhatsApp',
    'Technical Bug',
    'Other'
];

const PRIORITIES = [
    { value: 'low', label: 'Low' },
    { value: 'medium', label: 'Medium' },
    { value: 'high', label: 'High' },
    { value: 'urgent', label: 'Urgent' }
];

const STATUS_BADGE = {
    open: 'bg-red-500/15 text-red-400 border-red-500/30',
    in_progress: 'bg-blue-500/15 text-blue-400 border-blue-500/30',
    resolved: 'bg-green-500/15 text-green-400 border-green-500/30',
    closed: 'bg-white/10 text-text-muted border-white/15'
};

const PRIORITY_BADGE = {
    urgent: 'bg-red-600/20 text-red-300 border-red-500/40',
    high: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    medium: 'bg-primary/15 text-primary border-primary/30',
    low: 'bg-white/10 text-text-muted border-white/10'
};

export default function SupportPage() {
    const { user } = useAuthStore();
    const { fetchNotifications, notifications, markNotificationRead } = useAcademyStore();
    const isSuperAdmin = user?.role === 'owner';

    const [tickets, setTickets] = useState([]);
    const [loading, setLoading] = useState(true);
    const [statusFilter, setStatusFilter] = useState('all');
    const [selectedTicket, setSelectedTicket] = useState(null);
    const [showNewForm, setShowNewForm] = useState(false);

    // Raise ticket form state
    const [subject, setSubject] = useState('');
    const [category, setCategory] = useState('Subscription & Billing');
    const [priority, setPriority] = useState('medium');
    const [contactPhone, setContactPhone] = useState(user?.phone || '');
    const [description, setDescription] = useState('');
    const [submitting, setSubmitting] = useState(false);

    // Reply thread state
    const [replyText, setReplyText] = useState('');
    const [sendingReply, setSendingReply] = useState(false);
    const [seenMap, setSeenMap] = useState({});
    const [liveNewInOpenTicket, setLiveNewInOpenTicket] = useState(0);

    const threadEndRef = useRef(null);
    const selectedTicketRef = useRef(null);
    const prevMsgCountByTicketRef = useRef(new Map());

    const storageKey = user?._id ? `playnexa_support_seen_${user._id}` : null;

    // Load persisted last-seen timestamps per ticket
    useEffect(() => {
        if (!storageKey || typeof window === 'undefined') return;
        try {
            const raw = window.localStorage.getItem(storageKey);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && typeof parsed === 'object') {
                    setSeenMap(parsed);
                }
            }
        } catch {
            // Ignore storage errors
        }
    }, [storageKey]);

    const markTicketSeen = useCallback((ticket) => {
        if (!ticket?._id) return;
        const messages = Array.isArray(ticket.messages) ? ticket.messages : [];
        const latestTs = messages.length > 0
            ? new Date(messages[messages.length - 1].createdAt || ticket.updatedAt || Date.now()).getTime()
            : new Date(ticket.updatedAt || Date.now()).getTime();

        setSeenMap((prev) => {
            if ((prev[ticket._id] || 0) >= latestTs) return prev;
            const next = { ...prev, [ticket._id]: latestTs };
            if (storageKey && typeof window !== 'undefined') {
                try {
                    window.localStorage.setItem(storageKey, JSON.stringify(next));
                } catch {
                    // Ignore quota errors
                }
            }
            return next;
        });
    }, [storageKey]);

    const getUnreadCount = useCallback((ticket) => {
        if (!ticket?._id || !user?._id) return 0;
        const lastSeen = seenMap[ticket._id] || 0;
        const messages = Array.isArray(ticket.messages) ? ticket.messages : [];
        let count = 0;
        for (const msg of messages) {
            const isOwnMessage = String(msg.sender) === String(user._id);
            if (isOwnMessage) continue;
            const msgTs = new Date(msg.createdAt || ticket.updatedAt || 0).getTime();
            if (msgTs > lastSeen) {
                count += 1;
            }
        }
        return count;
    }, [seenMap, user?._id]);

    const totalUnreadMessages = useMemo(
        () => tickets.reduce((sum, t) => sum + getUnreadCount(t), 0),
        [tickets, getUnreadCount]
    );

    const loadTickets = useCallback(async ({ silent = false } = {}) => {
        if (!silent) setLoading(true);
        try {
            const res = await api.get(`/support-tickets?status=${encodeURIComponent(statusFilter)}`);
            const list = Array.isArray(res.data?.data) ? res.data.data : [];

            // Detect newly arrived messages in the currently open ticket during live updates
            const currentOpen = selectedTicketRef.current;
            if (silent && currentOpen?._id) {
                const updatedOpen = list.find((t) => t._id === currentOpen._id);
                if (updatedOpen) {
                    const prevCount = prevMsgCountByTicketRef.current.get(updatedOpen._id) ?? (currentOpen.messages?.length || 0);
                    const nextMessages = Array.isArray(updatedOpen.messages) ? updatedOpen.messages : [];
                    if (nextMessages.length > prevCount) {
                        const incomingFromOther = nextMessages
                            .slice(prevCount)
                            .filter((m) => String(m.sender) !== String(user?._id)).length;
                        if (incomingFromOther > 0) {
                            setLiveNewInOpenTicket((c) => c + incomingFromOther);
                        }
                    }
                }
            }

            // Update message count cache
            const nextCountMap = new Map();
            list.forEach((t) => nextCountMap.set(t._id, Array.isArray(t.messages) ? t.messages.length : 0));
            prevMsgCountByTicketRef.current = nextCountMap;

            setTickets(list);
            setSelectedTicket((prev) => {
                if (!prev) return list[0] || null;
                return list.find((t) => t._id === prev._id) || list[0] || null;
            });
        } catch (err) {
            if (!silent) console.error('Failed to load support tickets:', err);
        } finally {
            if (!silent) setLoading(false);
        }
    }, [statusFilter, user?._id]);

    useEffect(() => {
        selectedTicketRef.current = selectedTicket;
    }, [selectedTicket]);

    // Auto-scroll conversation to latest message when selected ticket messages change
    useEffect(() => {
        if (threadEndRef.current) {
            threadEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        }
    }, [selectedTicket?._id, selectedTicket?.messages?.length]);

    // Clear unread support notifications when visiting the support page
    useEffect(() => {
        if (!user || !notifications?.length) return;
        notifications
            .filter((n) => !n.isRead && (n.type === 'support_ticket' || n.type === 'support_reply'))
            .forEach((n) => markNotificationRead(n));
    }, [user, notifications, markNotificationRead]);

    // Initial load + real-time SSE + lightweight fallback polling (zero manual refresh needed)
    useEffect(() => {
        if (!user) return;
        loadTickets({ silent: false });

        let eventSource = null;
        if (typeof window !== 'undefined' && typeof EventSource !== 'undefined') {
            eventSource = new EventSource('/api/public/live/stream');
            eventSource.onmessage = (event) => {
                try {
                    const data = JSON.parse(event.data);
                    if (data.type === 'support-ticket-created' || data.type === 'support-ticket-updated') {
                        loadTickets({ silent: true });
                        fetchNotifications({ force: true });
                    }
                } catch {
                    // Ignore malformed SSE payloads
                }
            };
        }

        const handleVisibility = () => {
            if (document.visibilityState === 'visible') {
                loadTickets({ silent: true });
            }
        };
        document.addEventListener('visibilitychange', handleVisibility);

        const pollInterval = setInterval(() => {
            if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
            loadTickets({ silent: true });
        }, 6000);

        return () => {
            if (eventSource) eventSource.close();
            document.removeEventListener('visibilitychange', handleVisibility);
            clearInterval(pollInterval);
        };
    }, [user, loadTickets, fetchNotifications]);

    const handleSelectTicket = (ticket) => {
        setSelectedTicket(ticket);
        setLiveNewInOpenTicket(0);
        markTicketSeen(ticket);
    };

    const handleCreateTicket = async (e) => {
        e.preventDefault();
        if (!subject.trim() || !description.trim() || submitting) return;

        setSubmitting(true);
        try {
            const res = await api.post('/support-tickets', {
                subject: subject.trim(),
                category,
                priority,
                contactPhone: contactPhone.trim(),
                description: description.trim()
            });
            popup.success(res.data?.message || 'Support ticket submitted!', 'Ticket Raised');
            setSubject('');
            setDescription('');
            setShowNewForm(false);
            await loadTickets();
            fetchNotifications({ force: true });
            if (res.data?.data) {
                setSelectedTicket(res.data.data);
            }
        } catch (err) {
            popup.error(err.response?.data?.message || 'Failed to raise support ticket');
        } finally {
            setSubmitting(false);
        }
    };

    const handleReply = async (e) => {
        e.preventDefault();
        if (!selectedTicket || !replyText.trim() || sendingReply) return;

        setSendingReply(true);
        try {
            const res = await api.patch(`/support-tickets/${selectedTicket._id}`, {
                replyMessage: replyText.trim()
            });
            const updated = res.data?.data;
            if (updated) {
                setTickets((prev) => prev.map((t) => (t._id === updated._id ? updated : t)));
                setSelectedTicket(updated);
                setLiveNewInOpenTicket(0);
                markTicketSeen(updated);
            }
            setReplyText('');
            fetchNotifications({ force: true });
        } catch (err) {
            popup.error(err.response?.data?.message || 'Failed to send reply');
        } finally {
            setSendingReply(false);
        }
    };

    const handleStatusChange = async (ticketId, nextStatus) => {
        try {
            const res = await api.patch(`/support-tickets/${ticketId}`, { status: nextStatus });
            const updated = res.data?.data;
            if (updated) {
                setTickets((prev) => prev.map((t) => (t._id === updated._id ? updated : t)));
                setSelectedTicket(updated);
                popup.success(`Ticket marked as ${nextStatus.replace('_', ' ')}`, 'Status Updated');
                fetchNotifications({ force: true });
            }
        } catch (err) {
            popup.error(err.response?.data?.message || 'Failed to update ticket status');
        }
    };

    const normalizeWhatsApp = (raw) => {
        const digits = String(raw || '').replace(/\D/g, '');
        if (!digits) return null;
        return digits.length === 10 ? `91${digits}` : digits;
    };

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                        <LifeBuoy className="w-6 h-6 text-primary" />
                        <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                            {isSuperAdmin ? 'Super Admin Support Desk' : 'Support & Help Center'}
                        </h1>
                        {totalUnreadMessages > 0 && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-red-500 text-white shadow-md shadow-red-500/30 animate-pulse">
                                {totalUnreadMessages} New {totalUnreadMessages === 1 ? 'Message' : 'Messages'}
                            </span>
                        )}
                    </div>
                    <p className="text-sm text-text-muted mt-1">
                        {isSuperAdmin
                            ? 'Manage support tickets raised by academies & players. Connect directly and resolve issues.'
                            : 'Need help with subscriptions, tournaments, fees, or setup? Raise a ticket for our Super Admin team.'}
                    </p>
                </div>

                {!isSuperAdmin && (
                    <Button onClick={() => setShowNewForm(true)}>
                        <Plus className="w-4 h-4 mr-1.5" />
                        Raise Support Ticket
                    </Button>
                )}
            </div>

            {/* Filter Tabs */}
            <div className="flex flex-wrap gap-2">
                {[
                    { id: 'all', label: 'All Tickets' },
                    { id: 'open', label: 'Open' },
                    { id: 'in_progress', label: 'In Progress' },
                    { id: 'resolved', label: 'Resolved' },
                    { id: 'closed', label: 'Closed' }
                ].map((tab) => (
                    <button
                        key={tab.id}
                        type="button"
                        onClick={() => setStatusFilter(tab.id)}
                        className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                            statusFilter === tab.id
                                ? 'bg-primary text-[#171717] border-primary'
                                : 'bg-surface border-white/10 text-text-muted hover:text-white'
                        }`}
                    >
                        {tab.label}
                    </button>
                ))}
            </div>

            {/* Raise Ticket Modal */}
            {showNewForm && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
                    <Card className="w-full max-w-lg p-6 border-primary/30 max-h-[90vh] overflow-y-auto">
                        <div className="flex items-center justify-between mb-4">
                            <div>
                                <h2 className="text-lg font-bold text-white">Raise a Support Ticket</h2>
                                <p className="text-xs text-text-muted">
                                    Sent directly to the Super Admin team — we will connect with you to sort it out.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowNewForm(false)}
                                className="p-1.5 text-text-muted hover:text-white rounded-lg hover:bg-white/5 cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <form onSubmit={handleCreateTicket} className="space-y-4">
                            <div>
                                <label className="block text-xs font-medium text-text-muted mb-1">Subject *</label>
                                <input
                                    type="text"
                                    required
                                    value={subject}
                                    onChange={(e) => setSubject(e.target.value)}
                                    placeholder="e.g. Need help activating Pro subscription or bracket issue"
                                    className="w-full bg-surface-highlight border border-white/10 rounded-lg px-3.5 py-2 text-sm text-white focus:border-primary focus:outline-none"
                                />
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-xs font-medium text-text-muted mb-1">Category</label>
                                    <select
                                        value={category}
                                        onChange={(e) => setCategory(e.target.value)}
                                        className="w-full bg-surface-highlight border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:border-primary focus:outline-none"
                                    >
                                        {CATEGORIES.map((c) => (
                                            <option key={c} value={c}>{c}</option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-xs font-medium text-text-muted mb-1">Priority</label>
                                    <select
                                        value={priority}
                                        onChange={(e) => setPriority(e.target.value)}
                                        className="w-full bg-surface-highlight border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:border-primary focus:outline-none"
                                    >
                                        {PRIORITIES.map((p) => (
                                            <option key={p.value} value={p.value}>{p.label}</option>
                                        ))}
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label className="block text-xs font-medium text-text-muted mb-1">
                                    Contact Phone / WhatsApp (So Super Admin can connect with you)
                                </label>
                                <input
                                    type="tel"
                                    value={contactPhone}
                                    onChange={(e) => setContactPhone(e.target.value)}
                                    placeholder="e.g. 9876543210"
                                    className="w-full bg-surface-highlight border border-white/10 rounded-lg px-3.5 py-2 text-sm text-white focus:border-primary focus:outline-none"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-medium text-text-muted mb-1">Description *</label>
                                <textarea
                                    required
                                    rows={4}
                                    value={description}
                                    onChange={(e) => setDescription(e.target.value)}
                                    placeholder="Describe what you need help with..."
                                    className="w-full bg-surface-highlight border border-white/10 rounded-lg px-3.5 py-2 text-sm text-white focus:border-primary focus:outline-none"
                                />
                            </div>

                            <div className="flex justify-end gap-2.5 pt-2">
                                <Button type="button" variant="secondary" size="sm" onClick={() => setShowNewForm(false)}>
                                    Cancel
                                </Button>
                                <Button type="submit" size="sm" disabled={submitting || !subject.trim() || !description.trim()}>
                                    {submitting ? 'Submitting...' : 'Submit Ticket'}
                                </Button>
                            </div>
                        </form>
                    </Card>
                </div>
            )}

            {/* Tickets Workspace */}
            {loading ? (
                <Loader text="Loading support tickets..." />
            ) : tickets.length === 0 ? (
                <Card className="p-10 text-center space-y-3">
                    <LifeBuoy className="w-10 h-10 text-primary mx-auto" />
                    <h3 className="text-lg font-bold text-white">No Support Tickets Found</h3>
                    <p className="text-sm text-text-muted max-w-md mx-auto">
                        {isSuperAdmin
                            ? 'No support tickets match the selected filter right now.'
                            : 'If you need assistance from the Super Admin team, click Raise Support Ticket above and we will connect with you.'}
                    </p>
                    {!isSuperAdmin && (
                        <Button size="sm" onClick={() => setShowNewForm(true)}>
                            + Raise Support Ticket
                        </Button>
                    )}
                </Card>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* Ticket List */}
                    <div className="lg:col-span-5 space-y-3">
                        {tickets.map((t) => {
                            const active = selectedTicket?._id === t._id;
                            const unreadCount = getUnreadCount(t);
                            return (
                                <Card
                                    key={t._id}
                                    onClick={() => handleSelectTicket(t)}
                                    className={`p-4 cursor-pointer transition-all ${
                                        active
                                            ? 'border-primary bg-primary/5'
                                            : unreadCount > 0
                                            ? 'border-red-500/40 bg-red-500/[0.04] hover:border-red-400/60'
                                            : 'border-white/10 hover:border-white/25'
                                    }`}
                                >
                                    <div className="flex items-start justify-between gap-2 mb-1.5">
                                        <div className="flex items-center gap-2">
                                            <span className="font-mono text-xs font-bold text-primary">
                                                {t.ticketNumber}
                                            </span>
                                            {unreadCount > 0 && (
                                                <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-extrabold bg-red-500 text-white">
                                                    {unreadCount} new
                                                </span>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${PRIORITY_BADGE[t.priority] || PRIORITY_BADGE.medium}`}>
                                                {t.priority}
                                            </span>
                                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${STATUS_BADGE[t.status] || STATUS_BADGE.open}`}>
                                                {t.status.replace('_', ' ')}
                                            </span>
                                        </div>
                                    </div>
                                    <h3 className="font-bold text-white text-sm line-clamp-1">{t.subject}</h3>
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-muted mt-1.5">
                                        <span>{t.category}</span>
                                        {t.academyName && (
                                            <>
                                                <span>•</span>
                                                <span className="text-gray-300">{t.academyName}</span>
                                            </>
                                        )}
                                        <span>•</span>
                                        <span>{new Date(t.updatedAt || t.createdAt).toLocaleDateString('en-IN')}</span>
                                    </div>
                                </Card>
                            );
                        })}
                    </div>

                    {/* Selected Ticket Thread */}
                    <div className="lg:col-span-7">
                        {selectedTicket && (
                            <Card className="p-6 space-y-5 border-white/10">
                                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/10 pb-4">
                                    <div>
                                        <div className="flex flex-wrap items-center gap-2 mb-1">
                                            <span className="font-mono text-xs font-bold text-primary">
                                                {selectedTicket.ticketNumber}
                                            </span>
                                            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase border ${STATUS_BADGE[selectedTicket.status]}`}>
                                                {selectedTicket.status.replace('_', ' ')}
                                            </span>
                                            <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase border ${PRIORITY_BADGE[selectedTicket.priority]}`}>
                                                {selectedTicket.priority}
                                            </span>
                                        </div>
                                        <h2 className="text-lg sm:text-xl font-bold text-white">{selectedTicket.subject}</h2>
                                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-text-muted mt-1.5">
                                            {selectedTicket.academyName && (
                                                <span className="inline-flex items-center gap-1 text-primary/90">
                                                    <Building2 className="w-3.5 h-3.5" />
                                                    {selectedTicket.academyName}
                                                    {selectedTicket.tenantId ? ` (${selectedTicket.tenantId})` : ''}
                                                </span>
                                            )}
                                            <span>Raised by {selectedTicket.createdByName}</span>
                                        </div>
                                    </div>

                                    {isSuperAdmin && (
                                        <div className="flex flex-wrap gap-1.5">
                                            {selectedTicket.status !== 'in_progress' && selectedTicket.status !== 'resolved' && (
                                                <Button
                                                    size="sm"
                                                    variant="secondary"
                                                    onClick={() => handleStatusChange(selectedTicket._id, 'in_progress')}
                                                >
                                                    <Clock className="w-3.5 h-3.5 mr-1" />
                                                    In Progress
                                                </Button>
                                            )}
                                            {selectedTicket.status !== 'resolved' && (
                                                <Button
                                                    size="sm"
                                                    onClick={() => handleStatusChange(selectedTicket._id, 'resolved')}
                                                >
                                                    <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                                                    Resolve
                                                </Button>
                                            )}
                                            {selectedTicket.status !== 'closed' && (
                                                <Button
                                                    size="sm"
                                                    variant="ghost"
                                                    onClick={() => handleStatusChange(selectedTicket._id, 'closed')}
                                                >
                                                    Close
                                                </Button>
                                            )}
                                        </div>
                                    )}
                                </div>

                                {/* Direct Connect Strip for Super Admin */}
                                <div className="flex flex-wrap items-center gap-3 p-3 rounded-xl bg-background/60 border border-white/5 text-xs">
                                    {selectedTicket.createdByEmail && (
                                        <a
                                            href={`mailto:${selectedTicket.createdByEmail}?subject=${encodeURIComponent(`[${selectedTicket.ticketNumber}] ${selectedTicket.subject}`)}`}
                                            className="inline-flex items-center gap-1.5 text-gray-300 hover:text-primary"
                                        >
                                            <Mail className="w-3.5 h-3.5 text-primary" />
                                            {selectedTicket.createdByEmail}
                                        </a>
                                    )}
                                    {selectedTicket.contactPhone && (
                                        <>
                                            <a
                                                href={`tel:${selectedTicket.contactPhone}`}
                                                className="inline-flex items-center gap-1.5 text-gray-300 hover:text-primary"
                                            >
                                                <Phone className="w-3.5 h-3.5 text-primary" />
                                                {selectedTicket.contactPhone}
                                            </a>
                                            {normalizeWhatsApp(selectedTicket.contactPhone) && (
                                                <a
                                                    href={`https://wa.me/${normalizeWhatsApp(selectedTicket.contactPhone)}?text=${encodeURIComponent(`Hi ${selectedTicket.createdByName}, regarding your support ticket ${selectedTicket.ticketNumber} (${selectedTicket.subject}):`)}`}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/25 font-semibold"
                                                >
                                                    <MessageCircle className="w-3.5 h-3.5" />
                                                    Connect on WhatsApp
                                                </a>
                                            )}
                                        </>
                                    )}
                                </div>

                                {/* Live New Message Banner inside open ticket */}
                                {liveNewInOpenTicket > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setLiveNewInOpenTicket(0);
                                            markTicketSeen(selectedTicket);
                                            threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                                        }}
                                        className="w-full py-2 px-3 rounded-xl bg-primary/15 border border-primary/40 text-primary text-xs font-bold flex items-center justify-between hover:bg-primary/20 transition-colors cursor-pointer"
                                    >
                                        <span>
                                            {liveNewInOpenTicket} new {liveNewInOpenTicket === 1 ? 'message' : 'messages'} received
                                        </span>
                                        <span className="underline">Mark as read</span>
                                    </button>
                                )}

                                {/* Conversation Thread */}
                                <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                                    {(selectedTicket.messages || []).map((msg, idx) => {
                                        const isFromSuperAdmin = msg.senderRole === 'owner';
                                        return (
                                            <div
                                                key={msg._id || idx}
                                                className={`p-3.5 rounded-xl border text-sm ${
                                                    isFromSuperAdmin
                                                        ? 'bg-primary/10 border-primary/25 ml-4'
                                                        : 'bg-surface-highlight/60 border-white/10 mr-4'
                                                }`}
                                            >
                                                <div className="flex items-center justify-between gap-2 mb-1">
                                                    <span className="text-xs font-bold text-white flex items-center gap-1.5">
                                                        <MessageSquare className="w-3.5 h-3.5 text-primary" />
                                                        {msg.senderName}
                                                        <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-white/10 text-text-muted">
                                                            {isFromSuperAdmin ? 'Super Admin' : msg.senderRole}
                                                        </span>
                                                    </span>
                                                    <span className="text-[11px] text-text-muted">
                                                        {new Date(msg.createdAt).toLocaleString('en-IN', {
                                                            day: 'numeric',
                                                            month: 'short',
                                                            hour: '2-digit',
                                                            minute: '2-digit'
                                                        })}
                                                    </span>
                                                </div>
                                                <p className="text-gray-200 whitespace-pre-wrap leading-relaxed">
                                                    {msg.message}
                                                </p>
                                            </div>
                                        );
                                    })}
                                    <div ref={threadEndRef} />
                                </div>

                                {/* Reply Input */}
                                {selectedTicket.status !== 'closed' ? (
                                    <form onSubmit={handleReply} className="flex gap-2 pt-2 border-t border-white/10">
                                        <input
                                            type="text"
                                            value={replyText}
                                            onChange={(e) => setReplyText(e.target.value)}
                                            placeholder={
                                                isSuperAdmin
                                                    ? 'Reply to academy admin / user...'
                                                    : 'Add a follow-up message for Super Admin...'
                                            }
                                            className="flex-1 bg-surface-highlight border border-white/10 rounded-lg px-3.5 py-2 text-sm text-white focus:border-primary focus:outline-none"
                                        />
                                        <Button type="submit" size="sm" disabled={sendingReply || !replyText.trim()}>
                                            <Send className="w-3.5 h-3.5 mr-1.5" />
                                            {sendingReply ? 'Sending...' : 'Send'}
                                        </Button>
                                    </form>
                                ) : (
                                    <div className="p-3 rounded-xl bg-white/5 border border-white/10 text-xs text-text-muted flex items-center justify-between">
                                        <span className="inline-flex items-center gap-1.5">
                                            <AlertCircle className="w-3.5 h-3.5" />
                                            This ticket is closed.
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => handleStatusChange(selectedTicket._id, 'open')}
                                            className="text-primary hover:underline font-semibold cursor-pointer"
                                        >
                                            Reopen Ticket
                                        </button>
                                    </div>
                                )}
                            </Card>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
