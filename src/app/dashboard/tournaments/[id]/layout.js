"use client";

import React, { useEffect } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import TournamentHeader from '@/components/tournament/TournamentHeader';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import useTournamentStore from '@/store/useTournamentStore';

export default function TournamentLayout({ children }) {
    const params = useParams();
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

    return (
        <div>
            <TournamentHeader
                tournamentId={tournamentId}
                title={activeTournament.title}
                status={activeTournament.status}
                game={activeTournament.game}
                event={activeTournament.event}
            />
            {children}
        </div>
    );
}
