"use client";

import React, { useEffect, useState, useMemo } from 'react';
import Card from '@/components/ui/Card';
import Loader from '@/components/ui/Loader';
import Button from '@/components/ui/Button';
import useMemberStore from '@/store/useMemberStore';
import useBatchStore from '@/store/useBatchStore';
import useAuthStore from '@/store/useAuthStore';
import { dashboardPath } from '@/lib/routes';
import { mergeBatchOptions, getBatchLabel, matchesBatch } from '@/lib/batches';
import Link from 'next/link';

export default function IndoorPlayersPage() {
    const { members, fetchMembers, loading } = useMemberStore();
    const { customBatches, fetchBatches } = useBatchStore();
    const { user, activeTenantSlug } = useAuthStore();
    const to = (subpath) => dashboardPath(subpath, user, activeTenantSlug);
    const currentMonth = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
    const [filterBatch, setFilterBatch] = useState('all');
    const [filterType, setFilterType] = useState('all'); // 'all', 'training', 'player'

    useEffect(() => {
        fetchMembers();
        fetchBatches();
    }, [fetchMembers, fetchBatches]);

    const batchOptions = useMemo(() => mergeBatchOptions(customBatches, members), [customBatches, members]);

    const filteredMembers = members.filter(m => {
        if (!matchesBatch(m.batch, filterBatch)) return false;
        if (filterType !== 'all' && m.type !== filterType) return false;
        return true;
    });

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h2 className="text-xl sm:text-2xl font-bold text-white">Indoor Players</h2>
                    <p className="text-sm text-text-muted">Manage academy members and players</p>
                </div>
                <div className="flex flex-wrap gap-2">
                     <Link href={to('/fees')} className="flex-1 sm:flex-initial">
                        <Button variant="secondary" size="sm" className="w-full justify-center">Fees Management</Button>
                    </Link>
                     <Link href={to('/indoor-players/attendance')} className="flex-1 sm:flex-initial">
                        <Button variant="secondary" size="sm" className="w-full justify-center">Attendance Tracker</Button>
                    </Link>
                    <Link href={to('/indoor-players/add')} className="flex-1 sm:flex-initial">
                        <Button size="sm" className="w-full justify-center">+ Add Member</Button>
                    </Link>
                </div>
            </div>

            <Card className="p-4 flex flex-col sm:flex-row gap-3 sm:gap-4">
                <select 
                    value={filterBatch} 
                    onChange={(e) => setFilterBatch(e.target.value)}
                    className="bg-surface-highlight border border-white/10 rounded px-3 py-2 text-white"
                >
                    <option value="all">All Batches</option>
                    {batchOptions.map((b) => (
                        <option key={b.value} value={b.value}>{b.label}</option>
                    ))}
                </select>
                 <select 
                    value={filterType} 
                    onChange={(e) => setFilterType(e.target.value)}
                    className="bg-surface-highlight border border-white/10 rounded px-3 py-2 text-white"
                >
                    <option value="all">All Types</option>
                    <option value="training">Training Students</option>
                    <option value="player">Membership Players</option>
                </select>
            </Card>

            <div className="grid gap-4">
                {loading && <Loader text="Loading players..." />}
                {!loading && filteredMembers.length === 0 && <p className="text-text-muted">No members found.</p>}
                
                {filteredMembers.map(member => (
                    <Card key={member._id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="min-w-0">
                            <h3 className="text-base sm:text-lg font-bold text-white truncate">{member.name}</h3>
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm text-text-muted mt-0.5">
                                <span className={`capitalize ${member.type === 'training' ? 'text-blue-400' : 'text-green-400'}`}>
                                    {member.type}
                                </span>
                                <span>•</span>
                                <span>{getBatchLabel(member.batch)}</span>
                                <span>•</span>
                                <span className="capitalize">{member.category}</span>
                            </div>
                        </div>
                        <div className="flex items-center gap-3 self-end sm:self-auto">
                            {(() => {
                                const feeRec = (member.fees || []).find((f) => f.month === currentMonth);
                                const feeStatus = feeRec?.status || 'pending';
                                return (
                                    <span
                                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wide ${
                                            feeStatus === 'paid'
                                                ? 'bg-green-500/15 text-green-400 border border-green-500/30'
                                                : feeStatus === 'partial'
                                                ? 'bg-primary/15 text-primary border border-primary/35'
                                                : 'bg-red-500/15 text-red-400 border border-red-500/30'
                                        }`}
                                    >
                                        Fee: {feeStatus}
                                    </span>
                                );
                            })()}
                            <Link href={to(`/indoor-players/${member.slug || member._id}`)}>
                                <Button size="sm" variant="secondary">View Profile</Button>
                            </Link>
                        </div>
                    </Card>
                ))}
            </div>
        </div>
    );
}
