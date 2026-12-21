"use client";

import React from 'react';
import Loader from '@/components/ui/Loader';
import Card from '@/components/ui/Card';
import { ShareRegistrationCard } from '@/components/tournament/ShareRegistrationWidget';
import useTournamentStore from '@/store/useTournamentStore';

export default function TournamentOverviewPage() {
    const { activeTournament } = useTournamentStore();

    if (!activeTournament) {
        return <Loader text="Loading Tournament Details..." />;
    }

    return (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <div className="lg:col-span-2 space-y-6">
                <section>
                    <h2 className="text-xl font-bold text-white mb-4">Tournament Description</h2>
                    <Card className="p-6">
                        <p className="text-text-muted leading-relaxed">
                            Welcome to {activeTournament.title}! This tournament features {activeTournament.game} in a {activeTournament.format} format with up to {activeTournament.maxParticipants} teams.
                        </p>
                    </Card>
                </section>

                {activeTournament.termsAndConditions?.trim() && (
                    <section>
                        <h2 className="text-xl font-bold text-white mb-4">Terms &amp; Conditions</h2>
                        <Card className="p-6">
                            <p className="text-sm text-text-muted leading-relaxed whitespace-pre-line">
                                {activeTournament.termsAndConditions}
                            </p>
                        </Card>
                    </section>
                )}

                <section>
                     <h2 className="text-xl font-bold text-white mb-4">Recent Activity</h2>
                     <Card className="p-6">
                        <div className="space-y-4">
                            <div className="flex gap-4 items-start border-b border-white/5 pb-4 last:border-b-0 last:pb-0">
                                <div className="w-2 h-2 mt-2 rounded-full bg-primary flex-shrink-0"></div>
                                <div>
                                    <p className="text-sm text-text-muted">
                                        <span className="text-white font-medium">
                                            {activeTournament.user?.name || activeTournament.academy?.name || 'Admin'}
                                        </span>{' '}
                                        created the tournament.
                                    </p>
                                    <span className="text-xs text-text-muted/60">
                                        {activeTournament.createdAt
                                            ? new Date(activeTournament.createdAt).toLocaleString('en-IN', {
                                                  day: 'numeric',
                                                  month: 'short',
                                                  year: 'numeric',
                                                  hour: 'numeric',
                                                  minute: '2-digit'
                                              })
                                            : 'Recently'}
                                    </span>
                                </div>
                            </div>
                        </div>
                     </Card>
                </section>
            </div>

            <div className="space-y-6">
                <Card className="p-6">
                    <h3 className="font-semibold text-white mb-4">Information</h3>
                    <div className="space-y-4">
                        <div className="flex justify-between">
                            <span className="text-text-muted">Format</span>
                            <span className="text-white font-medium">{activeTournament.format}</span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-text-muted">Max Teams</span>
                            <span className="text-white font-medium">{activeTournament.maxParticipants}</span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-text-muted">Status</span>
                            <span className="text-white font-medium">{activeTournament.status}</span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-text-muted">Event</span>
                            <span className="text-white font-medium">{activeTournament.event || '-'}</span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-text-muted">Entry Fee</span>
                            <span className="text-primary font-semibold">
                                {activeTournament.entryFee > 0 ? `₹${activeTournament.entryFee}` : 'Free'}
                            </span>
                        </div>
                        <div className="flex justify-between">
                            <span className="text-text-muted">Check-in</span>
                            <span className="text-white font-medium">Disabled</span>
                        </div>
                    </div>
                </Card>

                 <Card className="p-6">
                    <h3 className="font-semibold text-white mb-4">Share Registration</h3>
                    <ShareRegistrationCard tournamentId={activeTournament._id} tournament={activeTournament} />
                 </Card>
            </div>
        </div>
    );
}
