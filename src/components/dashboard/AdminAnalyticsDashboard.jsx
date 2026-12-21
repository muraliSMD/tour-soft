"use client";

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
    Trophy,
    Users,
    IndianRupee,
    Activity,
    Tv,
    Plus,
    Settings,
    Calendar,
    Building2,
    ArrowRight,
    BarChart3,
    PieChart,
    CheckCircle2
} from 'lucide-react';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import api from '@/lib/axios';

function formatCurrency(val) {
    const num = Number(val) || 0;
    return `₹${num.toLocaleString('en-IN')}`;
}

function getCurrentMonthKey() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(monthKey) {
    const [y, m] = monthKey.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString('en-IN', {
        month: 'long',
        year: 'numeric'
    });
}

function formatBatchLabel(batch) {
    if (!batch) return 'Unassigned';
    return String(batch)
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Reusable SVG Donut Chart (zero external dependencies)
 */
function DonutChart({ segments, centerValue, centerLabel, size = 160, strokeWidth = 20 }) {
    const radius = (size - strokeWidth) / 2;
    const circumference = 2 * Math.PI * radius;
    const total = segments.reduce((sum, seg) => sum + (seg.value || 0), 0);

    let accumulated = 0;

    return (
        <div className="relative flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
                <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="transparent"
                    stroke="rgba(255,255,255,0.08)"
                    strokeWidth={strokeWidth}
                />
                {total > 0 &&
                    segments.map((seg) => {
                        if (!seg.value) return null;
                        const fraction = seg.value / total;
                        const dash = fraction * circumference;
                        const gap = circumference - dash;
                        const offset = -accumulated * circumference;
                        accumulated += fraction;

                        return (
                            <circle
                                key={seg.label}
                                cx={size / 2}
                                cy={size / 2}
                                r={radius}
                                fill="transparent"
                                stroke={seg.color}
                                strokeWidth={strokeWidth}
                                strokeDasharray={`${dash} ${gap}`}
                                strokeDashoffset={offset}
                                strokeLinecap="butt"
                                className="transition-all duration-500"
                            />
                        );
                    })}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-3">
                <span className="text-2xl font-extrabold text-white leading-none">{centerValue}</span>
                <span className="text-[11px] text-text-muted mt-1">{centerLabel}</span>
            </div>
        </div>
    );
}

export default function AdminAnalyticsDashboard({
    user,
    academies = [],
    tournaments = [],
    matches = [],
    to
}) {
    const [members, setMembers] = useState([]);
    const [feeSummary, setFeeSummary] = useState(null);
    const [attendanceSessions, setAttendanceSessions] = useState([]);
    const [loadingAnalytics, setLoadingAnalytics] = useState(true);
    const monthKey = useMemo(() => getCurrentMonthKey(), []);

    useEffect(() => {
        let cancelled = false;
        const fetchAnalytics = async () => {
            setLoadingAnalytics(true);
            try {
                const [membersRes, feesRes, attendanceRes] = await Promise.allSettled([
                    api.get('/members'),
                    api.get(`/fees?month=${monthKey}`),
                    api.get(`/attendance?month=${monthKey}`)
                ]);

                if (cancelled) return;

                if (membersRes.status === 'fulfilled') {
                    const data = membersRes.value.data;
                    setMembers(Array.isArray(data) ? data : (data?.data || []));
                }
                if (feesRes.status === 'fulfilled') {
                    setFeeSummary(feesRes.value.data?.summary || null);
                }
                if (attendanceRes.status === 'fulfilled') {
                    const data = attendanceRes.value.data;
                    setAttendanceSessions(Array.isArray(data) ? data : []);
                }
            } catch (err) {
                console.error('Failed to load admin dashboard analytics:', err);
            } finally {
                if (!cancelled) setLoadingAnalytics(false);
            }
        };

        fetchAnalytics();
        return () => {
            cancelled = true;
        };
    }, [monthKey]);

    const primaryAcademy = academies[0] || null;

    // --- Tournament Analytics ---
    const tournamentStats = useMemo(() => {
        const list = Array.isArray(tournaments) ? tournaments : [];
        const active = list.filter((t) => t.status === 'Active').length;
        const draft = list.filter((t) => t.status === 'Draft').length;
        const completed = list.filter((t) => t.status === 'Completed').length;

        const eventCounts = {};
        list.forEach((t) => {
            const label = t.event || t.format || 'General';
            eventCounts[label] = (eventCounts[label] || 0) + 1;
        });

        const topEvents = Object.entries(eventCounts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5);

        return { total: list.length, active, draft, completed, topEvents };
    }, [tournaments]);

    // --- Match Analytics ---
    const matchStats = useMemo(() => {
        const list = Array.isArray(matches) ? matches : [];
        const completed = list.filter((m) => m.status === 'completed').length;
        const inProgress = list.filter((m) => m.status === 'in-progress').length;
        const scheduled = Math.max(0, list.length - completed - inProgress);
        return { total: list.length, completed, inProgress, scheduled };
    }, [matches]);

    // --- Member / Batch Analytics ---
    const memberStats = useMemo(() => {
        const list = Array.isArray(members) ? members : [];
        const activeMembers = list.filter((m) => m.status !== 'inactive');
        const trainingCount = activeMembers.filter((m) => m.type === 'training').length;
        const playerCount = activeMembers.length - trainingCount;

        const batchMap = {};
        activeMembers.forEach((m) => {
            const label = formatBatchLabel(m.batch);
            batchMap[label] = (batchMap[label] || 0) + 1;
        });
        const batches = Object.entries(batchMap)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 6);

        return {
            total: activeMembers.length,
            trainingCount,
            playerCount,
            batches
        };
    }, [members]);

    // --- Fee Collection Analytics ---
    const feeStats = useMemo(() => {
        const expected = feeSummary?.totalExpected || 0;
        const collected = feeSummary?.totalCollected || 0;
        const pending = feeSummary?.totalPending || 0;
        const rate = expected > 0 ? Math.round((collected / expected) * 100) : 0;

        return {
            expected,
            collected,
            pending,
            rate,
            paidCount: feeSummary?.paidCount || 0,
            partialCount: feeSummary?.partialCount || 0,
            pendingCount: feeSummary?.pendingCount || 0
        };
    }, [feeSummary]);

    // --- Attendance Trend (Recent Recorded Days in Current Month) ---
    const attendanceTrend = useMemo(() => {
        const byDay = {};
        (attendanceSessions || []).forEach((session) => {
            if (!session?.date) return;
            const d = new Date(session.date);
            if (Number.isNaN(d.getTime())) return;
            const key = d.toISOString().split('T')[0];
            if (!byDay[key]) {
                byDay[key] = {
                    dateKey: key,
                    label: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
                    present: 0,
                    absent: 0
                };
            }
            (session.records || []).forEach((rec) => {
                if (rec.status === 'present') byDay[key].present += 1;
                else if (rec.status === 'absent') byDay[key].absent += 1;
            });
        });

        const days = Object.values(byDay)
            .sort((a, b) => a.dateKey.localeCompare(b.dateKey))
            .slice(-10);

        const totalPresent = days.reduce((sum, d) => sum + d.present, 0);
        const totalMarked = days.reduce((sum, d) => sum + d.present + d.absent, 0);
        const avgRate = totalMarked > 0 ? Math.round((totalPresent / totalMarked) * 100) : 0;
        const maxDayTotal = Math.max(1, ...days.map((d) => d.present + d.absent));

        return { days, avgRate, totalMarked, maxDayTotal };
    }, [attendanceSessions]);

    const recentTournaments = (tournaments || []).slice(0, 4);

    return (
        <div className="space-y-8">
            {/* Header & Primary Academy Bar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                    {primaryAcademy ? (
                        primaryAcademy.logo && primaryAcademy.logo !== 'no-photo.jpg' ? (
                            <img
                                src={primaryAcademy.logo}
                                alt={primaryAcademy.name}
                                className="h-14 w-14 rounded-xl object-cover border border-white/10 shrink-0"
                            />
                        ) : (
                            <div className="h-14 w-14 rounded-xl bg-surface-highlight flex items-center justify-center text-xl font-bold text-primary border border-white/10 shrink-0">
                                {primaryAcademy.name.charAt(0).toUpperCase()}
                            </div>
                        )
                    ) : (
                        <div className="h-14 w-14 rounded-xl bg-primary/15 flex items-center justify-center text-primary border border-primary/25 shrink-0">
                            <Building2 className="w-6 h-6" />
                        </div>
                    )}
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                            <h1 className="text-xl sm:text-2xl font-bold text-white truncate">
                                {primaryAcademy?.name || 'Academy Admin Dashboard'}
                            </h1>
                            {primaryAcademy?.location?.city && (
                                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/5 text-text-muted border border-white/10">
                                    {primaryAcademy.location.city}
                                </span>
                            )}
                        </div>
                        <p className="text-sm text-text-muted mt-0.5">
                            Welcome back, {user?.name || 'Admin'} — Academy overview &amp; live analytics
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                    {primaryAcademy && (
                        <Link href={`/dashboard/academies/${primaryAcademy.slug || primaryAcademy._id}`}>
                            <Button size="sm" variant="secondary">
                                <Settings className="w-4 h-4 mr-1.5" />
                                Manage Academy
                            </Button>
                        </Link>
                    )}
                    <Link href={to('/tournaments/create')}>
                        <Button size="sm">
                            <Plus className="w-4 h-4 mr-1.5" />
                            Create Tournament
                        </Button>
                    </Link>
                    <Link href={to('/live-tv')} target="_blank" rel="noopener noreferrer">
                        <Button size="sm" className="bg-red-600 hover:bg-red-500 text-white border-0">
                            <Tv className="w-4 h-4 mr-1.5" />
                            Live TV
                        </Button>
                    </Link>
                </div>
            </div>

            {/* If admin manages multiple academies, show compact switcher pills */}
            {academies.length > 1 && (
                <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-text-muted mr-1">Your Academies:</span>
                    {academies.map((academy) => (
                        <Link
                            key={academy._id}
                            href={`/dashboard/academies/${academy.slug || academy._id}`}
                            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-surface border border-white/10 hover:border-primary/40 text-xs font-medium text-white transition-colors"
                        >
                            <Building2 className="w-3.5 h-3.5 text-primary" />
                            <span>{academy.name}</span>
                            <ArrowRight className="w-3 h-3 text-text-muted" />
                        </Link>
                    ))}
                </div>
            )}

            {/* Top KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
                <Card className="p-5 border-white/10">
                    <div className="flex items-center justify-between mb-3">
                        <span className="text-xs sm:text-sm font-medium text-text-muted">Tournaments</span>
                        <div className="w-9 h-9 rounded-lg bg-primary/15 text-primary flex items-center justify-center">
                            <Trophy className="w-4 h-4" />
                        </div>
                    </div>
                    <div className="text-2xl sm:text-3xl font-extrabold text-white">{tournamentStats.total}</div>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-text-muted">
                        <span className="text-green-400 font-semibold">{tournamentStats.active} Live</span>
                        <span>•</span>
                        <span className="text-amber-300">{tournamentStats.draft} Open</span>
                        <span>•</span>
                        <span>{tournamentStats.completed} Done</span>
                    </div>
                </Card>

                <Card className="p-5 border-white/10">
                    <div className="flex items-center justify-between mb-3">
                        <span className="text-xs sm:text-sm font-medium text-text-muted">Indoor Players</span>
                        <div className="w-9 h-9 rounded-lg bg-blue-500/15 text-blue-400 flex items-center justify-center">
                            <Users className="w-4 h-4" />
                        </div>
                    </div>
                    <div className="text-2xl sm:text-3xl font-extrabold text-white">
                        {loadingAnalytics ? '—' : memberStats.total}
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-text-muted">
                        <span className="text-blue-400 font-semibold">{memberStats.trainingCount} Training</span>
                        <span>•</span>
                        <span className="text-purple-300">{memberStats.playerCount} Players</span>
                    </div>
                </Card>

                <Card className="p-5 border-white/10">
                    <div className="flex items-center justify-between mb-3">
                        <span className="text-xs sm:text-sm font-medium text-text-muted">Fees Collected</span>
                        <div className="w-9 h-9 rounded-lg bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
                            <IndianRupee className="w-4 h-4" />
                        </div>
                    </div>
                    <div className="text-2xl sm:text-3xl font-extrabold text-white">
                        {loadingAnalytics ? '—' : formatCurrency(feeStats.collected)}
                    </div>
                    <div className="mt-2 flex items-center justify-between text-[11px] text-text-muted">
                        <span>of {formatCurrency(feeStats.expected)}</span>
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 font-bold">
                            {feeStats.rate}%
                        </span>
                    </div>
                </Card>

                <Card className="p-5 border-white/10">
                    <div className="flex items-center justify-between mb-3">
                        <span className="text-xs sm:text-sm font-medium text-text-muted">Total Matches</span>
                        <div className="w-9 h-9 rounded-lg bg-amber-500/15 text-amber-400 flex items-center justify-center">
                            <Activity className="w-4 h-4" />
                        </div>
                    </div>
                    <div className="text-2xl sm:text-3xl font-extrabold text-white">{matchStats.total}</div>
                    <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-text-muted">
                        <span className="text-green-400 font-semibold">{matchStats.completed} Completed</span>
                        <span>•</span>
                        <span className="text-blue-400">{matchStats.inProgress} Live</span>
                    </div>
                </Card>
            </div>

            {/* Data Visualizations Grid (2x2) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* 1. Monthly Fee Collection Donut */}
                <Card className="p-6 border-white/10 flex flex-col justify-between">
                    <div className="flex items-center justify-between mb-5">
                        <div>
                            <h2 className="text-base font-bold text-white flex items-center gap-2">
                                <PieChart className="w-4 h-4 text-emerald-400" />
                                Fee Collection — {formatMonthLabel(monthKey)}
                            </h2>
                            <p className="text-xs text-text-muted mt-0.5">
                                Collected vs pending dues across active members
                            </p>
                        </div>
                        <Link href={to('/fees')} className="text-xs font-semibold text-primary hover:underline">
                            Manage Fees →
                        </Link>
                    </div>

                    <div className="flex flex-col sm:flex-row items-center gap-6 my-auto">
                        <DonutChart
                            centerValue={`${feeStats.rate}%`}
                            centerLabel="Collected"
                            segments={[
                                { label: 'Collected', value: feeStats.collected, color: '#10b981' },
                                { label: 'Pending', value: feeStats.pending, color: '#f59e0b' }
                            ]}
                        />

                        <div className="flex-1 w-full space-y-3">
                            <div className="flex items-center justify-between p-3 rounded-lg bg-white/[0.03] border border-white/5">
                                <div className="flex items-center gap-2.5">
                                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                                    <div>
                                        <div className="text-xs text-text-muted">Collected</div>
                                        <div className="text-sm font-bold text-white">{formatCurrency(feeStats.collected)}</div>
                                    </div>
                                </div>
                                <span className="text-xs text-emerald-400 font-semibold">
                                    {feeStats.paidCount} paid
                                </span>
                            </div>

                            <div className="flex items-center justify-between p-3 rounded-lg bg-white/[0.03] border border-white/5">
                                <div className="flex items-center gap-2.5">
                                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                                    <div>
                                        <div className="text-xs text-text-muted">Pending Due</div>
                                        <div className="text-sm font-bold text-white">{formatCurrency(feeStats.pending)}</div>
                                    </div>
                                </div>
                                <span className="text-xs text-amber-400 font-semibold">
                                    {feeStats.pendingCount} pending{feeStats.partialCount > 0 ? `, ${feeStats.partialCount} partial` : ''}
                                </span>
                            </div>
                        </div>
                    </div>
                </Card>

                {/* 2. Attendance Trend Bar Chart */}
                <Card className="p-6 border-white/10 flex flex-col justify-between">
                    <div className="flex items-center justify-between mb-5">
                        <div>
                            <h2 className="text-base font-bold text-white flex items-center gap-2">
                                <BarChart3 className="w-4 h-4 text-blue-400" />
                                Attendance Trend — {formatMonthLabel(monthKey)}
                            </h2>
                            <p className="text-xs text-text-muted mt-0.5">
                                Recent recorded sessions (Present vs Absent)
                            </p>
                        </div>
                        <div className="flex items-center gap-2">
                            {attendanceTrend.totalMarked > 0 && (
                                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-blue-500/15 text-blue-300 border border-blue-500/25">
                                    {attendanceTrend.avgRate}% Avg
                                </span>
                            )}
                            <Link href={to('/attendance/reports')} className="text-xs font-semibold text-primary hover:underline">
                                Reports →
                            </Link>
                        </div>
                    </div>

                    {attendanceTrend.days.length === 0 ? (
                        <div className="flex-1 flex flex-col items-center justify-center py-8 text-center">
                            <p className="text-sm text-text-muted mb-3">No attendance recorded yet for this month.</p>
                            <Link href={to('/indoor-players/attendance')}>
                                <Button size="sm" variant="secondary">Mark Attendance</Button>
                            </Link>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            <div className="h-44 flex items-end gap-2 sm:gap-3 pt-4 px-1">
                                {attendanceTrend.days.map((day) => {
                                    const total = day.present + day.absent;
                                    const totalHeightPct = Math.max(8, Math.round((total / attendanceTrend.maxDayTotal) * 100));
                                    const presentRatio = total > 0 ? (day.present / total) * 100 : 0;

                                    return (
                                        <div
                                            key={day.dateKey}
                                            className="flex-1 flex flex-col items-center h-full justify-end group"
                                            title={`${day.label}: ${day.present} Present, ${day.absent} Absent`}
                                        >
                                            <span className="text-[10px] text-text-muted mb-1 opacity-80 group-hover:text-white font-semibold">
                                                {day.present}/{total}
                                            </span>
                                            <div
                                                className="w-full max-w-[34px] rounded-t-md overflow-hidden bg-red-500/40 border border-white/10 flex flex-col justify-end transition-all duration-500"
                                                style={{ height: `${totalHeightPct}%` }}
                                            >
                                                <div
                                                    className="w-full bg-gradient-to-t from-blue-600 to-cyan-400 transition-all duration-500"
                                                    style={{ height: `${presentRatio}%` }}
                                                />
                                            </div>
                                            <span className="text-[10px] text-text-muted mt-1.5 truncate max-w-full">
                                                {day.label}
                                            </span>
                                        </div>
                                    );
                                })}
                            </div>
                            <div className="flex items-center justify-end gap-4 text-[11px] text-text-muted pt-1 border-t border-white/5">
                                <span className="inline-flex items-center gap-1.5">
                                    <span className="w-2.5 h-2.5 rounded-sm bg-cyan-400" />
                                    Present
                                </span>
                                <span className="inline-flex items-center gap-1.5">
                                    <span className="w-2.5 h-2.5 rounded-sm bg-red-500/50" />
                                    Absent
                                </span>
                            </div>
                        </div>
                    )}
                </Card>

                {/* 3. Tournaments & Matches Breakdown */}
                <Card className="p-6 border-white/10 space-y-5">
                    <div className="flex items-center justify-between">
                        <div>
                            <h2 className="text-base font-bold text-white flex items-center gap-2">
                                <Trophy className="w-4 h-4 text-primary" />
                                Tournament &amp; Match Breakdown
                            </h2>
                            <p className="text-xs text-text-muted mt-0.5">
                                Distribution by status and badminton event
                            </p>
                        </div>
                        <Link href={to('/tournaments')} className="text-xs font-semibold text-primary hover:underline">
                            View All →
                        </Link>
                    </div>

                    {/* Tournament Status Stacked Bar */}
                    <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs">
                            <span className="text-text-muted font-medium">Tournament Status</span>
                            <span className="text-white font-semibold">{tournamentStats.total} Total</span>
                        </div>
                        <div className="h-3 w-full rounded-full bg-white/5 overflow-hidden flex">
                            {tournamentStats.total > 0 ? (
                                <>
                                    <div
                                        className="bg-green-500 h-full transition-all duration-500"
                                        style={{ width: `${(tournamentStats.active / tournamentStats.total) * 100}%` }}
                                        title={`Active: ${tournamentStats.active}`}
                                    />
                                    <div
                                        className="bg-amber-400 h-full transition-all duration-500"
                                        style={{ width: `${(tournamentStats.draft / tournamentStats.total) * 100}%` }}
                                        title={`Open/Draft: ${tournamentStats.draft}`}
                                    />
                                    <div
                                        className="bg-blue-500 h-full transition-all duration-500"
                                        style={{ width: `${(tournamentStats.completed / tournamentStats.total) * 100}%` }}
                                        title={`Completed: ${tournamentStats.completed}`}
                                    />
                                </>
                            ) : null}
                        </div>
                        <div className="flex flex-wrap gap-4 text-[11px] text-text-muted">
                            <span className="inline-flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-green-500" />
                                Active ({tournamentStats.active})
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-amber-400" />
                                Open / Draft ({tournamentStats.draft})
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-blue-500" />
                                Completed ({tournamentStats.completed})
                            </span>
                        </div>
                    </div>

                    {/* Top Events Horizontal Bars */}
                    <div className="space-y-2.5 pt-2 border-t border-white/5">
                        <div className="text-xs text-text-muted font-medium">Top Events Hosted</div>
                        {tournamentStats.topEvents.length === 0 ? (
                            <p className="text-xs text-text-muted">No tournaments created yet.</p>
                        ) : (
                            tournamentStats.topEvents.map(([eventName, count]) => {
                                const pct = Math.max(8, Math.round((count / tournamentStats.total) * 100));
                                return (
                                    <div key={eventName} className="space-y-1">
                                        <div className="flex items-center justify-between text-xs">
                                            <span className="text-white truncate pr-2">{eventName}</span>
                                            <span className="text-text-muted font-semibold shrink-0">{count}</span>
                                        </div>
                                        <div className="h-2 w-full rounded-full bg-white/5 overflow-hidden">
                                            <div
                                                className="h-full rounded-full bg-primary transition-all duration-500"
                                                style={{ width: `${pct}%` }}
                                            />
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </Card>

                {/* 4. Indoor Players by Batch & Type */}
                <Card className="p-6 border-white/10 space-y-5">
                    <div className="flex items-center justify-between">
                        <div>
                            <h2 className="text-base font-bold text-white flex items-center gap-2">
                                <Users className="w-4 h-4 text-purple-400" />
                                Indoor Players by Batch
                            </h2>
                            <p className="text-xs text-text-muted mt-0.5">
                                Active roster split across training batches
                            </p>
                        </div>
                        <Link href={to('/indoor-players')} className="text-xs font-semibold text-primary hover:underline">
                            Manage Players →
                        </Link>
                    </div>

                    {/* Training vs Regular Player Split */}
                    <div className="grid grid-cols-2 gap-3">
                        <div className="p-3 rounded-lg bg-blue-500/10 border border-blue-500/20">
                            <div className="text-[11px] text-blue-300 font-medium">Training Students</div>
                            <div className="text-xl font-bold text-white mt-0.5">{memberStats.trainingCount}</div>
                        </div>
                        <div className="p-3 rounded-lg bg-purple-500/10 border border-purple-500/20">
                            <div className="text-[11px] text-purple-300 font-medium">Regular Players</div>
                            <div className="text-xl font-bold text-white mt-0.5">{memberStats.playerCount}</div>
                        </div>
                    </div>

                    {/* Batch Bars */}
                    <div className="space-y-2.5 pt-1">
                        {memberStats.batches.length === 0 ? (
                            <p className="text-xs text-text-muted py-4 text-center">No active indoor players yet.</p>
                        ) : (
                            memberStats.batches.map(([batchName, count]) => {
                                const pct = Math.max(8, Math.round((count / Math.max(1, memberStats.total)) * 100));
                                return (
                                    <div key={batchName} className="space-y-1">
                                        <div className="flex items-center justify-between text-xs">
                                            <span className="text-white truncate pr-2">{batchName}</span>
                                            <span className="text-text-muted font-semibold shrink-0">
                                                {count} ({pct}%)
                                            </span>
                                        </div>
                                        <div className="h-2 w-full rounded-full bg-white/5 overflow-hidden">
                                            <div
                                                className="h-full rounded-full bg-gradient-to-r from-purple-500 to-blue-400 transition-all duration-500"
                                                style={{ width: `${pct}%` }}
                                            />
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>
                </Card>
            </div>

            {/* Recent Tournaments Quick Access */}
            <section className="space-y-4">
                <div className="flex items-center justify-between">
                    <h2 className="text-lg font-bold text-white flex items-center gap-2">
                        <CheckCircle2 className="w-5 h-5 text-primary" />
                        Recent Tournaments
                    </h2>
                    <Link href={to('/tournaments')}>
                        <Button variant="ghost" size="sm">View All →</Button>
                    </Link>
                </div>

                {recentTournaments.length === 0 ? (
                    <Card className="p-8 text-center">
                        <p className="text-text-muted text-sm mb-4">You haven&apos;t created any tournaments yet.</p>
                        <Link href={to('/tournaments/create')}>
                            <Button>Create Your First Tournament</Button>
                        </Link>
                    </Card>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                        {recentTournaments.map((t) => (
                            <Link key={t._id} href={`/dashboard/tournaments/${t.slug || t._id}`}>
                                <Card className="p-5 h-full flex flex-col justify-between hover:border-primary/40 transition-colors cursor-pointer group">
                                    <div>
                                        <div className="flex items-center justify-between gap-2 mb-2.5">
                                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${
                                                t.status === 'Active'
                                                    ? 'bg-green-500/15 text-green-400 border-green-500/30'
                                                    : t.status === 'Completed'
                                                        ? 'bg-blue-500/15 text-blue-400 border-blue-500/30'
                                                        : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                            }`}>
                                                {t.status}
                                            </span>
                                            <span className="text-xs font-semibold text-primary">
                                                {t.entryFee > 0 ? `₹${t.entryFee}` : 'Free'}
                                            </span>
                                        </div>
                                        <h3 className="text-sm font-bold text-white group-hover:text-primary transition-colors line-clamp-1">
                                            {t.title}
                                        </h3>
                                        <p className="text-xs text-text-muted mt-1 line-clamp-1">
                                            {t.event || t.format}
                                        </p>
                                    </div>
                                    <div className="mt-4 pt-3 border-t border-white/5 flex items-center justify-between text-xs text-text-muted">
                                        <span className="inline-flex items-center gap-1">
                                            <Calendar className="w-3.5 h-3.5" />
                                            {t.startDate
                                                ? new Date(t.startDate).toLocaleDateString('en-IN', {
                                                      day: 'numeric',
                                                      month: 'short'
                                                  })
                                                : 'TBA'}
                                        </span>
                                        <span className="text-primary font-medium group-hover:translate-x-0.5 transition-transform">
                                            Manage →
                                        </span>
                                    </div>
                                </Card>
                            </Link>
                        ))}
                    </div>
                )}
            </section>
        </div>
    );
}
