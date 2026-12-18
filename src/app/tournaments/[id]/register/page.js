"use client";

import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import Loader from '@/components/ui/Loader';
import useAuthStore from '@/store/useAuthStore';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Breadcrumbs from '@/components/ui/Breadcrumbs';
import { Building2, Calendar, Users, AlertCircle, UserPlus, LogIn, ShieldCheck } from 'lucide-react';

export default function TournamentRegistrationGatePage() {
    const params = useParams();
    const router = useRouter();
    const { user, isLoading: authLoading } = useAuthStore();
    const [tournament, setTournament] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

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
                if (!res.ok) {
                    throw new Error(data.message || 'Tournament not found');
                }
                setTournament(data);
                if (typeof window !== 'undefined' && data?.slug && params.id !== data.slug) {
                    window.history.replaceState(null, '', `/tournaments/${data.slug}/register`);
                }
            } catch (err) {
                console.error('Failed to fetch tournament', err);
                setError(err.message || 'Tournament not found or failed to load.');
            } finally {
                setLoading(false);
            }
        };

        if (params.id) {
            fetchTournament();
        }
    }, [params.id]);

    if (loading || authLoading || user) {
        return <Loader fullScreen text={user ? 'Opening Dashboard Registration...' : 'Loading Tournament...'} />;
    }

    if (error || !tournament) {
        return (
            <div className="min-h-screen bg-background flex flex-col">
                <Navbar />
                <main className="flex-1 flex items-center justify-center p-4 pt-24">
                    <Card className="p-8 text-center max-w-md w-full">
                        <AlertCircle className="w-10 h-10 text-red-400 mx-auto mb-3" />
                        <h2 className="text-xl font-bold text-white mb-2">Tournament Unavailable</h2>
                        <p className="text-text-muted mb-6 text-sm">{error || 'Tournament not found.'}</p>
                        <Link href="/tournamentdetails">
                            <Button variant="secondary">Back to Tournaments</Button>
                        </Link>
                    </Card>
                </main>
                <Footer />
            </div>
        );
    }

    const isRegistrationOpen = tournament.status === 'Draft';
    const isFull = Boolean(
        tournament.maxParticipants && (tournament.registeredCount || 0) >= tournament.maxParticipants
    );
    const encodedRedirect = encodeURIComponent(dashboardRegisterUrl);

    return (
        <div className="min-h-screen bg-background flex flex-col">
            <Navbar />
            <main className="flex-1 pt-24 pb-16 px-4 sm:px-6 lg:px-8">
                <div className="max-w-2xl mx-auto space-y-6">
                    <Breadcrumbs
                        items={[
                            { label: 'Home', href: '/' },
                            { label: 'Tournaments', href: '/tournamentdetails' },
                            { label: tournament.title, href: `/tournaments/${tournamentKey}` },
                            { label: 'Register' }
                        ]}
                    />

                    {/* Tournament Summary */}
                    <Card className="p-6 border-white/10">
                        <div className="flex flex-wrap items-center gap-2 mb-3">
                            <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-primary/15 text-primary border border-primary/25">
                                {tournament.game}{tournament.event ? ` • ${tournament.event}` : ''}
                            </span>
                            <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${
                                isRegistrationOpen
                                    ? 'bg-green-500/15 text-green-400 border-green-500/25'
                                    : 'bg-white/10 text-text-muted border-white/10'
                            }`}>
                                {isRegistrationOpen ? 'Registration Open' : tournament.status}
                            </span>
                            {tournament.ageCategory && tournament.ageCategory !== 'Open Age' && (
                                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-purple-500/15 text-purple-300 border border-purple-500/30">
                                    Age: {tournament.ageCategory}
                                </span>
                            )}
                            {tournament.eligibilityCategory && (
                                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-secondary/15 text-secondary border border-secondary/30">
                                    {tournament.eligibilityCategory === 'Open' ? 'Open Tournament' : tournament.eligibilityCategory}
                                </span>
                            )}
                            {tournament.registrationScope === 'city' && tournament.allowedCity && (
                                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-500/15 text-blue-400 border border-blue-500/30">
                                    City-Based: {tournament.allowedCity} Only
                                </span>
                            )}
                            {tournament.registrationScope === 'internal' && (
                                <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-500/15 text-amber-400 border border-amber-500/30">
                                    Internal • Members Only
                                </span>
                            )}
                        </div>
                        <h1 className="text-2xl sm:text-3xl font-bold text-white mb-3">{tournament.title}</h1>
                        <div className="flex flex-wrap gap-4 text-sm text-text-muted">
                            {tournament.academy?.name && (
                                <span className="inline-flex items-center gap-1.5">
                                    <Building2 className="w-4 h-4 text-primary" />
                                    {tournament.academy.name}
                                </span>
                            )}
                            <span className="inline-flex items-center gap-1.5">
                                <Calendar className="w-4 h-4 text-primary" />
                                {tournament.startDate ? new Date(tournament.startDate).toLocaleDateString() : 'Date TBA'}
                            </span>
                            <span className="inline-flex items-center gap-1.5">
                                <Users className="w-4 h-4 text-primary" />
                                {tournament.registeredCount || 0} / {tournament.maxParticipants || 16} Registered
                            </span>
                        </div>
                    </Card>

                    {/* Gate Card */}
                    {!isRegistrationOpen || isFull ? (
                        <Card className="p-8 text-center space-y-4">
                            <h2 className="text-xl font-bold text-white">
                                {isFull && isRegistrationOpen ? 'Tournament Full' : 'Registration Closed'}
                            </h2>
                            <p className="text-sm text-text-muted">
                                {isFull && isRegistrationOpen
                                    ? 'All registration slots for this tournament are currently filled.'
                                    : tournament.status === 'Active'
                                    ? 'This tournament has already started. Only the hosting academy admin can add participants now.'
                                    : 'This tournament has already ended.'}
                            </p>
                            <Link href={`/tournaments/${tournamentKey}`} className="inline-block">
                                <Button variant="secondary">View Tournament Details &amp; Live Scores</Button>
                            </Link>
                        </Card>
                    ) : (
                        <Card className="p-6 sm:p-8 border-primary/25 text-center space-y-5">
                            <div className="w-14 h-14 rounded-2xl bg-primary/15 border border-primary/30 text-primary flex items-center justify-center mx-auto">
                                <ShieldCheck className="w-7 h-7" />
                            </div>
                            <div className="space-y-2">
                                <h2 className="text-xl font-bold text-white">Player Account Required</h2>
                                <p className="text-sm text-text-muted max-w-md mx-auto">
                                    Tournament registrations are completed inside your Player Dashboard so your matches, wins, and partner history are tracked automatically.
                                </p>
                            </div>
                            <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
                                <Link href={`/signup?redirect=${encodedRedirect}`} className="flex-1">
                                    <Button size="lg" className="w-full justify-center">
                                        <UserPlus className="w-4 h-4 mr-2" />
                                        Register as Player
                                    </Button>
                                </Link>
                                <Link href={`/login?redirect=${encodedRedirect}`} className="flex-1">
                                    <Button variant="secondary" size="lg" className="w-full justify-center">
                                        <LogIn className="w-4 h-4 mr-2" />
                                        Sign In to Register
                                    </Button>
                                </Link>
                            </div>
                        </Card>
                    )}
                </div>
            </main>
            <Footer />
        </div>
    );
}
