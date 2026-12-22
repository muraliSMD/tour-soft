"use client";

import React, { useEffect } from 'react';
import Link from 'next/link';
import { useParams, usePathname, useRouter } from 'next/navigation';
import TournamentHeader from '@/components/tournament/TournamentHeader';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import useTournamentStore from '@/store/useTournamentStore';

export default function TournamentLayout({ children }) {
    const params = useParams();
    const pathname = usePathname();
    const router = useRouter();
    const tournamentId = params?.id;
    const { activeTournament, getTournament, isError, message } = useTournamentStore();

    useEffect(() => {
        if (tournamentId) {
            getTournament(tournamentId);
        }
    }, [tournamentId, getTournament]);

    const isLoadedForCurrentId =
        activeTournament &&
        (activeTournament._id === tournamentId || activeTournament.slug === tournamentId);

    // Automatically upgrade ObjectId URLs to clean tournament slug URLs (e.g. /tournaments/summer-cup/registrations)
    useEffect(() => {
        if (!isLoadedForCurrentId || !activeTournament?.slug || !tournamentId) return;
        if (tournamentId !== activeTournament.slug && pathname) {
            const updatedPath = pathname.replace(
                `/tournaments/${tournamentId}`,
                `/tournaments/${activeTournament.slug}`
            );
            if (updatedPath !== pathname) {
                const search = typeof window !== 'undefined' ? window.location.search : '';
                router.replace(`${updatedPath}${search}`);
            }
        }
    }, [isLoadedForCurrentId, activeTournament?.slug, tournamentId, pathname, router]);

    if (!isLoadedForCurrentId) {
        if (isError) {
            return (
                <Card className="p-8 text-center max-w-lg mx-auto my-8 space-y-4">
                    <h2 className="text-xl font-bold text-white">Unable to Load Tournament</h2>
                    <p className="text-sm text-red-400">{message || 'Tournament not found or access denied.'}</p>
                    <Link href="/dashboard/tournaments">
                        <Button variant="secondary" size="sm">← Back to Tournaments</Button>
                    </Link>
                </Card>
            );
        }
        return <div className="text-white text-center py-10">Loading tournament...</div>;
    }

    const tournamentKey = activeTournament.slug || tournamentId;

    return (
        <div>
            <TournamentHeader
                tournamentId={tournamentKey}
                title={activeTournament.title}
                status={activeTournament.status}
                game={activeTournament.game}
                event={activeTournament.event}
            />
            {children}
        </div>
    );
}
