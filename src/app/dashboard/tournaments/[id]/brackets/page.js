"use client";

import React, { useEffect, useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import BracketViewer from '@/components/tournament/BracketViewer';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import DeleteConfirmationModal from '@/components/ui/DeleteConfirmationModal';
import useAuthStore from '@/store/useAuthStore';
import useTournamentStore from '@/store/useTournamentStore';
import api from '@/lib/axios';
import { popup } from '@/store/usePopupStore';

export default function BracketsPage() {
    const params = useParams();
    const { user } = useAuthStore();
    const { getTournament, activeTournament } = useTournamentStore();
    const [matches, setMatches] = useState([]);
    const [approvedCount, setApprovedCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [generating, setGenerating] = useState(false);
    const [advancing, setAdvancing] = useState(false);
    const [confirmModalOpen, setConfirmModalOpen] = useState(false);
    const [poolCount, setPoolCount] = useState(1);

    const fetchMatches = useCallback(async () => {
        try {
            const [matchRes, regRes] = await Promise.all([
                api.get(`/matches/tournament/${params.id}?t=${Date.now()}`),
                api.get(`/tournaments/${params.id}/registrations`).catch(() => ({ data: [] }))
            ]);
            setMatches(Array.isArray(matchRes.data) ? matchRes.data : []);
            const regs = Array.isArray(regRes.data) ? regRes.data : [];
            setApprovedCount(regs.filter(r => r.status === 'approved').length);
        } catch (error) {
            console.error("Failed to fetch matches", error);
        } finally {
            setLoading(false);
        }
    }, [params.id]);

    useEffect(() => {
        if (params.id) {
            fetchMatches();
        }
    }, [params.id, fetchMatches]);

    const isLeagueFormat = Boolean(
        activeTournament?.format &&
        (activeTournament.format.includes('League') || activeTournament.format.includes('Round Robin'))
    );
    const maxPoolsAllowed = Math.max(1, Math.floor(approvedCount / 2));
    const effectivePoolCount = isLeagueFormat ? 1 : Math.min(Math.max(1, Number(poolCount) || 1), maxPoolsAllowed);

    const confirmGenerate = async () => {
        if (approvedCount < 2 || generating) return;
        setGenerating(true);
        try {
            await api.post(`/tournaments/${params.id}/start`, {
                poolCount: effectivePoolCount
            });
            setConfirmModalOpen(false);
            await Promise.all([fetchMatches(), getTournament(params.id, { silent: true })]);
        } catch (error) {
            console.error(error);
            popup.error(error.response?.data?.message || 'Failed to generate bracket');
        } finally {
            setGenerating(false);
        }
    };

    const handleAdvanceRound = async () => {
        if (!allLatestCompleted || advancing) return;
        setAdvancing(true);
        try {
            const res = await api.post(`/tournaments/${params.id}/generate-playoffs`);
            popup.success(res.data?.message || 'Next round generated successfully!', 'Bracket Updated');
            await Promise.all([fetchMatches(), getTournament(params.id, { silent: true })]);
        } catch (error) {
            console.error(error);
            popup.error(error.response?.data?.message || 'Failed to advance round');
        } finally {
            setAdvancing(false);
        }
    };

    const canManage = user?.role === 'owner' || user?.role === 'admin';
    const hasEnoughTeams = approvedCount >= 2;

    // Stage detection for League, Multi-Pool Knockout, and Standard Knockout
    const hasLeague = matches.some(m => m.type === 'League');
    const isPoolKoMatch = (m) => m.type !== 'League' && /^Pool\s+[A-Z0-9]+$/i.test((m.group || '').trim());
    const poolKoMatches = matches.filter(isPoolKoMatch);
    const interPoolMatches = matches.filter(m => m.type !== 'League' && !isPoolKoMatch(m));
    const isInPoolKoStage = !hasLeague && poolKoMatches.length > 0 && interPoolMatches.length === 0;

    const hasSemis = matches.some(m => m.type === 'Knockout' && m.round === 2);
    const hasFinal = matches.some(m => m.group === 'Final');

    let latestRound = 1;
    let latestRoundMatches = [];
    let allPoolsReadyForPlayoffs = false;

    if (isInPoolKoStage) {
        const poolsMap = new Map();
        for (const m of poolKoMatches) {
            const pName = (m.group || '').trim();
            if (!poolsMap.has(pName)) poolsMap.set(pName, []);
            poolsMap.get(pName).push(m);
        }
        const activeLatest = [];
        let everyPoolDownToOne = poolsMap.size > 0;
        for (const pMatches of poolsMap.values()) {
            const pMax = pMatches.reduce((max, m) => Math.max(max, m.round || 1), 1);
            latestRound = Math.max(latestRound, pMax);
            const pLatest = pMatches.filter(m => (m.round || 1) === pMax);
            activeLatest.push(...pLatest);
            if (pLatest.length > 1) everyPoolDownToOne = false;
        }
        latestRoundMatches = activeLatest;
        allPoolsReadyForPlayoffs = everyPoolDownToOne;
    } else {
        const progressionMatches = interPoolMatches.length > 0 ? interPoolMatches : matches;
        latestRound = progressionMatches.reduce((max, m) => Math.max(max, m.round || 1), 1);
        latestRoundMatches = progressionMatches.filter(m => (m.round || 1) === latestRound);
    }

    const completedInLatest = latestRoundMatches.filter(m => m.status === 'completed').length;
    const allLatestCompleted = latestRoundMatches.length > 0 && completedInLatest === latestRoundMatches.length;

    const getAdvanceLabel = () => {
        if (hasLeague) {
            return hasSemis ? 'Generate Final' : 'Generate Playoffs';
        }
        if (isInPoolKoStage) {
            return allPoolsReadyForPlayoffs
                ? 'Generate Inter-Pool Playoffs'
                : `Advance Pool Round ${latestRound + 1}`;
        }
        if (latestRoundMatches.length === 1) return 'Complete Tournament';
        if (latestRoundMatches.length === 2) return 'Generate Final';
        if (latestRoundMatches.length <= 4) return 'Generate Semi-Finals';
        return `Advance to Round ${latestRound + 1}`;
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h2 className="text-xl font-bold text-white">Brackets</h2>
                    {!loading && !hasEnoughTeams && matches.length === 0 && (
                        <p className="text-xs text-yellow-400 mt-0.5">
                            Add and approve at least 2 teams ({approvedCount}/2 approved) before generating brackets.
                        </p>
                    )}
                    {matches.length > 0 && !hasFinal && (
                        <p className="text-xs text-text-muted mt-0.5">
                            Current Stage Progress: {completedInLatest} / {latestRoundMatches.length} matches completed
                            {allLatestCompleted ? ' — Ready to advance!' : ' — Complete all matches to advance.'}
                        </p>
                    )}
                </div>

                {canManage && (
                    <div className="flex flex-wrap gap-2">
                        {matches.length > 0 && !hasFinal && (
                            <Button
                                onClick={handleAdvanceRound}
                                variant="primary"
                                size="sm"
                                disabled={advancing || !allLatestCompleted}
                                title={!allLatestCompleted ? 'Complete all matches in the current stage first' : ''}
                            >
                                {advancing ? 'Generating...' : getAdvanceLabel()}
                            </Button>
                        )}
                        <Button
                            onClick={() => setConfirmModalOpen(true)}
                            variant="secondary"
                            size="sm"
                            disabled={loading || generating || !hasEnoughTeams || activeTournament?.status === 'Completed'}
                            title={!hasEnoughTeams ? 'Need at least 2 approved teams to generate brackets' : ''}
                        >
                            {generating ? 'Generating...' : (matches.length > 0 ? 'Restart / Re-Shuffle' : 'Generate Bracket')}
                        </Button>
                    </div>
                )}
            </div>

            <DeleteConfirmationModal
                isOpen={confirmModalOpen}
                onClose={() => setConfirmModalOpen(false)}
                onConfirm={confirmGenerate}
                title={matches.length > 0 ? 'Restart Tournament Bracket' : 'Start Tournament'}
                message={
                    !isLeagueFormat && effectivePoolCount > 1
                        ? `This will clear existing matches and split ${approvedCount} approved teams into ${effectivePoolCount} Knockout Pools (~${Math.ceil(approvedCount / effectivePoolCount)} teams/pool). Pool winners will then advance to Inter-Pool Playoffs.`
                        : 'Are you sure? This will clear existing matches and generate a new bracket based on approved participants.'
                }
                confirmText={
                    !isLeagueFormat && effectivePoolCount > 1
                        ? `Generate ${effectivePoolCount}-Pool Knockout`
                        : 'Generate Bracket'
                }
            />

            {/* Knockout Pool Split Configuration (for Knockout tournaments with >= 4 approved teams) */}
            {canManage && !isLeagueFormat && activeTournament?.status !== 'Completed' && approvedCount >= 4 && (
                <Card className="p-4 bg-surface/80 border-white/10">
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                        <div>
                            <div className="text-sm font-semibold text-white">Knockout Pool Split</div>
                            <p className="text-xs text-text-muted mt-0.5">
                                Split {approvedCount} approved teams into pools (e.g., 50 teams → 5 pools of 10). Each pool plays knockout until its winner advances to Inter-Pool Playoffs.
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                            {[1, 2, 3, 4, 5, 6, 8]
                                .filter((n) => n === 1 || n <= maxPoolsAllowed)
                                .map((n) => (
                                    <button
                                        key={n}
                                        type="button"
                                        onClick={() => setPoolCount(n)}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                                            effectivePoolCount === n
                                                ? 'bg-primary text-[#171717] border-primary'
                                                : 'bg-background text-text-muted border-white/10 hover:text-white'
                                        }`}
                                    >
                                        {n === 1 ? 'Single Bracket' : `${n} Pools`}
                                    </button>
                                ))}
                            {maxPoolsAllowed > 2 && (
                                <input
                                    type="number"
                                    min={1}
                                    max={maxPoolsAllowed}
                                    value={effectivePoolCount}
                                    onChange={(e) => setPoolCount(Math.max(1, Math.min(maxPoolsAllowed, Number(e.target.value) || 1)))}
                                    title="Custom number of pools"
                                    className="w-16 bg-background border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white text-center font-semibold focus:outline-none focus:border-primary"
                                />
                            )}
                        </div>
                    </div>
                </Card>
            )}

            <Card className="p-4 sm:p-6 bg-surface-highlight/20 overflow-hidden min-h-[400px]">
                {loading ? (
                    <div className="text-center text-text-muted py-12">Loading bracket...</div>
                ) : (
                    <BracketViewer
                        matches={matches}
                        format={activeTournament?.format}
                        interactive={canManage || user?.role === 'referee'}
                    />
                )}
            </Card>
        </div>
    );
}
