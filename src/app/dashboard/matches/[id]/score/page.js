"use client";

import React, { useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import useMatchStore from '@/store/useMatchStore';
import useAuthStore from '@/store/useAuthStore';
import MatchTimer from '@/components/match/MatchTimer';
import { popup } from '@/store/usePopupStore';

export default function MatchScoringPage() {
    const params = useParams();
    const router = useRouter();
    const { user } = useAuthStore();
    const { activeMatch, getMatch, updateScore, undoScore, controlTimer, isLoading } = useMatchStore();

    useEffect(() => {
        if (params.id) {
            getMatch(params.id);
        }
    }, [params.id]);

    const [scoringBusy, setScoringBusy] = React.useState(false);

    const handleScorePoint = async (team) => {
        if (scoringBusy) return;
        setScoringBusy(true);
        try {
            await updateScore(params.id, team);
        } catch (error) {
            console.error('Error updating score:', error);
        } finally {
            setScoringBusy(false);
        }
    };

    const handleUndo = async () => {
        if (scoringBusy || !activeMatch?.scoreHistory?.length) return;
        setScoringBusy(true);
        try {
            await undoScore(params.id);
        } catch (error) {
            console.error('Error undoing score:', error);
        } finally {
            setScoringBusy(false);
        }
    };

    const handleTimerControl = async (action) => {
        try {
            await controlTimer(params.id, action);
        } catch (error) {
            popup.error(error.response?.data?.message || 'Failed to update match timer');
        }
    };

    if (isLoading || !activeMatch) {
        return <div className="text-white text-center py-10">Loading match...</div>;
    }

    const isMatchCompleted = activeMatch.status === 'completed';
    const canScore = user?.role === 'referee' || user?.role === 'owner' || user?.role === 'admin';

    return (
        <div className="max-w-4xl mx-auto space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h2 className="text-xl sm:text-2xl font-bold text-white">Match #{activeMatch.matchNumber} - Live Scoring</h2>
                <div className="flex flex-wrap items-center gap-3">
                    <MatchTimer match={activeMatch} canControl={canScore} onControl={handleTimerControl} />
                    <Button
                        variant="ghost"
                        onClick={() => {
                            if (user?.role === 'referee') {
                                router.push('/dashboard/referee/matches');
                            } else if (activeMatch?.tournament) {
                                const tId = activeMatch.tournament._id || activeMatch.tournament;
                                router.push(`/dashboard/tournaments/${tId}/matches`);
                            } else {
                                router.push('/dashboard/tournaments');
                            }
                        }}
                        className="self-start sm:self-auto"
                    >
                        ← Back
                    </Button>
                </div>
            </div>

            {isMatchCompleted && (
                <Card className="p-4 sm:p-6 bg-green-500/10 border-green-500/20">
                    <div className="text-center">
                        <h3 className="text-xl sm:text-2xl font-bold text-green-500 mb-2">Match Completed! 🏆</h3>
                        <p className="text-white text-lg sm:text-xl">
                            Winner: {activeMatch.winner === 'team1' ? activeMatch.team1.name : activeMatch.team2.name}
                        </p>
                    </div>
                </Card>
            )}

            {/* Scoreboard */}
            <Card className="p-4 sm:p-8">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mb-6 sm:mb-8">
                    {/* Team 1 */}
                    <div className="text-center p-4 rounded-xl bg-background/40 sm:bg-transparent border border-white/5 sm:border-0">
                        <h3 className="text-base sm:text-lg font-semibold text-white mb-2 truncate">{activeMatch.team1.name}</h3>
                        <div className="text-5xl sm:text-6xl font-bold text-primary mb-4">
                            {activeMatch.team1.score}
                        </div>
                        {canScore && !isMatchCompleted && (
                            <Button 
                                onClick={() => handleScorePoint('team1')}
                                disabled={scoringBusy}
                                className="w-full"
                                size="lg"
                            >
                                +1 Point
                            </Button>
                        )}
                    </div>

                    {/* VS Separator */}
                    <div className="flex flex-row sm:flex-col items-center justify-center gap-4 sm:gap-0 py-2 sm:py-0 border-y sm:border-y-0 border-white/5">
                        <span className="text-text-muted text-lg sm:text-xl sm:mb-2">vs</span>
                        <div className="text-center">
                            <p className="text-xs sm:text-sm text-text-muted">Target</p>
                            <p className="text-xl sm:text-2xl font-bold text-white">{activeMatch.targetScore}</p>
                        </div>
                        {canScore && activeMatch.scoreHistory?.length > 0 && (
                            <Button 
                                variant="danger" 
                                size="sm" 
                                onClick={handleUndo}
                                disabled={scoringBusy}
                                className="sm:mt-4"
                            >
                                ↶ Undo Last Point
                            </Button>
                        )}
                    </div>

                    {/* Team 2 */}
                    <div className="text-center p-4 rounded-xl bg-background/40 sm:bg-transparent border border-white/5 sm:border-0">
                        <h3 className="text-base sm:text-lg font-semibold text-white mb-2 truncate">{activeMatch.team2.name}</h3>
                        <div className="text-5xl sm:text-6xl font-bold text-primary mb-4">
                            {activeMatch.team2.score}
                        </div>
                        {canScore && !isMatchCompleted && (
                            <Button 
                                onClick={() => handleScorePoint('team2')}
                                disabled={scoringBusy}
                                className="w-full"
                                size="lg"
                            >
                                +1 Point
                            </Button>
                        )}
                    </div>
                </div>
            </Card>

            {/* Score History */}
            <Card className="p-6">
                <h3 className="text-lg font-semibold text-white mb-4">Score History</h3>
                <div className="space-y-2 max-h-96 overflow-y-auto">
                    {activeMatch.scoreHistory && activeMatch.scoreHistory.length > 0 ? (
                        [...activeMatch.scoreHistory].reverse().map((entry, index) => (
                            <div 
                                key={index} 
                                className="flex justify-between items-center p-3 bg-surface-highlight rounded-lg"
                            >
                                <span className="text-white">
                                    {entry.team === 'team1' ? activeMatch.team1.name : activeMatch.team2.name} scored
                                </span>
                                <div className="text-right">
                                    <span className="text-primary font-bold">{entry.score}</span>
                                    <span className="text-text-muted text-xs ml-2">
                                        {new Date(entry.timestamp).toLocaleTimeString()}
                                    </span>
                                </div>
                            </div>
                        ))
                    ) : (
                        <p className="text-text-muted text-center py-4">No points scored yet</p>
                    )}
                </div>
            </Card>
        </div>
    );
}
