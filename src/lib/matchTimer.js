// Shared match timer helpers (server + client safe)

export function getMatchElapsedSeconds(match, nowMs = Date.now()) {
    if (!match) return 0;
    const base = Math.max(0, Number(match.elapsedSeconds) || 0);
    if (match.timerRunning && match.timerStartedAt) {
        const startedMs = new Date(match.timerStartedAt).getTime();
        if (Number.isFinite(startedMs) && nowMs > startedMs) {
            return base + Math.floor((nowMs - startedMs) / 1000);
        }
    }
    return base;
}

export function formatMatchDuration(totalSeconds) {
    const safe = Math.max(0, Math.floor(Number(totalSeconds) || 0));
    const hours = Math.floor(safe / 3600);
    const minutes = Math.floor((safe % 3600) / 60);
    const seconds = safe % 60;
    const mm = String(minutes).padStart(2, '0');
    const ss = String(seconds).padStart(2, '0');
    if (hours > 0) {
        return `${String(hours).padStart(2, '0')}:${mm}:${ss}`;
    }
    return `${mm}:${ss}`;
}

export function startOrResumeTimer(match, now = new Date()) {
    if (!match.startedAt) {
        match.startedAt = now;
    }
    if (!match.timerRunning) {
        match.timerRunning = true;
        match.timerStartedAt = now;
    }
    match.endedAt = null;
}

export function pauseTimer(match, now = new Date()) {
    if (match.timerRunning && match.timerStartedAt) {
        const delta = Math.max(0, Math.floor((now.getTime() - new Date(match.timerStartedAt).getTime()) / 1000));
        match.elapsedSeconds = (Number(match.elapsedSeconds) || 0) + delta;
    }
    match.timerRunning = false;
    match.timerStartedAt = null;
}

export function stopTimerOnComplete(match, now = new Date()) {
    pauseTimer(match, now);
    match.endedAt = now;
}
