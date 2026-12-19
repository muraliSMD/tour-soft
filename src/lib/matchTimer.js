// Shared match timer helpers (server + client safe)

export const MATCH_TIMER_INACTIVITY_LIMIT_MS = 60 * 60 * 1000; // 1 hour

function toValidMs(value) {
    if (!value) return null;
    const ms = new Date(value).getTime();
    return Number.isFinite(ms) ? ms : null;
}

export function getLastMatchActivityMs(match) {
    if (!match) return null;
    const candidates = [
        toValidMs(match.timerStartedAt),
        toValidMs(match.startedAt),
        toValidMs(match.updatedAt)
    ];

    if (Array.isArray(match.scoreHistory) && match.scoreHistory.length > 0) {
        const lastEntry = match.scoreHistory[match.scoreHistory.length - 1];
        candidates.push(toValidMs(lastEntry?.timestamp));
    }

    const valid = candidates.filter((v) => v !== null);
    return valid.length > 0 ? Math.max(...valid) : null;
}

export function getAutoPauseCutoffMs(match, nowMs = Date.now()) {
    if (!match || match.status === 'completed' || !match.timerRunning || !match.timerStartedAt) {
        return null;
    }
    const startedMs = toValidMs(match.timerStartedAt);
    if (startedMs === null) return null;

    const lastActivityMs = Math.max(startedMs, getLastMatchActivityMs(match) || startedMs);
    if (nowMs - lastActivityMs >= MATCH_TIMER_INACTIVITY_LIMIT_MS) {
        return Math.max(startedMs, Math.min(nowMs, lastActivityMs + MATCH_TIMER_INACTIVITY_LIMIT_MS));
    }
    return null;
}

export function shouldAutoPauseMatchTimer(match, nowMs = Date.now()) {
    return getAutoPauseCutoffMs(match, nowMs) !== null;
}

export function getMatchElapsedSeconds(match, nowMs = Date.now()) {
    if (!match) return 0;
    const base = Math.max(0, Number(match.elapsedSeconds) || 0);
    if (match.timerRunning && match.timerStartedAt) {
        const startedMs = toValidMs(match.timerStartedAt);
        const cutoffMs = getAutoPauseCutoffMs(match, nowMs);
        const effectiveNowMs = cutoffMs !== null ? cutoffMs : nowMs;
        if (startedMs !== null && effectiveNowMs > startedMs) {
            return base + Math.floor((effectiveNowMs - startedMs) / 1000);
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
    match.autoPaused = false;
    match.autoPausedAt = null;
    match.endedAt = null;
}

export function pauseTimer(match, now = new Date(), options = {}) {
    const { autoPaused = false } = options;
    const cutoffMs = getAutoPauseCutoffMs(match, now.getTime());
    const effectiveEndMs = cutoffMs !== null ? cutoffMs : now.getTime();

    if (match.timerRunning && match.timerStartedAt) {
        const startedMs = toValidMs(match.timerStartedAt);
        const delta = startedMs !== null ? Math.max(0, Math.floor((effectiveEndMs - startedMs) / 1000)) : 0;
        match.elapsedSeconds = (Number(match.elapsedSeconds) || 0) + delta;
    }
    match.timerRunning = false;
    match.timerStartedAt = null;
    if (autoPaused || cutoffMs !== null) {
        match.autoPaused = true;
        match.autoPausedAt = new Date(effectiveEndMs);
    } else {
        match.autoPaused = false;
        match.autoPausedAt = null;
    }
}

export function stopTimerOnComplete(match, now = new Date()) {
    pauseTimer(match, now);
    match.endedAt = now;
}
