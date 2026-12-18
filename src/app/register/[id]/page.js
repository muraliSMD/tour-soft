"use client";

import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import Loader from '@/components/ui/Loader';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import useAuthStore from '@/store/useAuthStore';
import { ShieldCheck, UserPlus, LogIn, Building2, Calendar, Users } from 'lucide-react';

export default function PublicRegistrationRedirectPage() {
    const params = useParams();
    const router = useRouter();
    const { user, isLoading: authLoading } = useAuthStore();

    const [tournament, setTournament] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    const tournamentKey = tournament?.slug || params.id;
    const dashboardRegisterUrl = `/dashboard/tournaments/${tournamentKey}/register`;

    useEffect(() => {
        if (!authLoading && user && params.id) {
            router.replace(dashboardRegisterUrl);
        }
    }, [authLoading, user, params.id, router, dashboardRegisterUrl]);

    useEffect(() => {
        const fetchTournament = async () => {
            try {
                const res = await fetch(`/api/public/tournaments/${params.id}`, { cache: 'no-store' });
                const data = await res.json();
                if (!res.ok) throw new Error(data.message || 'Failed to load tournament');
                setTournament(data);
                if (typeof window !== 'undefined' && data?.slug && params.id !== data.slug) {
                    window.history.replaceState(null, '', `/register/${data.slug}`);
                }
            } catch (err) {
                setError(err.message || 'Failed to load tournament');
            } finally {
                setLoading(false);
            }
        };
        if (params.id) fetchTournament();
    }, [params.id]);

    if (loading || authLoading || user) {
        return <Loader fullScreen text={user ? 'Opening Dashboard Registration...' : 'Loading Tournament...'} />;
    }

    if (error && !tournament) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-background text-white p-4">
                <Card className="p-8 text-center max-w-md w-full space-y-3">
                    <h1 className="text-2xl font-bold">Tournament Unavailable</h1>
                    <p className="text-text-muted text-sm">{error}</p>
                    <Link href="/tournamentdetails" className="inline-block pt-2">
                        <Button variant="secondary">Browse Tournaments</Button>
                    </Link>
                </Card>
            </div>
        );
    }

    if (tournament && tournament.status !== 'Draft') {
        return (
            <div className="min-h-screen flex items-center justify-center bg-background p-4">
                <Card className="w-full max-w-md p-8 text-center space-y-4">
                    <h2 className="text-2xl font-bold text-white">Registration Closed</h2>
                    <p className="text-sm text-text-muted leading-relaxed">
                        {tournament.status === 'Active'
                            ? `${tournament.title} has already started. Self-registration is closed — only the hosting academy admin can add teams now.`
                            : `${tournament.title} has already ended.`}
                    </p>
                    <div className="pt-2 flex flex-col gap-2.5">
                        <Link href={`/tournaments/${tournamentKey}`} className="w-full">
                            <Button className="w-full">View Live Scores &amp; Brackets</Button>
                        </Link>
                        <Link href="/tournamentdetails" className="w-full">
                            <Button variant="secondary" className="w-full">Browse Open Tournaments</Button>
                        </Link>
                    </div>
                </Card>
            </div>
        );
    }

    const encodedRedirect = encodeURIComponent(dashboardRegisterUrl);

    return (
        <div className="min-h-screen bg-background py-12 px-4 sm:px-6 lg:px-8 flex items-center justify-center">
            <div className="max-w-lg w-full space-y-6">
                <div className="text-center space-y-2">
                    {tournament?.academy?.name && (
                        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/15 text-primary text-xs font-semibold">
                            <Building2 className="w-3.5 h-3.5" />
                            Hosted by {tournament.academy.name}
                        </div>
                    )}
                    <h1 className="text-2xl sm:text-3xl font-bold text-white">{tournament?.title}</h1>
                    <div className="flex flex-wrap items-center justify-center gap-3 text-text-muted text-sm">
                        <span className="inline-flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 text-primary" />
                            {tournament?.startDate ? new Date(tournament.startDate).toLocaleDateString() : 'Date TBA'}
                        </span>
                        <span>•</span>
                        <span>{tournament?.game}{tournament?.event ? ` (${tournament.event})` : ''}</span>
                        {tournament?.ageCategory && tournament.ageCategory !== 'Open Age' && (
                            <>
                                <span>•</span>
                                <span className="text-purple-300 font-semibold">{tournament.ageCategory}</span>
                            </>
                        )}
                        {tournament?.eligibilityCategory && (
                            <>
                                <span>•</span>
                                <span className="text-secondary font-medium">
                                    {tournament.eligibilityCategory === 'Open' ? 'Open Tournament' : tournament.eligibilityCategory}
                                </span>
                            </>
                        )}
                        {tournament?.registrationScope === 'city' && tournament?.allowedCity && (
                            <>
                                <span>•</span>
                                <span className="text-blue-400 font-medium">{tournament.allowedCity} Only</span>
                            </>
                        )}
                        {tournament?.registrationScope === 'internal' && (
                            <>
                                <span>•</span>
                                <span className="text-amber-400 font-medium">Members Only</span>
                            </>
                        )}
                        {tournament?.maxParticipants && (
                            <>
                                <span>•</span>
                                <span className="inline-flex items-center gap-1">
                                    <Users className="w-3.5 h-3.5 text-primary" />
                                    {tournament.registeredCount ?? 0} / {tournament.maxParticipants}
                                </span>
                            </>
                        )}
                    </div>
                </div>

                <Card className="p-6 sm:p-8 text-center space-y-5 border-primary/25">
                    <div className="w-14 h-14 rounded-2xl bg-primary/15 border border-primary/30 text-primary flex items-center justify-center mx-auto">
                        <ShieldCheck className="w-7 h-7" />
                    </div>
                    <div className="space-y-2">
                        <h2 className="text-xl font-bold text-white">Register as Player to Continue</h2>
                        <p className="text-sm text-text-muted">
                            Please create a player account or sign in first. Once logged in, you will register for this tournament directly from your dashboard.
                        </p>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-3 pt-1">
                        <Link href={`/signup?redirect=${encodedRedirect}`} className="flex-1">
                            <Button size="lg" className="w-full justify-center">
                                <UserPlus className="w-4 h-4 mr-2" />
                                Register as Player
                            </Button>
                        </Link>
                        <Link href={`/login?redirect=${encodedRedirect}`} className="flex-1">
                            <Button variant="secondary" size="lg" className="w-full justify-center">
                                <LogIn className="w-4 h-4 mr-2" />
                                Sign In
                            </Button>
                        </Link>
                    </div>
                </Card>
            </div>
        </div>
    );
}
