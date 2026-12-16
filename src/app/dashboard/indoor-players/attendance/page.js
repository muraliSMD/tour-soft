"use client";

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
    Calendar,
    ChevronLeft,
    ChevronRight,
    Search,
    CheckCircle2,
    XCircle,
    Users,
    Save,
    BarChart3,
    CheckCheck,
    AlertCircle,
    Phone
} from 'lucide-react';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import useMemberStore from '@/store/useMemberStore';
import useBatchStore from '@/store/useBatchStore';
import useAttendanceStore from '@/store/useAttendanceStore';
import { mergeBatchOptions, getBatchLabel, matchesBatch } from '@/lib/batches';

function formatLocalDate(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function getLocalTodayStr() {
    return formatLocalDate(new Date());
}

function shiftDate(dateStr, deltaDays) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const next = new Date(y, m - 1, d + deltaDays);
    return formatLocalDate(next);
}

function getMemberJoinDateStr(member) {
    const raw = member?.joiningDate || member?.createdAt;
    if (!raw) return null;
    if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}/.test(raw)) {
        return raw.slice(0, 10);
    }
    const d = new Date(raw);
    return isNaN(d.getTime()) ? null : formatLocalDate(d);
}

export default function AttendancePage() {
    const { members, fetchMembers } = useMemberStore();
    const { customBatches, fetchBatches } = useBatchStore();
    const { fetchDailyAttendance, saveDailyAttendance } = useAttendanceStore();
    const todayStr = getLocalTodayStr();

    const [date, setDate] = useState(todayStr);
    const [batch, setBatch] = useState('morning');
    const [search, setSearch] = useState('');
    const [categoryFilter, setCategoryFilter] = useState('all');
    const [attendanceRecords, setAttendanceRecords] = useState({});
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
    const [feedback, setFeedback] = useState(null); // { type: 'success' | 'error', text: string }

    useEffect(() => {
        fetchMembers();
        fetchBatches();
    }, [fetchMembers, fetchBatches]);

    const batchOptions = useMemo(() => mergeBatchOptions(customBatches, members), [customBatches, members]);

    useEffect(() => {
        const load = async () => {
            setLoading(true);
            setFeedback(null);
            try {
                const records = await fetchDailyAttendance(date, batch);
                setAttendanceRecords(records);
                setHasUnsavedChanges(false);
            } catch (error) {
                console.error(error);
                setFeedback({ type: 'error', text: error.response?.data?.message || 'Failed to load attendance' });
            } finally {
                setLoading(false);
            }
        };
        load();
    }, [date, batch, fetchDailyAttendance]);

    const eligibleMembers = useMemo(() => {
        return members.filter(m => {
            if (m.type !== 'training' || !matchesBatch(m.batch, batch) || m.status !== 'active') return false;
            // Only include students who had already joined on or before the selected attendance date
            const joinDateStr = getMemberJoinDateStr(m);
            if (joinDateStr && joinDateStr > date) return false;
            return true;
        });
    }, [members, batch, date]);

    const filteredMembers = useMemo(() => {
        return eligibleMembers.filter(m => {
            if (categoryFilter !== 'all' && m.category !== categoryFilter) return false;
            if (!search.trim()) return true;
            const q = search.toLowerCase();
            return m.name?.toLowerCase().includes(q) || m.phone?.toLowerCase().includes(q);
        });
    }, [eligibleMembers, categoryFilter, search]);

    // Live KPI counts (Present / Absent only)
    const summary = useMemo(() => {
        let present = 0;
        let absent = 0;
        eligibleMembers.forEach(m => {
            const st = attendanceRecords[m._id] || 'absent';
            if (st === 'present') present++;
            else absent++;
        });
        const total = eligibleMembers.length;
        const rate = total > 0 ? Math.round((present / total) * 100) : 0;
        return { total, present, absent, rate };
    }, [eligibleMembers, attendanceRecords]);

    const handleStatusChange = (memberId, status) => {
        setAttendanceRecords(prev => ({
            ...prev,
            [memberId]: status
        }));
        setHasUnsavedChanges(true);
        setFeedback(null);
    };

    const handleMarkAll = (status) => {
        const next = { ...attendanceRecords };
        filteredMembers.forEach(m => {
            next[m._id] = status;
        });
        setAttendanceRecords(next);
        setHasUnsavedChanges(true);
        setFeedback(null);
    };

    const canSaveAttendance =
        Boolean(date) &&
        eligibleMembers.length > 0 &&
        hasUnsavedChanges &&
        Object.keys(attendanceRecords).length > 0;

    const handleSave = async () => {
        if (!canSaveAttendance || saving) return;
        setSaving(true);
        setFeedback(null);
        try {
            const records = eligibleMembers.map(m => ({
                member: m._id,
                status: attendanceRecords[m._id] || 'absent'
            }));

            await saveDailyAttendance(date, batch, records);
            setHasUnsavedChanges(false);
            setFeedback({ type: 'success', text: `Attendance saved for ${new Date(`${date}T00:00:00`).toLocaleDateString()} (${getBatchLabel(batch)}).` });
        } catch (error) {
            console.error(error);
            setFeedback({ type: 'error', text: error.response?.data?.message || 'Failed to save attendance' });
        } finally {
            setSaving(false);
        }
    };

    const formattedDateLabel = new Date(`${date}T00:00:00`).toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric'
    });

    return (
        <div className="space-y-6 pb-20 sm:pb-6">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <div className="flex items-center gap-2">
                        <h1 className="text-xl sm:text-2xl font-bold text-white">Daily Attendance</h1>
                        {hasUnsavedChanges && (
                            <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-yellow-500/15 text-yellow-400 border border-yellow-500/20">
                                Unsaved
                            </span>
                        )}
                    </div>
                    <p className="text-sm text-text-muted mt-0.5">{formattedDateLabel} · Quick court-side roll call</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <Link href="/dashboard/attendance/reports" className="flex-1 sm:flex-initial">
                        <Button variant="secondary" size="sm" className="w-full justify-center flex items-center gap-1.5">
                            <BarChart3 size={15} />
                            Monthly Reports
                        </Button>
                    </Link>
                    <Button
                        size="sm"
                        onClick={handleSave}
                        disabled={loading || saving || !canSaveAttendance}
                        title={!canSaveAttendance ? 'Select a date and mark at least one student to save attendance' : ''}
                        className="flex-1 sm:flex-initial justify-center flex items-center gap-1.5"
                    >
                        <Save size={15} />
                        {saving ? 'Saving...' : 'Save Attendance'}
                    </Button>
                </div>
            </div>

            {/* Feedback Toast */}
            {feedback && (
                <div className={`p-3.5 rounded-xl border flex items-center gap-2.5 text-sm ${
                    feedback.type === 'success'
                        ? 'bg-green-500/10 border-green-500/25 text-green-400'
                        : 'bg-red-500/10 border-red-500/25 text-red-400'
                }`}>
                    {feedback.type === 'success' ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
                    <span>{feedback.text}</span>
                </div>
            )}

            {/* Date & Batch Control Bar */}
            <Card className="p-4 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    {/* Date Stepper */}
                    <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                        <button
                            type="button"
                            onClick={() => setDate(shiftDate(date, -1))}
                            className="p-2.5 rounded-lg bg-background border border-white/10 text-text-muted hover:text-white hover:border-white/20 transition-colors"
                            title="Previous Day"
                        >
                            <ChevronLeft size={18} />
                        </button>
                        <div className="relative flex-1 sm:flex-initial">
                            <Calendar size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-primary pointer-events-none" />
                            <input
                                type="date"
                                value={date}
                                onChange={e => setDate(e.target.value)}
                                className="w-full sm:w-44 bg-background border border-white/10 rounded-lg pl-9 pr-3 py-2 text-sm text-white focus:outline-none focus:border-primary/50"
                            />
                        </div>
                        <button
                            type="button"
                            onClick={() => setDate(shiftDate(date, 1))}
                            className="p-2.5 rounded-lg bg-background border border-white/10 text-text-muted hover:text-white hover:border-white/20 transition-colors"
                            title="Next Day"
                        >
                            <ChevronRight size={18} />
                        </button>
                        {date !== todayStr && (
                            <button
                                type="button"
                                onClick={() => setDate(todayStr)}
                                className="px-3 py-2 rounded-lg text-xs font-medium bg-primary/15 text-primary hover:bg-primary/25 transition-colors"
                            >
                                Today
                            </button>
                        )}
                    </div>

                    {/* Batch Selector Pills */}
                    <div className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-background border border-white/10 w-full lg:w-auto">
                        {batchOptions.map((b) => (
                            <button
                                key={b.value}
                                type="button"
                                onClick={() => setBatch(b.value)}
                                title={b.label}
                                className={`px-3 py-2 rounded-lg text-xs font-medium transition-all whitespace-nowrap cursor-pointer ${
                                    batch === b.value
                                        ? 'bg-primary text-[#171717] font-semibold shadow'
                                        : 'text-text-muted hover:text-white'
                                }`}
                            >
                                {b.shortLabel}
                            </button>
                        ))}
                    </div>
                </div>
            </Card>

            {/* Live Attendance KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                <Card className="p-4">
                    <div className="flex items-center justify-between text-xs text-text-muted uppercase">
                        <span>Total Batch</span>
                        <Users size={15} className="text-primary" />
                    </div>
                    <div className="text-2xl font-bold text-white mt-1">{summary.total}</div>
                    <div className="mt-2 h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
                        <div
                            className="h-full bg-gradient-to-r from-green-500 to-primary transition-all duration-300"
                            style={{ width: `${summary.rate}%` }}
                        />
                    </div>
                    <div className="text-[11px] text-text-muted mt-1">{summary.rate}% attendance</div>
                </Card>

                <Card className="p-4 border-green-500/15">
                    <div className="flex items-center justify-between text-xs text-text-muted uppercase">
                        <span>Present</span>
                        <CheckCircle2 size={15} className="text-green-400" />
                    </div>
                    <div className="text-2xl font-bold text-green-400 mt-1">{summary.present}</div>
                    <div className="text-[11px] text-text-muted mt-1">Checked in</div>
                </Card>

                <Card className="p-4 border-red-500/15">
                    <div className="flex items-center justify-between text-xs text-text-muted uppercase">
                        <span>Absent</span>
                        <XCircle size={15} className="text-red-400" />
                    </div>
                    <div className="text-2xl font-bold text-red-400 mt-1">{summary.absent}</div>
                    <div className="text-[11px] text-text-muted mt-1">Not present</div>
                </Card>
            </div>

            {/* Search, Filter & One-Tap Bulk Actions */}
            <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between bg-surface border border-white/5 rounded-xl p-3 sm:p-4">
                <div className="flex flex-col sm:flex-row gap-2.5 flex-1">
                    <div className="relative flex-1">
                        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
                        <input
                            type="text"
                            placeholder="Search student name or phone..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="w-full bg-background border border-white/10 rounded-lg pl-9 pr-3 py-2 text-sm text-white focus:outline-none focus:border-primary/50"
                        />
                    </div>
                    <select
                        value={categoryFilter}
                        onChange={(e) => setCategoryFilter(e.target.value)}
                        className="bg-background border border-white/10 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-primary/50"
                    >
                        <option value="all">All Categories</option>
                        <option value="children">Children</option>
                        <option value="adult">Adult</option>
                    </select>
                </div>

                {filteredMembers.length > 0 && (
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => handleMarkAll('present')}
                            className="flex-1 md:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-green-500/10 hover:bg-green-500/20 text-green-400 border border-green-500/20 transition-colors"
                        >
                            <CheckCheck size={14} />
                            Mark All Present
                        </button>
                        <button
                            type="button"
                            onClick={() => handleMarkAll('absent')}
                            className="flex-1 md:flex-initial inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-red-500/10 hover:bg-red-500/20 text-red-400 border border-red-500/20 transition-colors"
                        >
                            <XCircle size={14} />
                            Reset Absent
                        </button>
                    </div>
                )}
            </div>

            {/* Roll Call List */}
            <Card className="p-0 overflow-hidden">
                {loading ? (
                    <div className="p-10 text-center text-sm text-text-muted">Loading attendance records...</div>
                ) : filteredMembers.length === 0 ? (
                    <div className="p-10 text-center space-y-2">
                        <p className="text-white font-medium">No active training students in {getBatchLabel(batch)}</p>
                        <p className="text-xs text-text-muted">
                            Add training students under Indoor Players to track their daily attendance.
                        </p>
                    </div>
                ) : (
                    <div className="divide-y divide-white/5">
                        {filteredMembers.map((member) => {
                            const status = attendanceRecords[member._id] || 'absent';
                            return (
                                <div
                                    key={member._id}
                                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/[0.02] transition-colors"
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className={`w-10 h-10 flex-shrink-0 rounded-full flex items-center justify-center font-bold text-sm border ${
                                            status === 'present' ? 'bg-green-500/15 border-green-500/30 text-green-400' :
                                            'bg-white/5 border-white/10 text-text-muted'
                                        }`}>
                                            {member.name?.charAt(0).toUpperCase() || 'S'}
                                        </div>
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2">
                                                <span className="font-semibold text-white truncate">{member.name}</span>
                                                <span className="px-2 py-0.5 rounded-full text-[10px] font-medium capitalize bg-white/5 text-text-muted">
                                                    {member.category}
                                                </span>
                                            </div>
                                            {member.phone && (
                                                <a
                                                    href={`tel:${member.phone}`}
                                                    className="inline-flex items-center gap-1 text-xs text-text-muted hover:text-primary mt-0.5"
                                                >
                                                    <Phone size={11} />
                                                    {member.phone}
                                                </a>
                                            )}
                                        </div>
                                    </div>

                                    {/* Tactile Present / Absent Toggle Group */}
                                    <div className="grid grid-cols-2 gap-2 sm:w-auto sm:flex">
                                        <button
                                            type="button"
                                            onClick={() => handleStatusChange(member._id, 'present')}
                                            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold border transition-all ${
                                                status === 'present'
                                                    ? 'bg-green-500 text-white border-green-500 shadow-lg shadow-green-500/20'
                                                    : 'bg-background text-text-muted border-white/10 hover:border-green-500/50 hover:text-green-400'
                                            }`}
                                        >
                                            Present
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleStatusChange(member._id, 'absent')}
                                            className={`min-h-[40px] px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold border transition-all ${
                                                status === 'absent'
                                                    ? 'bg-red-500 text-white border-red-500 shadow-lg shadow-red-500/20'
                                                    : 'bg-background text-text-muted border-white/10 hover:border-red-500/50 hover:text-red-400'
                                            }`}
                                        >
                                            Absent
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </Card>

            {/* Sticky Mobile Save Bar when unsaved changes exist */}
            {hasUnsavedChanges && eligibleMembers.length > 0 && (
                <div className="fixed bottom-4 left-4 right-4 sm:hidden z-40">
                    <Button
                        onClick={handleSave}
                        disabled={saving || !canSaveAttendance}
                        className="w-full py-3 shadow-2xl shadow-primary/30 justify-center flex items-center gap-2"
                    >
                        <Save size={16} />
                        {saving ? 'Saving Attendance...' : `Save Attendance (${summary.present}P · ${summary.absent}A)`}
                    </Button>
                </div>
            )}
        </div>
    );
}
