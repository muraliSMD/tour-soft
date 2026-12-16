import { subscribeLiveUpdates } from '@/lib/liveEvents';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

// GET /api/public/live/stream?tournamentId=<optional>
// Real-time Server-Sent Events (SSE) stream for live tournament scores, winners, and bracket updates.
export async function GET(req) {
    const { searchParams } = new URL(req.url);
    const filterTournamentId = searchParams.get('tournamentId')?.trim() || null;

    const encoder = new TextEncoder();
    let unsubscribe = null;
    let heartbeat = null;

    const stream = new ReadableStream({
        start(controller) {
            const safeEnqueue = (chunk) => {
                try {
                    controller.enqueue(encoder.encode(chunk));
                } catch {
                    // Stream already closed
                }
            };

            // Initial handshake event
            safeEnqueue(`data: ${JSON.stringify({ type: 'connected', timestamp: Date.now() })}\n\n`);

            unsubscribe = subscribeLiveUpdates((event) => {
                if (filterTournamentId && event.tournamentId && event.tournamentId !== filterTournamentId) {
                    return;
                }
                safeEnqueue(`data: ${JSON.stringify(event)}\n\n`);
            });

            // Keep-alive comment every 20s to prevent proxy/browser idle timeouts
            heartbeat = setInterval(() => {
                safeEnqueue(`: keep-alive ${Date.now()}\n\n`);
            }, 20000);

            req.signal?.addEventListener('abort', () => {
                if (heartbeat) clearInterval(heartbeat);
                if (unsubscribe) unsubscribe();
                try {
                    controller.close();
                } catch {
                    // Already closed
                }
            });
        },
        cancel() {
            if (heartbeat) clearInterval(heartbeat);
            if (unsubscribe) unsubscribe();
        }
    });

    return new Response(stream, {
        headers: {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache, no-transform',
            Connection: 'keep-alive',
            'X-Accel-Buffering': 'no'
        }
    });
}
