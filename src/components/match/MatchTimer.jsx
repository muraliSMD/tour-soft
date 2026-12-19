"use client";

import React, { useEffect, useRef, useState } from 'react';
import { Clock, Pause, Play } from 'lucide-react';
import { getMatchElapsedSeconds, formatMatchDuration, shouldAutoPauseMatchTimer } from '@/lib/matchTimer';

export default function MatchTimer({ match, canControl = false, onControl, compact = false, disabledStart = false, disabledStartTitle = 'Select winning points (21 or 30) first' }) {
    const [nowMs, setNowMs] = useState(() => Date.now());
    const [busy, setBusy] = useState(false);
    const autoPauseSentForRef = useRef(null);

    const autoPausedByInactivity = shouldAutoPauseMatchTimer(match, nowMs);
    const isRunning = Boolean(match?.timerRunning && match?.status !== 'completed' && !autoPausedByInactivity);
    const isPaused = Boolean((!match?.timerRunning || autoPausedByInactivity) && match?.status === 'in-progress');
    const isAutoPaused = Boolean(isPaused && (match?.autoPaused || autoPausedByInactivity));
    const isCompleted = match?.status === 'completed';

    useEffect(() => {
        if (!isRunning) return;
        const interval = setInterval(() => {
            setNowMs(Date.now());
        }, 1000);
        return () => clearInterval(interval);
    }, [isRunning]);

    useEffect(() => {
        if (!match?.timerRunning) {
            autoPauseSentForRef.current = null;
            return;
        }
        if (!canControl || !onControl || !autoPausedByInactivity || busy) return;
        const sessionKey = `${match?._id || ''}:${match?.timerStartedAt || ''}`;
        if (autoPauseSentForRef.current === sessionKey) return;
        autoPauseSentForRef.current = sessionKey;
        Promise.resolve(onControl('pause')).catch(() => {
            autoPauseSentForRef.current = null;
        });
    }, [canControl, onControl, autoPausedByInactivity, busy, match?._id, match?.timerRunning, match?.timerStartedAt]);

    const elapsedSeconds = getMatchElapsedSeconds(match, nowMs);
    const formatted = formatMatchDuration(elapsedSeconds);

    const handleAction = async (action) => {
        if (!onControl || busy) return;
        setBusy(true);
        try {
            await onControl(action);
            setNowMs(Date.now());
        } finally {
            setBusy(false);
        }
    };

    if (compact) {
        if (!isRunning && !isPaused && !isCompleted && elapsedSeconds === 0) {
            return null;
        }
        return (
            <span
                className={`inline-flex items-center gap-1.5 text-[11px] font-mono font-semibold tabular-nums px-2 py-0.5 rounded-full border ${
                    isRunning
                        ? 'bg-green-500/10 text-green-400 border-green-500/25'
                        : isPaused
                        ? 'bg-yellow-500/10 text-yellow-400 border-yellow-500/25'
                        : 'bg-white/5 text-text-muted border-white/10'
                }`}
            >
                <Clock className="w-3 h-3 shrink-0" />
                <span>{formatted}</span>
                {isPaused && (
                    <span className="font-sans text-[9px] uppercase font-bold">
                        {isAutoPaused ? 'Auto-Paused' : 'Paused'}
                    </span>
                )}
            </span>
        );
    }

    return (
        <div className="flex flex-wrap items-center justify-center gap-3 px-4 py-2.5 rounded-xl bg-background/70 border border-white/10">
            <div className="flex items-center gap-2">
                {isRunning && <span className="w-2 h-2 rounded-full bg-green-500 animate-pulse" />}
                <Clock className={`w-4 h-4 ${isRunning ? 'text-green-400' : isPaused ? 'text-yellow-400' : 'text-text-muted'}`} />
                <span className="font-mono text-lg sm:text-xl font-bold text-white tabular-nums tracking-wider">
                    {formatted}
                </span>
                {isPaused && (
                    <span
                        title={isAutoPaused ? 'Timer paused automatically after 1 hour with no match updates' : 'Timer paused'}
                        className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-yellow-500/15 text-yellow-400 border border-yellow-500/30"
                    >
                        {isAutoPaused ? 'Auto-Paused (1h idle)' : 'Paused'}
                    </span>
                )}
                {isCompleted && (
                    <span className="text-xs text-text-muted font-medium">Total Time</span>
                )}
            </div>

            {canControl && !isCompleted && (
                <div className="flex items-center gap-2">
                    {isRunning ? (
                        <button
                            type="button"
                            onClick={() => handleAction('pause')}
                            disabled={busy}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-yellow-500/15 hover:bg-yellow-500/25 text-yellow-400 border border-yellow-500/30 transition-colors cursor-pointer disabled:opacity-50"
                        >
                            <Pause className="w-3.5 h-3.5" />
                            {busy ? 'Pausing...' : 'Pause'}
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={() => handleAction(match?.status === 'pending' ? 'start' : 'resume')}
                            disabled={busy || (match?.status === 'pending' && disabledStart)}
                            title={match?.status === 'pending' && disabledStart ? disabledStartTitle : undefined}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-green-500/15 hover:bg-green-500/25 text-green-400 border border-green-500/30 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                            <Play className="w-3.5 h-3.5" />
                            {busy ? 'Starting...' : (match?.status === 'pending' ? 'Start Timer' : 'Resume')}
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}
