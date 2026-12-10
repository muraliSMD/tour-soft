"use client";

import React, { useEffect, useState } from 'react';
import Card from '@/components/ui/Card';
import Loader from '@/components/ui/Loader';
import Button from '@/components/ui/Button';
import useMemberStore from '@/store/useMemberStore';
import { BATCH_OPTIONS, getBatchLabel, matchesBatch } from '@/lib/batches';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

export default function IndoorPlayersPage() {
    const { members, fetchMembers, loading } = useMemberStore();
    const [filterBatch, setFilterBatch] = useState('all'); // 'all', 'morning', 'evening'
    const [filterType, setFilterType] = useState('all'); // 'all', 'training', 'player'
    const router = useRouter();

    useEffect(() => {
        fetchMembers();
    }, [fetchMembers]);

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
                     <Link href="/dashboard/indoor-players/attendance" className="flex-1 sm:flex-initial">
                        <Button variant="secondary" size="sm" className="w-full justify-center">Attendance Tracker</Button>
                    </Link>
                    <Link href="/dashboard/indoor-players/add" className="flex-1 sm:flex-initial">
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
                    {BATCH_OPTIONS.map((b) => (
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
                    <option value="player">Regular Players</option>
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
                             {/* Fee status indicator placeholder */}
                            <Link href={`/dashboard/indoor-players/${member._id}`}>
                                <Button size="sm" variant="secondary">View Profile</Button>
                            </Link>
                        </div>
                    </Card>
                ))}
            </div>
        </div>
    );
}
