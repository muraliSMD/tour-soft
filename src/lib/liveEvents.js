// In-process pub/sub event bus for real-time Server-Sent Events (SSE)
// Stored on globalThis so all Next.js App Router route handlers share the same subscriber set.

const GLOBAL_KEY = '__playnexa_live_listeners__';

function getListeners() {
    if (!globalThis[GLOBAL_KEY]) {
        globalThis[GLOBAL_KEY] = new Set();
    }
    return globalThis[GLOBAL_KEY];
}

export function subscribeLiveUpdates(listener) {
    const listeners = getListeners();
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

export function emitLiveUpdate({ type = 'update', tournamentId = null, matchId = null } = {}) {
    const payload = {
        type,
        tournamentId: tournamentId ? String(tournamentId) : null,
        matchId: matchId ? String(matchId) : null,
        timestamp: Date.now()
    };

    const listeners = getListeners();
    for (const listener of listeners) {
        try {
            listener(payload);
        } catch {
            // Ignore broken stream listeners
        }
    }
}
