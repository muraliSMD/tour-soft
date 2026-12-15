"use client";

import React, { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import Loader from '@/components/ui/Loader';
import api from '@/lib/axios';
import useAuthStore from '@/store/useAuthStore';
import { getDashboardBase } from '@/lib/routes';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Breadcrumbs from '@/components/ui/Breadcrumbs';
import { Building2, Calendar, Users, CheckCircle2, AlertCircle, UserPlus, LogIn } from 'lucide-react';

const TournamentRegistrationPage = () => {
    const params = useParams();
    const { user, activeTenantSlug, isLoading: authLoading } = useAuthStore();
    const [tournament, setTournament] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [submitError, setSubmitError] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [registeredSuccess, setRegisteredSuccess] = useState(false);

    // Form State
    const [teamName, setTeamName] = useState('');
    const [partnerName, setPartnerName] = useState('');
    const [phone, setPhone] = useState('');
    const [isDoubles, setIsDoubles] = useState(false);

    useEffect(() => {
        const fetchTournament = async () => {
            try {
                const res = await fetch(`/api/public/tournaments/${params.id}`, { cache: 'no-store' });
                const data = await res.json();
                if (!res.ok) {
                    throw new Error(data.message || 'Tournament not found');
                }
                setTournament(data);

                const formatStr = `${data.event || ''} ${data.format || ''}`.toLowerCase();
                setIsDoubles(formatStr.includes('double'));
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

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSubmitError('');

        if (!user) return;

        if (isDoubles) {
            if (!teamName.trim()) {
                setSubmitError('Team Name is required for Doubles.');
                return;
            }
            if (!partnerName.trim()) {
                setSubmitError('Partner Name is required for Doubles.');
                return;
            }
        }

        setSubmitting(true);
        try {
            const registrationData = {
                teamName: isDoubles ? teamName.trim() : user.name,
                paymentAmount: tournament?.entryFee || 0,
                teamMembers: [
                    { name: user.name, email: user.email, phone: phone.trim() || undefined }
                ]
            };

            if (isDoubles) {
                registrationData.teamMembers.push({ name: partnerName.trim() });
            }

            await api.post(`/tournaments/${params.id}/register`, registrationData);
            setRegisteredSuccess(true);
        } catch (err) {
            console.error(err);
            setSubmitError(err.response?.data?.message || 'Registration failed. Please try again.');
        } finally {
            setSubmitting(false);
        }
    };

    if (loading || authLoading) return <Loader fullScreen text="Preparing Registration..." />;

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
    const isFull =
        tournament.maxParticipants > 0 &&
        (tournament.registeredCount || 0) >= tournament.maxParticipants;
    const redirectQuery = encodeURIComponent(`/tournaments/${params.id}/register`);
    const dashboardHref = getDashboardBase(user, activeTenantSlug);

    return (
        <div className="min-h-screen bg-background flex flex-col">
            <Navbar />

            <main className="flex-1 pt-24 pb-16 px-4 sm:px-6 lg:px-8">
                <div className="max-w-lg mx-auto">
                    <Breadcrumbs
                        items={[
                            { label: 'Home', href: '/' },
                            { label: 'Tournaments', href: '/tournamentdetails' },
                            { label: tournament.title, href: `/tournaments/${params.id}` },
                            { label: 'Register' }
                        ]}
                    />

                    {/* Tournament Summary Header */}
                    <div className="text-center mt-6 mb-8">
                        {tournament.academy?.name && (
                            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/15 border border-primary/35 text-primary text-xs font-semibold mb-3">
                                <Building2 className="w-3.5 h-3.5" />
                                Hosted by {tournament.academy.name}
                            </div>
                        )}
                        <h1 className="text-2xl sm:text-3xl font-extrabold text-white mb-2">
                            {tournament.title}
                        </h1>
                        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-xs sm:text-sm text-text-muted">
                            <span className="text-secondary font-semibold">
                                {tournament.game}
                                {tournament.event ? ` • ${tournament.event}` : ''}
                            </span>
                            <span>•</span>
                            <span className="inline-flex items-center gap-1">
                                <Calendar className="w-3.5 h-3.5" />
                                {tournament.startDate
                                    ? new Date(tournament.startDate).toLocaleDateString('en-IN', {
                                          day: 'numeric',
                                          month: 'short',
                                          year: 'numeric'
                                      })
                                    : 'Date TBA'}
                            </span>
                            <span>•</span>
                            <span className="inline-flex items-center gap-1">
                                <Users className="w-3.5 h-3.5" />
                                {tournament.registeredCount || 0} / {tournament.maxParticipants || 16} Registered
                            </span>
                        </div>
                    </div>

                    <Card className="p-6 sm:p-8">
                        {registeredSuccess ? (
                            <div className="text-center space-y-5 py-2">
                                <div className="w-14 h-14 rounded-full bg-green-500/15 border border-green-500/30 text-green-400 flex items-center justify-center mx-auto">
                                    <CheckCircle2 className="w-8 h-8" />
                                </div>
                                <div>
                                    <h2 className="text-2xl font-bold text-white mb-2">
                                        Registration Submitted!
                                    </h2>
                                    <p className="text-sm text-text-muted">
                                        You are registered for <strong className="text-white">{tournament.title}</strong> as{' '}
                                        <strong className="text-primary">{isDoubles ? teamName : user?.name}</strong>.
                                    </p>
                                </div>
                                <div className="flex flex-col gap-3 pt-2">
                                    <Link href={dashboardHref} className="w-full">
                                        <Button className="w-full">Go to My Dashboard</Button>
                                    </Link>
                                    <Link href="/tournamentdetails" className="w-full">
                                        <Button variant="secondary" className="w-full">
                                            Browse More Tournaments
                                        </Button>
                                    </Link>
                                </div>
                            </div>
                        ) : !isRegistrationOpen || isFull ? (
                            <div className="text-center space-y-5 py-2">
                                <AlertCircle className="w-10 h-10 text-primary mx-auto" />
                                <div>
                                    <h2 className="text-xl font-bold text-white mb-2">
                                        {isFull && isRegistrationOpen ? 'Tournament Slots Full' : 'Registration Closed'}
                                    </h2>
                                    <p className="text-sm text-text-muted">
                                        {isFull && isRegistrationOpen
                                            ? 'All participant slots for this tournament have been filled.'
                                            : 'This tournament is already underway or completed.'}
                                    </p>
                                </div>
                                <Link href={`/tournaments/${params.id}`} className="block">
                                    <Button variant="secondary" className="w-full">
                                        View Tournament Details &amp; Live Scores
                                    </Button>
                                </Link>
                            </div>
                        ) : !user ? (
                            <div className="text-center space-y-6">
                                <div>
                                    <h2 className="text-xl font-bold text-white mb-2">
                                        Player Account Required
                                    </h2>
                                    <p className="text-sm text-text-muted">
                                        Sign in or create a free player account to register for this tournament. You&apos;ll be brought right back here automatically.
                                    </p>
                                </div>
                                <div className="flex flex-col gap-3">
                                    <Link href={`/signup?redirect=${redirectQuery}`} className="w-full">
                                        <Button className="w-full">
                                            <UserPlus className="w-4 h-4 mr-2" />
                                            Create Player Account &amp; Register
                                        </Button>
                                    </Link>
                                    <Link href={`/login?redirect=${redirectQuery}`} className="w-full">
                                        <Button variant="secondary" className="w-full">
                                            <LogIn className="w-4 h-4 mr-2" />
                                            Already Have an Account? Log In
                                        </Button>
                                    </Link>
                                </div>
                            </div>
                        ) : (
                            <form onSubmit={handleSubmit} className="space-y-5">
                                {submitError && (
                                    <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-sm">
                                        {submitError}
                                    </div>
                                )}

                                <div>
                                    <label className="block text-sm font-medium text-text-muted mb-1.5">
                                        Player Name
                                    </label>
                                    <input
                                        type="text"
                                        value={user.name || ''}
                                        disabled
                                        className="w-full bg-background/60 border border-white/10 rounded-xl px-4 py-2.5 text-gray-300 cursor-not-allowed"
                                    />
                                </div>

                                <div>
                                    <label className="block text-sm font-medium text-text-muted mb-1.5">
                                        Contact Phone (Optional)
                                    </label>
                                    <input
                                        type="tel"
                                        value={phone}
                                        onChange={(e) => setPhone(e.target.value)}
                                        placeholder="Enter mobile number for match updates"
                                        className="w-full bg-surface-highlight border border-white/10 rounded-xl px-4 py-2.5 text-white focus:border-primary focus:outline-none"
                                    />
                                </div>

                                {isDoubles ? (
                                    <>
                                        <div>
                                            <label className="block text-sm font-medium text-text-muted mb-1.5">
                                                Team Name
                                            </label>
                                            <input
                                                type="text"
                                                value={teamName}
                                                onChange={(e) => setTeamName(e.target.value)}
                                                className="w-full bg-surface-highlight border border-white/10 rounded-xl px-4 py-2.5 text-white focus:border-primary focus:outline-none"
                                                placeholder="Enter your Doubles team name"
                                                required
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-text-muted mb-1.5">
                                                Partner Name
                                            </label>
                                            <input
                                                type="text"
                                                value={partnerName}
                                                onChange={(e) => setPartnerName(e.target.value)}
                                                className="w-full bg-surface-highlight border border-white/10 rounded-xl px-4 py-2.5 text-white focus:border-primary focus:outline-none"
                                                placeholder="Enter your Doubles partner's name"
                                                required
                                            />
                                        </div>
                                    </>
                                ) : (
                                    <div className="p-4 bg-primary/10 border border-primary/25 rounded-xl text-primary text-sm">
                                        Registering as a Singles player. Your profile name (<strong>{user.name}</strong>) will be used on the tournament bracket.
                                    </div>
                                )}

                                <Button type="submit" className="w-full" size="lg" disabled={submitting}>
                                    {submitting
                                        ? 'Submitting Registration...'
                                        : isDoubles
                                        ? 'Confirm Doubles Registration'
                                        : 'Confirm Player Registration'}
                                </Button>
                            </form>
                        )}
                    </Card>
                </div>
            </main>

            <Footer />
        </div>
    );
};

export default TournamentRegistrationPage;
