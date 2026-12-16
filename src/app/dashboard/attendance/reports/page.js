"use client";

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
    Calendar,
    ChevronLeft,
    ChevronRight,
    Search,
    Download,
    Users,
    CheckCircle2,
    TrendingUp,
    Building2,
    ClipboardCheck,
    ArrowRight,
    LayoutGrid,
    Table as TableIcon
} from 'lucide-react';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import useMemberStore from '@/store/useMemberStore';
import useBatchStore from '@/store/useBatchStore';
import useAuthStore from '@/store/useAuthStore';
import useAttendanceStore from '@/store/useAttendanceStore';
import api from '@/lib/axios';
import { mergeBatchOptions, getBatchLabel, matchesBatch } from '@/lib/batches';

function getLocalCurrentMonthStr() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function getMemberJoinDateStr(member) {
    const raw = member?.joiningDate || member?.createdAt;
    if (!raw) return null;
    if (typeof raw === 'string' && /^\d{4}-\d{2}-\d{2}/.test(raw)) {
        return raw.slice(0, 10);
    }
    const d = new Date(raw);
    if (isNaN(d.getTime())) return null;
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function shiftMonth(monthStr, delta) {
    const [y, m] = monthStr.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export default function AttendanceReportsPage() {
    const { user } = useAuthStore();
    const { members, fetchMembers } = useMemberStore();
    const { customBatches, fetchBatches } = useBatchStore();
    const { fetchMonthlyAttendance } = useAttendanceStore();
    const [month, setMonth] = useState(getLocalCurrentMonthStr); // YYYY-MM
    const [batch, setBatch] = useState('morning');
    const [search, setSearch] = useState('');
    const [monthlyData, setMonthlyData] = useState([]);
    const [loading, setLoading] = useState(false);
    const [mobileView, setMobileView] = useState('cards'); // 'cards' | 'matrix'

    // Owner specific state
    const [viewMode, setViewMode] = useState('list');
    const [selectedAdmin, setSelectedAdmin] = useState(null);
    const [admins, setAdmins] = useState([]);

    useEffect(() => {
        const init = async () => {
            if (user?.role === 'owner') {
                await fetchMembers();
                try {
                    const res = await api.get('/users?role=admin');
                    setAdmins(Array.isArray(res.data) ? res.data : []);
                } catch (e) {
                    console.error("Failed to fetch admins", e);
                }
            } else {
                await fetchMembers();
                setViewMode('report');
            }
        };
        init();
    }, [user, fetchMembers]);

    useEffect(() => {
        fetchBatches();
    }, [fetchBatches]);

    const batchOptions = useMemo(() => mergeBatchOptions(customBatches, members), [customBatches, members]);

    // Calculate academy/admin stats for Owner view
    const stats = useMemo(() => {
        const map = {};
        if (user?.role === 'owner' && members.length > 0 && admins.length > 0) {
            admins.forEach(admin => {
                const adminMembers = members.filter(m =>
                    (admin.tenantId && m.tenantId === admin.tenantId) || m.user === admin._id
                );
                map[admin._id] = {
                    training: adminMembers.filter(m => m.type === 'training').length,
                    player: adminMembers.filter(m => m.type === 'player').length,
                    total: adminMembers.length
                };
            });
        }
        return map;
    }, [members, admins, user]);

    useEffect(() => {
        if (viewMode === 'report') {
            const loadMonthly = async () => {
                setLoading(true);
                try {
                    const data = await fetchMonthlyAttendance(month, batch, selectedAdmin?.tenantId || '');
                    setMonthlyData(data);
                } catch (error) {
                    console.error('Failed to fetch monthly attendance:', error.response?.data?.message || error.message);
                    setMonthlyData([]);
                } finally {
                    setLoading(false);
                }
            };
            loadMonthly();
        }
    }, [month, batch, viewMode, selectedAdmin, fetchMonthlyAttendance]);

    const handleAdminSelect = (admin) => {
        setSelectedAdmin(admin);
        setViewMode('report');
    };

    const handleBackToAcademies = () => {
        setSelectedAdmin(null);
        setViewMode('list');
    };

    // --- Owner Academy Picker View ---
    if (viewMode === 'list' && user?.role === 'owner') {
        return (
            <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <h1 className="text-xl sm:text-2xl font-bold text-white">Attendance Reports</h1>
                        <p className="text-sm text-text-muted mt-1">
                            Select an Academy to inspect monthly student attendance & export reports.
                        </p>
                    </div>
                    <Link href="/dashboard/indoor-players/attendance">
                        <Button size="sm" className="w-full sm:w-auto justify-center flex items-center gap-1.5">
                            <ClipboardCheck size={15} />
                            Mark Daily Attendance
                        </Button>
                    </Link>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
                    {admins.map(admin => {
                        const academyObj = admin.associatedAcademies?.[0]?.academy;
                        const academyName = (typeof academyObj === 'object' ? academyObj?.name : null) || admin.academyName || admin.name;
                        const tenantId = (typeof academyObj === 'object' ? academyObj?.tenantId : null) || admin.tenantId;
                        return (
                            <Card
                                key={admin._id}
                                className="p-5 sm:p-6 cursor-pointer hover:border-primary/50 transition-all group flex flex-col justify-between gap-4"
                                onClick={() => handleAdminSelect(admin)}
                            >
                                <div>
                                    <div className="flex items-start justify-between gap-2 mb-3">
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className="w-11 h-11 rounded-xl bg-primary/15 flex items-center justify-center text-primary flex-shrink-0">
                                                <Building2 size={20} />
                                            </div>
                                            <div className="min-w-0">
                                                <h3 className="text-base sm:text-lg font-bold text-white group-hover:text-primary transition-colors truncate">
                                                    {academyName}
                                                </h3>
                                                <p className="text-xs text-text-muted truncate">Admin: {admin.name}</p>
                                            </div>
                                        </div>
                                        {tenantId && (
                                            <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-white/5 text-text-muted flex-shrink-0">
                                                {tenantId}
                                            </span>
                                        )}
                                    </div>

                                    <div className="grid grid-cols-3 gap-2 pt-3 border-t border-white/5 text-center">
                                        <div className="p-2 rounded-lg bg-background">
                                            <div className="text-lg font-bold text-white">{stats[admin._id]?.training || 0}</div>
                                            <div className="text-[10px] text-text-muted uppercase">Training</div>
                                        </div>
                                        <div className="p-2 rounded-lg bg-background">
                                            <div className="text-lg font-bold text-white">{stats[admin._id]?.player || 0}</div>
                                            <div className="text-[10px] text-text-muted uppercase">Players</div>
                                        </div>
                                        <div className="p-2 rounded-lg bg-background">
                                            <div className="text-lg font-bold text-primary">{stats[admin._id]?.total || 0}</div>
                                            <div className="text-[10px] text-text-muted uppercase">Total</div>
                                        </div>
                                    </div>
                                </div>

                                <div className="flex items-center justify-between text-xs font-medium text-primary pt-2 border-t border-white/5">
                                    <span>View Monthly Report</span>
                                    <ArrowRight size={14} className="group-hover:translate-x-1 transition-transform" />
                                </div>
                            </Card>
                        );
                    })}
                    {admins.length === 0 && (
                        <Card className="p-8 text-center text-text-muted col-span-full">
                            No academy admins found.
                        </Card>
                    )}
                </div>
            </div>
        );
    }

    // --- Report Computation ---
    const [year, monthNum] = month.split('-').map(Number);
    const daysInMonth = new Date(year, monthNum, 0).getDate();
    const daysArray = Array.from({ length: daysInMonth }, (_, i) => {
        const day = i + 1;
        const dObj = new Date(year, monthNum - 1, day);
        const weekday = dObj.toLocaleDateString('en-US', { weekday: 'narrow' });
        const isWeekend = dObj.getDay() === 0 || dObj.getDay() === 6;
        return { day, weekday, isWeekend, dateKey: `${month}-${String(day).padStart(2, '0')}` };
    });

    const monthEndStr = `${month}-${String(daysInMonth).padStart(2, '0')}`;

    const relevantMembers = selectedAdmin
        ? members.filter(m => (selectedAdmin.tenantId && m.tenantId === selectedAdmin.tenantId) || m.user === selectedAdmin._id)
        : members;

    const students = relevantMembers.filter(m => {
        if (m.type !== 'training' || !matchesBatch(m.batch, batch)) return false;
        // Exclude students who joined AFTER the selected month ended (e.g., joined in Nov -> hidden in Sep/Oct)
        const joinDateStr = getMemberJoinDateStr(m);
        if (joinDateStr && joinDateStr > monthEndStr) return false;
        if (!search.trim()) return true;
        return m.name?.toLowerCase().includes(search.toLowerCase());
    });

    // Build lookup map 'YYYY-MM-DD' -> { memberId: status } using UTC calendar date (matches API storage)
    const attendanceMap = {};
    monthlyData.forEach(dayRecord => {
        const rawDate = new Date(dayRecord.date);
        const dateKey = !isNaN(rawDate.getTime()) ? rawDate.toISOString().slice(0, 10) : '';
        if (!dateKey) return;
        attendanceMap[dateKey] = {};
        dayRecord.records?.forEach(r => {
            if (r.member) {
                attendanceMap[dateKey][r.member._id || r.member] = r.status;
            }
        });
    });

    const sessionsRecorded = Object.keys(attendanceMap).length;

    // Per-student metrics (Present / Absent only, respecting mid-month joiningDate)
    const studentRows = students.map(student => {
        const joinDateStr = getMemberJoinDateStr(student);
        let present = 0;
        let absent = 0;
        const daily = {};

        daysArray.forEach(({ dateKey }) => {
            if (joinDateStr && dateKey < joinDateStr) {
                daily[dateKey] = 'not_joined';
                return;
            }
            const st = attendanceMap[dateKey]?.[student._id];
            if (st) {
                const normalized = st === 'present' || st === 'late' ? 'present' : 'absent';
                daily[dateKey] = normalized;
                if (normalized === 'present') present++;
                else absent++;
            }
        });

        const markedDays = present + absent;
        const rate = markedDays > 0 ? Math.round((present / markedDays) * 100) : 0;

        return { student, joinDateStr, present, absent, markedDays, rate, daily };
    });

    const avgRate = studentRows.length > 0
        ? Math.round(studentRows.reduce((acc, r) => acc + r.rate, 0) / studentRows.length)
        : 0;

    const totalPresentMarks = studentRows.reduce((acc, r) => acc + r.present, 0);

    const handleExportCSV = () => {
        const headers = ['Student Name', 'Category', ...daysArray.map(d => d.dateKey), 'Present', 'Absent', 'Attendance %'];
        const rows = studentRows.map(r => [
            `"${r.student.name}"`,
            r.student.category || '',
            ...daysArray.map(d => {
                const st = r.daily[d.dateKey];
                return st && st !== 'not_joined' ? st[0].toUpperCase() : '';
            }),
            r.present,
            r.absent,
            `${r.rate}%`
        ]);
        const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `attendance-${month}-${batch}.csv`;
        link.click();
        URL.revokeObjectURL(url);
    };

    const monthLabel = new Date(year, monthNum - 1, 1).toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric'
    });

    const getRateColor = (rate) => {
        if (rate >= 80) return 'text-green-400';
        if (rate >= 60) return 'text-yellow-400';
        return 'text-red-400';
    };

    const renderBadge = (status) => {
        if (status === 'present') {
            return <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-green-500/20 text-green-400 text-[11px] font-bold">P</span>;
        }
        if (status === 'absent') {
            return <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-red-500/20 text-red-400 text-[11px] font-bold">A</span>;
        }
        if (status === 'not_joined') {
            return <span className="text-white/10 text-xs" title="Joined later">—</span>;
        }
        return <span className="text-white/15 text-xs">·</span>;
    };

    return (
        <div className="space-y-6">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    {user?.role === 'owner' && (
                        <button
                            onClick={handleBackToAcademies}
                            className="text-xs text-primary hover:underline mb-1 inline-block"
                        >
                            ← Back to Academies
                        </button>
                    )}
                    <h1 className="text-xl sm:text-2xl font-bold text-white">Attendance Reports</h1>
                    <p className="text-sm text-text-muted mt-0.5">
                        {selectedAdmin
                            ? `${selectedAdmin.associatedAcademies?.[0]?.academy?.name || selectedAdmin.name} · ${monthLabel}`
                            : `${monthLabel} · ${getBatchLabel(batch)}`}
                    </p>
                </div>

                <div className="flex flex-wrap gap-2">
                    <Link href="/dashboard/indoor-players/attendance" className="flex-1 sm:flex-initial">
                        <Button variant="secondary" size="sm" className="w-full justify-center flex items-center gap-1.5">
                            <ClipboardCheck size={15} />
                            Mark Today
                        </Button>
                    </Link>
                    <Button
                        size="sm"
                        onClick={handleExportCSV}
                        disabled={studentRows.length === 0}
                        className="flex-1 sm:flex-initial justify-center flex items-center gap-1.5"
                    >
                        <Download size={15} />
                        Export CSV
                    </Button>
                </div>
            </div>

            {/* Month, Batch & Search Bar */}
            <Card className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setMonth(shiftMonth(month, -1))}
                        className="p-2.5 rounded-lg bg-background border border-white/10 text-text-muted hover:text-white"
                        title="Previous Month"
                    >
                        <ChevronLeft size={18} />
                    </button>
                    <div className="relative flex-1 sm:flex-initial">
                        <Calendar size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-primary pointer-events-none" />
                        <input
                            type="month"
                            value={month}
                            onChange={e => setMonth(e.target.value)}
                            className="w-full sm:w-44 bg-background border border-white/10 rounded-lg pl-9 pr-3 py-2 text-sm text-white focus:outline-none focus:border-primary/50"
                        />
                    </div>
                    <button
                        type="button"
                        onClick={() => setMonth(shiftMonth(month, 1))}
                        className="p-2.5 rounded-lg bg-background border border-white/10 text-text-muted hover:text-white"
                        title="Next Month"
                    >
                        <ChevronRight size={18} />
                    </button>
                </div>

                <div className="flex flex-col sm:flex-row gap-3 flex-1 lg:justify-end">
                    <div className="relative flex-1 lg:max-w-xs">
                        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted" />
                        <input
                            type="text"
                            placeholder="Filter student..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="w-full bg-background border border-white/10 rounded-lg pl-9 pr-3 py-2 text-sm text-white focus:outline-none focus:border-primary/50"
                        />
                    </div>

                    <div className="flex flex-wrap gap-1 p-1 rounded-xl bg-background border border-white/10">
                        {batchOptions.map((b) => (
                            <button
                                key={b.value}
                                type="button"
                                onClick={() => setBatch(b.value)}
                                title={b.label}
                                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap cursor-pointer ${
                                    batch === b.value
                                        ? 'bg-primary text-[#171717] font-semibold'
                                        : 'text-text-muted hover:text-white'
                                }`}
                            >
                                {b.shortLabel}
                            </button>
                        ))}
                    </div>
                </div>
            </Card>

            {/* Monthly KPI Summary */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <Card className="p-4">
                    <div className="flex items-center justify-between text-xs text-text-muted uppercase">
                        <span>Students</span>
                        <Users size={15} className="text-primary" />
                    </div>
                    <div className="text-2xl font-bold text-white mt-1">{studentRows.length}</div>
                    <div className="text-[11px] text-text-muted mt-1">{getBatchLabel(batch)}</div>
                </Card>

                <Card className="p-4">
                    <div className="flex items-center justify-between text-xs text-text-muted uppercase">
                        <span>Sessions Held</span>
                        <Calendar size={15} className="text-secondary" />
                    </div>
                    <div className="text-2xl font-bold text-white mt-1">{sessionsRecorded}</div>
                    <div className="text-[11px] text-text-muted mt-1">Days recorded</div>
                </Card>

                <Card className="p-4">
                    <div className="flex items-center justify-between text-xs text-text-muted uppercase">
                        <span>Avg Attendance</span>
                        <TrendingUp size={15} className="text-green-400" />
                    </div>
                    <div className={`text-2xl font-bold mt-1 ${getRateColor(avgRate)}`}>{avgRate}%</div>
                    <div className="text-[11px] text-text-muted mt-1">Present rate</div>
                </Card>

                <Card className="p-4">
                    <div className="flex items-center justify-between text-xs text-text-muted uppercase">
                        <span>Total Check-Ins</span>
                        <CheckCircle2 size={15} className="text-primary" />
                    </div>
                    <div className="text-2xl font-bold text-primary mt-1">{totalPresentMarks}</div>
                    <div className="text-[11px] text-text-muted mt-1">Across {monthLabel}</div>
                </Card>
            </div>

            {/* Mobile View Toggle (Summary Cards vs Day-by-Day Matrix) */}
            <div className="flex md:hidden items-center justify-between">
                <span className="text-xs text-text-muted font-medium">Display Mode</span>
                <div className="inline-flex p-1 rounded-lg bg-surface border border-white/10">
                    <button
                        type="button"
                        onClick={() => setMobileView('cards')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium ${
                            mobileView === 'cards' ? 'bg-primary text-[#171717] font-semibold' : 'text-text-muted'
                        }`}
                    >
                        <LayoutGrid size={13} /> Summary
                    </button>
                    <button
                        type="button"
                        onClick={() => setMobileView('matrix')}
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium ${
                            mobileView === 'matrix' ? 'bg-primary text-[#171717] font-semibold' : 'text-text-muted'
                        }`}
                    >
                        <TableIcon size={13} /> Calendar
                    </button>
                </div>
            </div>

            {/* Mobile Summary Cards */}
            {mobileView === 'cards' && (
                <div className="grid grid-cols-1 gap-3 md:hidden">
                    {loading ? (
                        <Card className="p-8 text-center text-sm text-text-muted">Loading report...</Card>
                    ) : studentRows.length === 0 ? (
                        <Card className="p-8 text-center text-sm text-text-muted">No students found in this batch.</Card>
                    ) : (
                        studentRows.map(({ student, present, absent, rate }) => (
                            <Card key={student._id} className="p-4 space-y-3">
                                <div className="flex items-center justify-between gap-2">
                                    <div className="min-w-0">
                                        <div className="font-semibold text-white truncate">{student.name}</div>
                                        <div className="text-xs text-text-muted capitalize">{student.category}</div>
                                    </div>
                                    <span className={`text-lg font-bold ${getRateColor(rate)}`}>{rate}%</span>
                                </div>
                                <div className="h-1.5 w-full bg-white/5 rounded-full overflow-hidden">
                                    <div
                                        className="h-full bg-gradient-to-r from-primary to-green-400"
                                        style={{ width: `${rate}%` }}
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-2 text-center text-xs pt-1">
                                    <div className="p-1.5 rounded bg-green-500/10 text-green-400 font-semibold">{present} Present</div>
                                    <div className="p-1.5 rounded bg-red-500/10 text-red-400 font-semibold">{absent} Absent</div>
                                </div>
                            </Card>
                        ))
                    )}
                </div>
            )}

            {/* Calendar Matrix Table (Always visible on md+, toggleable on mobile) */}
            <div className={`${mobileView === 'matrix' ? 'block' : 'hidden md:block'}`}>
                <Card className="p-0 overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse min-w-max">
                            <thead>
                                <tr className="bg-surface-highlight border-b border-white/10 text-text-muted text-xs">
                                    <th className="p-3 sticky left-0 bg-surface-highlight z-20 min-w-[160px] border-r border-white/5">
                                        Student
                                    </th>
                                    {daysArray.map(({ day, weekday, isWeekend }) => (
                                        <th
                                            key={day}
                                            className={`px-1.5 py-2 text-center w-8 ${isWeekend ? 'bg-white/[0.03] text-text-muted/70' : ''}`}
                                        >
                                            <div className="text-[10px] opacity-60">{weekday}</div>
                                            <div className="font-semibold">{day}</div>
                                        </th>
                                    ))}
                                    <th className="px-3 py-2 text-center border-l border-white/10">P</th>
                                    <th className="px-2.5 py-2 text-center">A</th>
                                    <th className="px-3 py-2 text-center">Rate</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5 text-sm">
                                {loading ? (
                                    <tr>
                                        <td colSpan={daysInMonth + 4} className="p-10 text-center text-text-muted">
                                            Loading monthly attendance...
                                        </td>
                                    </tr>
                                ) : studentRows.length === 0 ? (
                                    <tr>
                                        <td colSpan={daysInMonth + 4} className="p-10 text-center text-text-muted">
                                            No students found in this batch.
                                        </td>
                                    </tr>
                                ) : (
                                    studentRows.map(({ student, joinDateStr, present, absent, rate, daily }) => (
                                        <tr key={student._id} className="hover:bg-white/[0.03] transition-colors">
                                            <td className="p-3 sticky left-0 bg-surface z-10 font-medium text-white border-r border-white/5">
                                                <div className="truncate max-w-[160px]">{student.name}</div>
                                                <div className="text-[10px] text-text-muted capitalize">{student.category}</div>
                                            </td>
                                            {daysArray.map(({ day, dateKey, isWeekend }) => {
                                                const st = daily[dateKey];
                                                return (
                                                    <td
                                                        key={day}
                                                        title={
                                                            st === 'not_joined'
                                                                ? `${dateKey}: Joined on ${joinDateStr}`
                                                                : st
                                                                    ? `${dateKey}: ${st}`
                                                                    : `${dateKey}: No record`
                                                        }
                                                        className={`px-1 py-2 text-center border-r border-white/[0.03] ${isWeekend ? 'bg-white/[0.02]' : ''}`}
                                                    >
                                                        {renderBadge(st)}
                                                    </td>
                                                );
                                            })}
                                            <td className="px-3 py-2 text-center font-bold text-green-400 border-l border-white/10">{present}</td>
                                            <td className="px-2.5 py-2 text-center font-semibold text-red-400">{absent}</td>
                                            <td className={`px-3 py-2 text-center font-bold ${getRateColor(rate)}`}>{rate}%</td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </Card>
            </div>

            {/* Legend */}
            <div className="flex flex-wrap items-center gap-4 text-xs text-text-muted">
                <div className="flex items-center gap-1.5">
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded bg-green-500/20 text-green-400 font-bold text-[10px]">P</span>
                    Present
                </div>
                <div className="flex items-center gap-1.5">
                    <span className="inline-flex items-center justify-center w-5 h-5 rounded bg-red-500/20 text-red-400 font-bold text-[10px]">A</span>
                    Absent
                </div>
            </div>
        </div>
    );
}
