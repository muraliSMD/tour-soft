"use client";

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import useAuthStore from '@/store/useAuthStore';

const SESSION_KEY = 'playnexa_presence_session_id';
const HEARTBEAT_INTERVAL_MS = 30 * 1000;

function getOrCreateSessionId() {
    if (typeof window === 'undefined') return '';
    try {
        let id = sessionStorage.getItem(SESSION_KEY);
        if (!id) {
            id = typeof crypto !== 'undefined' && crypto.randomUUID
                ? crypto.randomUUID()
                : `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
            sessionStorage.setItem(SESSION_KEY, id);
        }
        return id;
    } catch {
        return `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    }
}

export default function PresenceTracker() {
    const pathname = usePathname();
    const { user } = useAuthStore();
    const sessionIdRef = useRef('');

    useEffect(() => {
        if (typeof window === 'undefined') return;
        const sessionId = getOrCreateSessionId();
        sessionIdRef.current = sessionId;

        const sendHeartbeat = () => {
            if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
            if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;

            const headers = { 'Content-Type': 'application/json' };
            if (user?.token) {
                headers.Authorization = `Bearer ${user.token}`;
            }

            fetch('/api/presence', {
                method: 'POST',
                headers,
                body: JSON.stringify({
                    sessionId,
                    currentPath: pathname || '/'
                }),
                keepalive: true
            }).catch(() => {});
        };

        sendHeartbeat();

        const intervalId = setInterval(sendHeartbeat, HEARTBEAT_INTERVAL_MS);

        const handleVisibility = () => {
            if (document.visibilityState === 'visible') {
                sendHeartbeat();
            }
        };

        const handlePageHide = () => {
            if (!sessionIdRef.current) return;
            const leaveUrl = `/api/presence?action=leave&sessionId=${encodeURIComponent(sessionIdRef.current)}`;
            if (typeof navigator !== 'undefined' && navigator.sendBeacon) {
                navigator.sendBeacon(leaveUrl);
            }
        };

        document.addEventListener('visibilitychange', handleVisibility);
        window.addEventListener('pagehide', handlePageHide);

        return () => {
            clearInterval(intervalId);
            document.removeEventListener('visibilitychange', handleVisibility);
            window.removeEventListener('pagehide', handlePageHide);
        };
    }, [pathname, user?.token]);

    return null;
}
