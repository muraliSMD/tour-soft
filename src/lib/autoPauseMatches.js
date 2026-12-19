import Match from '@/models/Match';
import { getAutoPauseCutoffMs } from '@/lib/matchTimer';
import { emitLiveUpdate } from '@/lib/liveEvents';

/**
 * Automatically pause any running match timers that have been active for more than
 * 1 hour without any match data updates (score changes or timer actions).
 * Safe for both Mongoose documents and `.lean()` objects, and uses an atomic
 * `timerRunning: true` filter in MongoDB to prevent double-counting under concurrent reads.
 */
export async function autoPauseStaleMatches(matchesOrSingle, now = new Date()) {
    if (!matchesOrSingle) return matchesOrSingle;
    const list = Array.isArray(matchesOrSingle) ? matchesOrSingle : [matchesOrSingle];
    const nowMs = now.getTime();

    await Promise.all(
        list.map(async (match) => {
            if (!match || !match._id) return;
            const cutoffMs = getAutoPauseCutoffMs(match, nowMs);
            if (cutoffMs === null) return;

            const startedMs = new Date(match.timerStartedAt).getTime();
            const delta = Number.isFinite(startedMs)
                ? Math.max(0, Math.floor((cutoffMs - startedMs) / 1000))
                : 0;
            const newElapsed = Math.max(0, Number(match.elapsedSeconds) || 0) + delta;
            const pausedAtDate = new Date(cutoffMs);

            match.elapsedSeconds = newElapsed;
            match.timerRunning = false;
            match.timerStartedAt = null;
            match.autoPaused = true;
            match.autoPausedAt = pausedAtDate;

            try {
                const res = await Match.updateOne(
                    { _id: match._id, timerRunning: true },
                    {
                        $set: {
                            elapsedSeconds: newElapsed,
                            timerRunning: false,
                            timerStartedAt: null,
                            autoPaused: true,
                            autoPausedAt: pausedAtDate
                        }
                    }
                );
                if (res?.modifiedCount > 0) {
                    emitLiveUpdate({
                        type: 'timer-auto-paused',
                        tournamentId: match.tournament?._id || match.tournament,
                        matchId: match._id
                    });
                }
            } catch (err) {
                console.error(`Failed to auto-pause stale timer for match ${match._id}:`, err);
            }
        })
    );

    return matchesOrSingle;
}
