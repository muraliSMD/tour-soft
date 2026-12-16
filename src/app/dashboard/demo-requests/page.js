"use client";

import React, { useEffect, useState } from 'react';
import { Search, Phone, Mail, Building2, Calendar, Trash2, MapPin } from 'lucide-react';
import Card from '@/components/ui/Card';
import Loader from '@/components/ui/Loader';
import api from '@/lib/axios';
import { popup } from '@/store/usePopupStore';
import useAuthStore from '@/store/useAuthStore';

const STATUS_OPTIONS = [
    { value: 'new', label: 'New', style: 'bg-blue-500/15 text-blue-400 border-blue-500/20' },
    { value: 'contacted', label: 'Contacted', style: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/20' },
    { value: 'demo_scheduled', label: 'Demo Scheduled', style: 'bg-purple-500/15 text-purple-400 border-purple-500/20' },
    { value: 'converted', label: 'Converted', style: 'bg-green-500/15 text-green-400 border-green-500/20' },
    { value: 'closed', label: 'Closed', style: 'bg-white/10 text-text-muted border-white/10' }
];

export default function DemoRequestsPage() {
    const { user } = useAuthStore();
    const [requests, setRequests] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [error, setError] = useState('');

    useEffect(() => {
        const fetchRequests = async () => {
            try {
                const res = await api.get('/demo-requests');
                setRequests(res.data?.data || []);
            } catch (err) {
                setError(err.response?.data?.message || 'Failed to load demo requests');
            } finally {
                setLoading(false);
            }
        };
        if (user?.role === 'owner') {
            fetchRequests();
        } else {
            setLoading(false);
        }
    }, [user?.role]);

    const handleStatusChange = async (id, nextStatus) => {
        try {
            const res = await api.put(`/demo-requests/${id}`, { status: nextStatus });
            setRequests(prev => prev.map(r => r._id === id ? res.data.data : r));
        } catch (err) {
            popup.error(err.response?.data?.message || 'Failed to update status');
        }
    };

    const handleDelete = async (id) => {
        const confirmed = await popup.confirm({
            title: 'Delete Demo Request',
            message: 'Are you sure you want to delete this demo request? This action cannot be undone.',
            confirmText: 'Delete',
            type: 'danger'
        });
        if (!confirmed) return;
        try {
            await api.delete(`/demo-requests/${id}`);
            setRequests(prev => prev.filter(r => r._id !== id));
            popup.success('Demo request deleted successfully.', 'Deleted');
        } catch (err) {
            popup.error(err.response?.data?.message || 'Failed to delete request');
        }
    };

    if (loading) return <Loader text="Loading Demo Requests..." />;

    if (user?.role !== 'owner') {
        return (
            <Card className="p-8 text-center text-red-400">
                Access Denied. Only Platform Owners can view demo requests.
            </Card>
        );
    }

    const filtered = requests.filter((r) => {
        if (statusFilter !== 'all' && r.status !== statusFilter) return false;
        if (!search.trim()) return true;
        const q = search.toLowerCase();
        return (
            r.name?.toLowerCase().includes(q) ||
            r.email?.toLowerCase().includes(q) ||
            r.phone?.toLowerCase().includes(q) ||
            r.academyName?.toLowerCase().includes(q) ||
            r.city?.toLowerCase().includes(q) ||
            r.plan?.toLowerCase().includes(q)
        );
    });

    const countByStatus = (s) => requests.filter(r => r.status === s).length;

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-xl sm:text-2xl font-bold text-white">Demo & Onboarding Requests</h1>
                <p className="text-sm text-text-muted mt-1">
                    Inbound inquiries from academies clicking Get Started or Start Free Trial on the Pricing page.
                </p>
            </div>

            {error && (
                <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                    {error}
                </div>
            )}

            {/* Stats */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <Card className="p-4">
                    <div className="text-xs text-text-muted uppercase">Total Leads</div>
                    <div className="text-2xl font-bold text-white mt-1">{requests.length}</div>
                </Card>
                <Card className="p-4">
                    <div className="text-xs text-text-muted uppercase">New</div>
                    <div className="text-2xl font-bold text-blue-400 mt-1">{countByStatus('new')}</div>
                </Card>
                <Card className="p-4">
                    <div className="text-xs text-text-muted uppercase">Demo Scheduled</div>
                    <div className="text-2xl font-bold text-purple-400 mt-1">{countByStatus('demo_scheduled')}</div>
                </Card>
                <Card className="p-4">
                    <div className="text-xs text-text-muted uppercase">Converted</div>
                    <div className="text-2xl font-bold text-green-400 mt-1">{countByStatus('converted')}</div>
                </Card>
            </div>

            {/* Filters */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-surface border border-white/5 rounded-xl p-3 sm:p-4">
                <div className="relative md:col-span-2">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" size={18} />
                    <input
                        type="text"
                        placeholder="Search by name, academy, city, phone, or email..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="w-full bg-background border border-white/10 rounded-lg pl-10 pr-4 py-2 text-sm text-white focus:outline-none focus:border-primary/50"
                    />
                </div>
                <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="w-full bg-background border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-primary/50"
                >
                    <option value="all">All Statuses</option>
                    {STATUS_OPTIONS.map(s => (
                        <option key={s.value} value={s.value}>{s.label}</option>
                    ))}
                </select>
            </div>

            {/* Empty State */}
            {filtered.length === 0 ? (
                <Card className="p-10 text-center text-text-muted text-sm">
                    No demo requests found.
                </Card>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {filtered.map((req) => (
                        <Card key={req._id} className="p-5 flex flex-col justify-between gap-4">
                            <div className="space-y-3">
                                <div className="flex items-start justify-between gap-3">
                                    <div className="min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h3 className="text-base sm:text-lg font-bold text-white truncate">{req.name}</h3>
                                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                                req.plan === 'Pro'
                                                    ? 'bg-primary/20 text-primary'
                                                    : 'bg-white/10 text-white'
                                            }`}>
                                                {req.plan} Plan
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-1.5 text-xs text-text-muted mt-1">
                                            <Building2 size={13} className="text-primary flex-shrink-0" />
                                            <span className="truncate font-medium text-white/90">{req.academyName}</span>
                                            <span>·</span>
                                            <MapPin size={12} className="flex-shrink-0" />
                                            <span>{req.city}</span>
                                        </div>
                                    </div>
                                    <button
                                        onClick={() => handleDelete(req._id)}
                                        className="p-1.5 text-text-muted hover:text-red-400 hover:bg-white/5 rounded-lg transition-colors flex-shrink-0"
                                        title="Delete request"
                                    >
                                        <Trash2 size={16} />
                                    </button>
                                </div>

                                <div className="flex flex-wrap gap-3 text-xs">
                                    <a
                                        href={`tel:${req.phone}`}
                                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-background border border-white/10 text-white hover:border-primary/50"
                                    >
                                        <Phone size={12} className="text-green-400" />
                                        {req.phone}
                                    </a>
                                    <a
                                        href={`mailto:${req.email}`}
                                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-background border border-white/10 text-white hover:border-primary/50 truncate max-w-full"
                                    >
                                        <Mail size={12} className="text-primary flex-shrink-0" />
                                        <span className="truncate">{req.email}</span>
                                    </a>
                                    {req.preferredDate && (
                                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-background border border-white/10 text-text-muted">
                                            <Calendar size={12} />
                                            Demo: {req.preferredDate}
                                        </span>
                                    )}
                                </div>

                                {req.message && (
                                    <p className="text-xs text-text-muted bg-background/60 p-3 rounded-lg border border-white/5">
                                        &ldquo;{req.message}&rdquo;
                                    </p>
                                )}
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/5">
                                <span className="text-[11px] text-text-muted">
                                    Submitted {new Date(req.createdAt).toLocaleString()}
                                </span>
                                <select
                                    value={req.status}
                                    onChange={(e) => handleStatusChange(req._id, e.target.value)}
                                    className="bg-background border border-white/10 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-primary"
                                >
                                    {STATUS_OPTIONS.map(s => (
                                        <option key={s.value} value={s.value}>{s.label}</option>
                                    ))}
                                </select>
                            </div>
                        </Card>
                    ))}
                </div>
            )}
        </div>
    );
}
