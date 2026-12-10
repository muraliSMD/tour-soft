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

export default function BracketsPage() {
    const params = useParams();
    const { user } = useAuthStore();
    const { getTournament, activeTournament } = useTournamentStore();
    const [matches, setMatches] = useState([]);
    const [loading, setLoading] = useState(true);
    const [advancing, setAdvancing] = useState(false);
    const [confirmModalOpen, setConfirmModalOpen] = useState(false);

    const fetchMatches = useCallback(async () => {
        try {
            const response = await api.get(`/matches/tournament/${params.id}?t=${Date.now()}`);
            setMatches(Array.isArray(response.data) ? response.data : []);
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

    const confirmGenerate = async () => {
        try {
            await api.post(`/tournaments/${params.id}/start`);
            setConfirmModalOpen(false);
            await Promise.all([fetchMatches(), getTournament(params.id, { silent: true })]);
        } catch (error) {
            console.error(error);
            alert(error.response?.data?.message || "Failed to generate bracket");
        }
    };

    const handleAdvanceRound = async () => {
        setAdvancing(true);
        try {
            const res = await api.post(`/tournaments/${params.id}/generate-playoffs`);
            alert(res.data?.message || "Next round generated successfully!");
            await Promise.all([fetchMatches(), getTournament(params.id, { silent: true })]);
        } catch (error) {
            console.error(error);
            alert(error.response?.data?.message || "Failed to advance round");
        } finally {
            setAdvancing(false);
        }
    };

    const canManage = user?.role === 'owner' || user?.role === 'admin';

    // Stage detection for both League and Knockout
    const hasLeague = matches.some(m => m.type === 'League');
    const hasSemis = matches.some(m => m.type === 'Knockout' && m.round === 2);
    const hasFinal = matches.some(m => m.group === 'Final');
    const latestRound = matches.reduce((max, m) => Math.max(max, m.round || 1), 1);
    const latestRoundMatches = matches.filter(m => (m.round || 1) === latestRound);
    const completedInLatest = latestRoundMatches.filter(m => m.status === 'completed').length;
    const allLatestCompleted = latestRoundMatches.length > 0 && completedInLatest === latestRoundMatches.length;

    const getAdvanceLabel = () => {
        if (hasLeague) {
            return hasSemis ? 'Generate Final' : 'Generate Playoffs';
        }
        if (latestRoundMatches.length === 2) return 'Generate Final';
        if (latestRoundMatches.length <= 4) return 'Generate Semi-Finals';
        return `Advance to Round ${latestRound + 1}`;
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                    <h2 className="text-xl font-bold text-white">Brackets</h2>
                    {matches.length > 0 && !hasFinal && (
                        <p className="text-xs text-text-muted mt-0.5">
                            Current Stage Progress: {completedInLatest} / {latestRoundMatches.length} matches completed
                            {allLatestCompleted ? ' — Ready to advance!' : ''}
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
                                disabled={advancing}
                            >
                                {advancing ? 'Generating...' : getAdvanceLabel()}
                            </Button>
                        )}
                        <Button onClick={() => setConfirmModalOpen(true)} variant="secondary" size="sm">
                            {matches.length > 0 ? 'Restart / Re-Shuffle' : 'Generate Bracket'}
                        </Button>
                    </div>
                )}
            </div>

            <DeleteConfirmationModal
                isOpen={confirmModalOpen}
                onClose={() => setConfirmModalOpen(false)}
                onConfirm={confirmGenerate}
                title={matches.length > 0 ? 'Restart Tournament Bracket' : 'Start Tournament'}
                message="Are you sure? This will clear existing matches and generate a new bracket based on approved participants."
                confirmText="Generate Bracket"
            />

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
