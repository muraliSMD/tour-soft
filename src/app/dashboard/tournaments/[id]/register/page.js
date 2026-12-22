"use client";

import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Building2, Calendar, Users, Award, UserCheck, Mail, Copy, Check, MessageCircle, ExternalLink } from 'lucide-react';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import DatePicker from '@/components/ui/DatePicker';
import Loader from '@/components/ui/Loader';
import api from '@/lib/axios';
import useRegistrationStore from '@/store/useRegistrationStore';
import useAuthStore from '@/store/useAuthStore';
import { popup } from '@/store/usePopupStore';
import { isAgeRestrictedCategory, validatePlayerAgeForCategory, calculateAgeOnDate } from '@/lib/tournamentAge';
import { normalizeWhatsAppNumber } from '@/lib/whatsapp';

export default function TournamentRegisterPage() {
    const params = useParams();
    const router = useRouter();
    const { user } = useAuthStore();
    const { registerTeam, isLoading, message, isError } = useRegistrationStore();

    const [tournament, setTournament] = useState(null);
    const [loadingTournament, setLoadingTournament] = useState(true);
    const [loadError, setLoadError] = useState('');
    const [directoryPlayers, setDirectoryPlayers] = useState([]);
    const [fieldErrors, setFieldErrors] = useState({});
    const [partnerLookup, setPartnerLookup] = useState(null);
    const [submittedResult, setSubmittedResult] = useState(null);
    const [copiedInvite, setCopiedInvite] = useState(false);
    const [acceptedTerms, setAcceptedTerms] = useState(false);

    const [formData, setFormData] = useState({
        teamName: '',
        city: '',
        player1Name: '',
        player1Email: '',
        player1Phone: '',
        player1Dob: '',
        partnerName: '',
        partnerEmail: '',
        partnerPhone: '',
        partnerDob: ''
    });

    const requiresAgeCheck = useMemo(
        () => isAgeRestrictedCategory(tournament?.ageCategory),
        [tournament?.ageCategory]
    );
    const ageReferenceDate = useMemo(
        () => tournament?.ageCutoffDate || tournament?.startDate || new Date(),
        [tournament?.ageCutoffDate, tournament?.startDate]
    );

    const isPartnerEvent = useMemo(() => {
        if (!tournament) return false;
        const label = `${tournament.event || ''} ${tournament.format || ''}`.toLowerCase();
        return label.includes('double') || label.includes('mixed') || label.includes('jumbled');
    }, [tournament]);

    useEffect(() => {
        let active = true;
        const fetchAll = async () => {
            try {
                const [tourRes, playersRes] = await Promise.all([
                    fetch(`/api/public/tournaments/${params.id}`, { cache: 'no-store' }),
                    api.get(`/tournaments/${params.id}/eligible-players`).catch(() => ({ data: { data: [] } }))
                ]);
                const tourData = await tourRes.json();
                if (!tourRes.ok) {
                    throw new Error(tourData.message || 'Tournament not found');
                }
                if (!active) return;
                setTournament(tourData);
                const list = Array.isArray(playersRes.data?.data)
                    ? playersRes.data.data
                    : (Array.isArray(playersRes.data) ? playersRes.data : []);
                setDirectoryPlayers(list);
            } catch (err) {
                if (active) setLoadError(err.message || 'Failed to load tournament details.');
            } finally {
                if (active) setLoadingTournament(false);
            }
        };
        if (params.id) fetchAll();
        return () => { active = false; };
    }, [params.id]);

    // Pre-fill logged-in player's details
    useEffect(() => {
        if (!user) return;
        setFormData((prev) => ({
            ...prev,
            player1Name: prev.player1Name || user.name || '',
            player1Email: prev.player1Email || user.email || '',
            player1Phone: prev.player1Phone || user.phone || '',
            city: prev.city || user.city || '',
            teamName: prev.teamName || (!isPartnerEvent ? (user.name || '') : '')
        }));
    }, [user, isPartnerEvent]);

    useEffect(() => {
        if (!isPartnerEvent || !params.id) {
            return;
        }
        const cleanEmail = formData.partnerEmail.trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            return;
        }

        let active = true;
        const timer = setTimeout(async () => {
            try {
                const res = await api.get(`/tournaments/${params.id}/partner-check?email=${encodeURIComponent(cleanEmail)}`);
                if (!active) return;
                const data = res.data;
                setPartnerLookup({ email: cleanEmail, ...data });
                if (data?.partner?.name) {
                    setFormData((prev) => ({
                        ...prev,
                        partnerName: prev.partnerName.trim() ? prev.partnerName : data.partner.name,
                        partnerPhone: prev.partnerPhone.trim() ? prev.partnerPhone : (data.partner.phone || ''),
                        teamName: prev.teamName.trim()
                            ? prev.teamName
                            : `${prev.player1Name || user?.name || 'Player 1'} & ${data.partner.name}`
                    }));
                }
            } catch {
                if (active) setPartnerLookup(null);
            }
        }, 400);

        return () => {
            active = false;
            clearTimeout(timer);
        };
    }, [isPartnerEvent, params.id, formData.partnerEmail, user?.name]);

    const selectablePartners = useMemo(() => {
        const myEmail = (user?.email || '').trim().toLowerCase();
        const myUserId = user?._id ? String(user._id) : '';
        return directoryPlayers.filter((p) => {
            if (!p?.name) return false;
            if (p.alreadyRegistered) return false;
            if (myEmail && p.email?.trim().toLowerCase() === myEmail) return false;
            if (myUserId && (String(p.userId || '') === myUserId || String(p.user || '') === myUserId)) return false;
            return true;
        });
    }, [directoryPlayers, user]);

    const myRankingPoints = useMemo(() => {
        const myEmail = (user?.email || '').trim().toLowerCase();
        const myUserId = user?._id ? String(user._id) : '';
        const me = directoryPlayers.find(
            (p) =>
                (myEmail && p.email?.trim().toLowerCase() === myEmail) ||
                (myUserId && (String(p.userId || '') === myUserId || String(p.user || '') === myUserId))
        );
        return me?.rankingPoints || 0;
    }, [directoryPlayers, user]);

    const matchedPartnerPoints = useMemo(() => {
        const pEmail = formData.partnerEmail.trim().toLowerCase();
        if (!pEmail) return 0;
        if (partnerLookup?.email === pEmail && partnerLookup?.partner) {
            return partnerLookup.partner.rankingPoints || 0;
        }
        const found = directoryPlayers.find(
            (p) => p.email?.trim().toLowerCase() === pEmail
        );
        return found?.rankingPoints || 0;
    }, [directoryPlayers, formData.partnerEmail, partnerLookup]);

    const handleSelectRegisteredPartner = (playerId) => {
        if (!playerId) return;
        const picked = selectablePartners.find((p) => p._id === playerId);
        if (!picked || picked.alreadyRegistered || picked.scheduleConflict) return;
        setFormData((prev) => ({
            ...prev,
            partnerName: picked.name || '',
            partnerEmail: picked.email || '',
            partnerPhone: picked.phone || '',
            teamName: prev.teamName || `${prev.player1Name || user?.name || 'Player 1'} & ${picked.name}`
        }));
        setFieldErrors((prev) => ({ ...prev, partnerName: '', partnerEmail: '', teamName: '' }));
    };

    const handleChange = (field, value) => {
        setFormData((prev) => ({ ...prev, [field]: value }));
        if (fieldErrors[field]) {
            setFieldErrors((prev) => ({ ...prev, [field]: '' }));
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (isLoading) return;

        const errs = {};
        if (!formData.player1Name.trim()) {
            errs.player1Name = 'Your name is required.';
        }
        if (tournament?.registrationScope === 'city' && tournament?.allowedCity) {
            const requiredCity = tournament.allowedCity.trim();
            if (!formData.city.trim()) {
                errs.city = `City is required (${requiredCity} players only).`;
            } else if (formData.city.trim().toLowerCase() !== requiredCity.toLowerCase()) {
                errs.city = `This is a city-based tournament for ${requiredCity} players only.`;
            }
        }
        if (requiresAgeCheck) {
            const p1AgeCheck = validatePlayerAgeForCategory({
                dob: formData.player1Dob,
                ageCategory: tournament.ageCategory,
                referenceDate: ageReferenceDate
            });
            if (!p1AgeCheck.valid) {
                errs.player1Dob = p1AgeCheck.message;
            }
        }
        if (isPartnerEvent) {
            if (!formData.teamName.trim()) {
                errs.teamName = 'Team name is required for Doubles / Mixed / Jumbled events.';
            }
            if (!formData.partnerName.trim()) {
                errs.partnerName = 'Partner name is required.';
            }
            if (requiresAgeCheck) {
                const p2AgeCheck = validatePlayerAgeForCategory({
                    dob: formData.partnerDob,
                    ageCategory: tournament.ageCategory,
                    referenceDate: ageReferenceDate
                });
                if (!p2AgeCheck.valid) {
                    errs.partnerDob = p2AgeCheck.message;
                }
            }
            if (!formData.partnerEmail.trim()) {
                errs.partnerEmail = "Partner's login email is required so they can be notified and log in to view matches.";
            } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.partnerEmail.trim())) {
                errs.partnerEmail = 'Please enter a valid partner email address.';
            } else if (
                (formData.player1Email || user?.email || '').trim().toLowerCase() ===
                formData.partnerEmail.trim().toLowerCase()
            ) {
                errs.partnerEmail = 'Partner email must be different from your own email.';
            } else if (partnerLookup?.alreadyRegistered) {
                errs.partnerEmail = `Partner (${formData.partnerEmail.trim()}) is already registered in this tournament.`;
            } else if (partnerLookup?.scheduleConflict) {
                errs.partnerEmail = `Partner is already registered in "${partnerLookup.scheduleConflict.tournamentTitle}" on ${partnerLookup.scheduleConflict.dateLabel}.`;
            }
        }
        if (tournament?.termsAndConditions?.trim() && !acceptedTerms) {
            errs.acceptedTerms = 'Please accept the Tournament Terms & Conditions to continue.';
        }
        setFieldErrors(errs);
        if (Object.keys(errs).length > 0) return;

        const teamMembers = [
            {
                name: formData.player1Name.trim(),
                email: (formData.player1Email || user?.email || '').trim().toLowerCase(),
                phone: formData.player1Phone.trim(),
                ...(requiresAgeCheck && formData.player1Dob ? { dateOfBirth: formData.player1Dob } : {})
            }
        ];

        if (isPartnerEvent) {
            teamMembers.push({
                name: formData.partnerName.trim(),
                email: formData.partnerEmail.trim().toLowerCase(),
                phone: formData.partnerPhone.trim(),
                ...(requiresAgeCheck && formData.partnerDob ? { dateOfBirth: formData.partnerDob } : {})
            });
        }

        const payload = {
            teamName: isPartnerEvent ? formData.teamName.trim() : (formData.teamName.trim() || formData.player1Name.trim()),
            city: formData.city.trim(),
            teamMembers
        };

        try {
            const result = await registerTeam(params.id, payload);
            if (isPartnerEvent && result?.partnerIntimation) {
                setSubmittedResult(result);
                return;
            }
            await popup.success('Registration submitted successfully! Awaiting admin approval.', 'Registration Submitted');
            router.push(user?.role === 'player' ? '/dashboard/player' : `/dashboard/tournaments/${params.id}`);
        } catch (error) {
            console.error('Registration error:', error);
            popup.error(error.response?.data?.message || 'Registration failed');
        }
    };

    if (submittedResult?.partnerIntimation) {
        const intimation = submittedResult.partnerIntimation;
        const inviteUrl = intimation.actionUrl || (
            typeof window !== 'undefined'
                ? `${window.location.origin}/${intimation.hasAccount ? 'login' : 'signup'}?email=${encodeURIComponent(intimation.email)}&redirect=${encodeURIComponent(`/dashboard/player/${tournament?.slug || params.id}`)}`
                : ''
        );
        const waDigits = normalizeWhatsAppNumber(intimation.phone, '91');
        const waMessage = `Hi ${intimation.name || 'Partner'}, I registered our team "${submittedResult.teamName}" for ${tournament?.title || 'the tournament'} on Play Nexa using your email (${intimation.email}). Please ${intimation.hasAccount ? 'log in' : 'sign up'} with that exact email here to view our matches and scores: ${inviteUrl}`;
        const waUrl = waDigits
            ? `https://wa.me/${waDigits}?text=${encodeURIComponent(waMessage)}`
            : `https://wa.me/?text=${encodeURIComponent(waMessage)}`;

        const handleCopyInvite = async () => {
            if (!inviteUrl) return;
            try {
                await navigator.clipboard.writeText(inviteUrl);
                setCopiedInvite(true);
                setTimeout(() => setCopiedInvite(false), 2500);
            } catch {
                // Ignore clipboard failure
            }
        };

        return (
            <div className="max-w-2xl mx-auto py-8">
                <Card className="p-6 sm:p-8 space-y-5 border-green-500/30 bg-green-500/5">
                    <div className="flex items-start gap-3">
                        <div className="w-10 h-10 rounded-xl bg-green-500/20 border border-green-500/30 flex items-center justify-center shrink-0">
                            <Check className="w-5 h-5 text-green-400" />
                        </div>
                        <div>
                            <h2 className="text-xl sm:text-2xl font-bold text-white">Registration Submitted!</h2>
                            <p className="text-sm text-text-muted mt-1">
                                Team <strong className="text-white">{submittedResult.teamName}</strong> is registered for{' '}
                                <strong className="text-white">{tournament?.title}</strong> and awaiting admin approval.
                            </p>
                        </div>
                    </div>

                    <div className="p-4 rounded-xl bg-surface border border-white/10 space-y-3">
                        <div className="flex items-center gap-2 text-sm font-semibold text-white">
                            <Mail className="w-4 h-4 text-primary" />
                            Partner Intimation ({intimation.name} · {intimation.email})
                        </div>
                        <p className="text-xs sm:text-sm text-text-muted leading-relaxed">
                            {intimation.hasAccount ? (
                                <>
                                    Your partner already has a Play Nexa account.{' '}
                                    {intimation.inAppNotified && 'We sent an in-app dashboard notification '}
                                    {intimation.emailSent ? 'and an email intimation ' : ''}
                                    telling them to log in with <strong className="text-white">{intimation.email}</strong>.
                                </>
                            ) : (
                                <>
                                    Your partner doesn&apos;t have a Play Nexa account yet.{' '}
                                    {intimation.emailSent
                                        ? `We emailed an invite link to ${intimation.email} `
                                        : `Share the link below with ${intimation.email} `}
                                    so they can sign up with this exact email and automatically claim your team&apos;s matches &amp; ranking points.
                                </>
                            )}
                        </p>

                        {inviteUrl && (
                            <div className="flex flex-col sm:flex-row gap-2 pt-1">
                                <input
                                    type="text"
                                    readOnly
                                    value={inviteUrl}
                                    className="flex-1 bg-background border border-white/10 rounded-lg px-3 py-2 text-xs text-text-muted font-mono truncate"
                                />
                                <Button type="button" variant="secondary" onClick={handleCopyInvite} className="shrink-0 justify-center">
                                    {copiedInvite ? <Check className="w-4 h-4 mr-1.5 text-green-400" /> : <Copy className="w-4 h-4 mr-1.5" />}
                                    {copiedInvite ? 'Copied Link' : 'Copy Invite Link'}
                                </Button>
                            </div>
                        )}
                    </div>

                    <div className="flex flex-col sm:flex-row gap-3 pt-1">
                        <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-green-600 hover:bg-green-500 text-white text-sm font-semibold transition-colors"
                        >
                            <MessageCircle className="w-4 h-4" />
                            Notify Partner on WhatsApp
                            <ExternalLink className="w-3.5 h-3.5 opacity-80" />
                        </a>
                        <Button
                            type="button"
                            onClick={() => router.push(user?.role === 'player' ? '/dashboard/player' : `/dashboard/tournaments/${params.id}`)}
                            className="flex-1 justify-center"
                        >
                            Go to Dashboard
                        </Button>
                    </div>
                </Card>
            </div>
        );
    }

    if (loadingTournament) {
        return <Loader text="Loading Tournament Registration..." />;
    }

    if (loadError || !tournament) {
        return (
            <div className="max-w-xl mx-auto py-10">
                <Card className="p-8 text-center space-y-4">
                    <h2 className="text-xl font-bold text-white">Tournament Unavailable</h2>
                    <p className="text-sm text-text-muted">{loadError || 'Tournament not found.'}</p>
                    <Button
                        variant="secondary"
                        onClick={() => router.push(user?.role === 'player' ? '/dashboard/player/tournaments' : '/dashboard/tournaments')}
                    >
                        Go Back
                    </Button>
                </Card>
            </div>
        );
    }

    const isTournamentClosed = tournament.status !== 'Draft';
    const isFull = Boolean(
        tournament.maxParticipants && (tournament.registeredCount || 0) >= tournament.maxParticipants
    );

    if (isTournamentClosed || isFull) {
        return (
            <div className="max-w-xl mx-auto py-10">
                <Card className="p-8 text-center space-y-4">
                    <h2 className="text-2xl font-bold text-white">
                        {isFull && !isTournamentClosed ? 'Tournament Full' : 'Registration Closed'}
                    </h2>
                    <p className="text-sm text-text-muted leading-relaxed">
                        {isFull && !isTournamentClosed
                            ? `All ${tournament.maxParticipants} slots for ${tournament.title} are filled.`
                            : tournament.status === 'Active'
                            ? `${tournament.title} is already Active. Players cannot self-register — only the hosting academy admin can add teams now.`
                            : `${tournament.title} has already ended.`}
                    </p>
                    <div className="pt-2 flex justify-center gap-3">
                        <Button
                            variant="secondary"
                            onClick={() => router.push(user?.role === 'player' ? '/dashboard/player/tournaments' : `/dashboard/tournaments/${params.id}`)}
                        >
                            Go Back
                        </Button>
                        <Button onClick={() => router.push(`/dashboard/player/${params.id}`)}>
                            View Live Matches &amp; Brackets
                        </Button>
                    </div>
                </Card>
            </div>
        );
    }

    return (
        <div className="max-w-3xl mx-auto space-y-6">
            {/* Tournament Header */}
            <Card className="p-5 sm:p-6 border-white/10">
                <div className="flex flex-wrap items-center gap-2 mb-2">
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-primary/15 text-primary border border-primary/25">
                        {tournament.game}{tournament.event ? ` • ${tournament.event}` : ''}
                    </span>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-green-500/15 text-green-400 border border-green-500/25">
                        {isPartnerEvent ? 'Partner Event (2 Players)' : 'Singles Event'}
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
                <h2 className="text-2xl font-bold text-white">{tournament.title}</h2>
                <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm text-text-muted mt-3">
                    {tournament.academy?.name && (
                        <span className="inline-flex items-center gap-1.5">
                            <Building2 size={14} className="text-primary" />
                            {tournament.academy.name}
                        </span>
                    )}
                    <span className="inline-flex items-center gap-1.5">
                        <Calendar size={14} className="text-primary" />
                        {tournament.startDate ? new Date(tournament.startDate).toLocaleDateString() : 'Date TBA'}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                        <Users size={14} className="text-primary" />
                        {tournament.registeredCount || 0} / {tournament.maxParticipants || 16} Registered
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-primary font-semibold">
                        <Award size={14} />
                        {tournament.entryFee > 0 ? `₹${tournament.entryFee} Entry Fee` : 'Free Entry'}
                    </span>
                </div>
            </Card>

            {isError && (
                <Card className="p-4 bg-red-500/10 border-red-500/20">
                    <p className="text-red-400 text-sm">{message}</p>
                </Card>
            )}

            <form onSubmit={handleSubmit} className="space-y-6" noValidate>
                {/* Player 1 (Logged-in Player) */}
                <Card className="p-6 space-y-4">
                    <div className="flex items-center gap-2">
                        <UserCheck size={18} className="text-primary" />
                        <h3 className="text-lg font-semibold text-white">
                            {isPartnerEvent ? 'Player 1 (You)' : 'Player Details (You)'}
                        </h3>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">Full Name *</label>
                            <input
                                type="text"
                                value={formData.player1Name}
                                onChange={(e) => handleChange('player1Name', e.target.value)}
                                className={`w-full bg-surface-highlight border rounded-lg px-4 py-2.5 text-white focus:outline-none ${
                                    fieldErrors.player1Name ? 'border-red-500' : 'border-white/10 focus:border-primary'
                                }`}
                                placeholder="Your full name"
                            />
                            {fieldErrors.player1Name && (
                                <p className="mt-1 text-xs text-red-400">{fieldErrors.player1Name}</p>
                            )}
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">Email</label>
                            <input
                                type="email"
                                value={formData.player1Email}
                                disabled
                                className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2.5 text-text-muted opacity-75 cursor-not-allowed"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">Phone</label>
                            <input
                                type="tel"
                                value={formData.player1Phone}
                                onChange={(e) => handleChange('player1Phone', e.target.value)}
                                className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2.5 text-white focus:outline-none focus:border-primary"
                                placeholder="+91 9876543210"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">
                                City{tournament.registrationScope === 'city' ? ' *' : ''}
                            </label>
                            <input
                                type="text"
                                value={formData.city}
                                onChange={(e) => handleChange('city', e.target.value)}
                                className={`w-full bg-surface-highlight border rounded-lg px-4 py-2.5 text-white focus:outline-none ${
                                    fieldErrors.city ? 'border-red-500' : 'border-white/10 focus:border-primary'
                                }`}
                                placeholder={
                                    tournament.registrationScope === 'city' && tournament.allowedCity
                                        ? `Must be ${tournament.allowedCity}`
                                        : 'Your city'
                                }
                            />
                            {fieldErrors.city && (
                                <p className="mt-1 text-xs text-red-400">{fieldErrors.city}</p>
                            )}
                        </div>
                    </div>

                    {requiresAgeCheck && (
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">
                                Date of Birth * <span className="text-xs text-purple-300">(Required for {tournament.ageCategory})</span>
                            </label>
                            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                                <DatePicker
                                    value={formData.player1Dob}
                                    onChange={(e) => handleChange('player1Dob', e.target.value)}
                                    max={new Date().toISOString().split('T')[0]}
                                    placeholder="Select date of birth"
                                    error={fieldErrors.player1Dob ? ' ' : ''}
                                    className="sm:max-w-xs"
                                />
                                {formData.player1Dob && (
                                    <span className="text-xs text-text-muted">
                                        Calculated Age: <strong className="text-white">{calculateAgeOnDate(formData.player1Dob, ageReferenceDate)} yrs</strong>
                                    </span>
                                )}
                            </div>
                            {fieldErrors.player1Dob && (
                                <p className="mt-1 text-xs text-red-400">{fieldErrors.player1Dob}</p>
                            )}
                        </div>
                    )}
                </Card>

                {/* Partner & Team Details (Doubles / Mixed Doubles / Jumbled) */}
                {isPartnerEvent && (
                    <Card className="p-6 space-y-4">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                            <div className="flex items-center gap-2">
                                <Users size={18} className="text-primary" />
                                <h3 className="text-lg font-semibold text-white">Team &amp; Partner Details</h3>
                            </div>
                            <span className="text-xs text-text-muted">
                                Both players receive match wins &amp; partner history
                            </span>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">Team Name *</label>
                            <input
                                type="text"
                                value={formData.teamName}
                                onChange={(e) => handleChange('teamName', e.target.value)}
                                className={`w-full bg-surface-highlight border rounded-lg px-4 py-2.5 text-white focus:outline-none ${
                                    fieldErrors.teamName ? 'border-red-500' : 'border-white/10 focus:border-primary'
                                }`}
                                placeholder="e.g. Smash Duo or Player 1 & Partner"
                            />
                            {fieldErrors.teamName && (
                                <p className="mt-1 text-xs text-red-400">{fieldErrors.teamName}</p>
                            )}
                        </div>

                        {selectablePartners.length > 0 && (
                            <div>
                                <label className="block text-sm font-medium text-text-muted mb-1">
                                    Select Registered Partner (Optional quick-fill)
                                </label>
                                <select
                                    defaultValue=""
                                    onChange={(e) => handleSelectRegisteredPartner(e.target.value)}
                                    className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2.5 text-white focus:outline-none focus:border-primary"
                                >
                                    <option value="">-- Choose a registered player or type below --</option>
                                    {selectablePartners.map((p) => {
                                        const unavailable = Boolean(p.scheduleConflict);
                                        const statusTag = p.scheduleConflict
                                            ? ` — Playing another tournament (${p.scheduleConflict.tournamentTitle})`
                                            : '';
                                        return (
                                            <option key={p._id} value={p._id} disabled={unavailable}>
                                                {p.name}{p.email ? ` (${p.email})` : ''} — {p.rank ? `#${p.rank} · ` : ''}{(p.rankingPoints || 0).toLocaleString()} pts{statusTag}
                                            </option>
                                        );
                                    })}
                                </select>
                            </div>
                        )}

                        <div className="p-3 rounded-lg bg-primary/10 border border-primary/25 text-xs flex flex-wrap items-center justify-between gap-2">
                            <span className="text-text-muted">
                                Event Seeding Points: <strong className="text-white">{myRankingPoints.toLocaleString()}</strong> (You) +{' '}
                                <strong className="text-white">{matchedPartnerPoints.toLocaleString()}</strong> (Partner)
                            </span>
                            <span className="font-mono font-extrabold text-primary">
                                Combined Pair Total: {(myRankingPoints + matchedPartnerPoints).toLocaleString()} pts
                            </span>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-text-muted mb-1">Partner Name *</label>
                                <input
                                    type="text"
                                    value={formData.partnerName}
                                    onChange={(e) => handleChange('partnerName', e.target.value)}
                                    placeholder="Partner full name"
                                    className={`w-full bg-surface-highlight border rounded-lg px-3.5 py-2.5 text-white text-sm focus:outline-none ${
                                        fieldErrors.partnerName ? 'border-red-500' : 'border-white/10 focus:border-primary'
                                    }`}
                                />
                                {fieldErrors.partnerName && (
                                    <p className="mt-1 text-xs text-red-400">{fieldErrors.partnerName}</p>
                                )}
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-text-muted mb-1">Partner Email (Login Email) *</label>
                                <input
                                    type="email"
                                    value={formData.partnerEmail}
                                    onChange={(e) => handleChange('partnerEmail', e.target.value)}
                                    placeholder="partner@email.com"
                                    className={`w-full bg-surface-highlight border rounded-lg px-3.5 py-2.5 text-white text-sm focus:outline-none ${
                                        fieldErrors.partnerEmail ? 'border-red-500' : 'border-white/10 focus:border-primary'
                                    }`}
                                />
                                {fieldErrors.partnerEmail && (
                                    <p className="mt-1 text-xs text-red-400">{fieldErrors.partnerEmail}</p>
                                )}
                                {!fieldErrors.partnerEmail && partnerLookup?.email === formData.partnerEmail.trim().toLowerCase() && (
                                    <p className={`mt-1 text-[11px] font-medium ${
                                        partnerLookup.alreadyRegistered || partnerLookup.isSelf || partnerLookup.scheduleConflict
                                            ? 'text-red-400'
                                            : partnerLookup.hasAccount
                                            ? 'text-green-400'
                                            : 'text-amber-300'
                                    }`}>
                                        {partnerLookup.isSelf
                                            ? 'You cannot enter your own email as your partner.'
                                            : partnerLookup.alreadyRegistered
                                            ? 'This player is already registered in this tournament.'
                                            : partnerLookup.scheduleConflict
                                            ? `Playing another tournament ("${partnerLookup.scheduleConflict.tournamentTitle}" on ${partnerLookup.scheduleConflict.dateLabel}).`
                                            : partnerLookup.hasAccount
                                            ? 'Account found — we will notify them by email & in-app notification.'
                                            : 'No account yet — we will email them a signup invite using this address.'}
                                    </p>
                                )}
                                <p className="mt-1 text-[11px] text-text-muted">
                                    Required for partner events — we notify your partner at this email so they can log in or sign up and access all matches &amp; scores.
                                </p>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-text-muted mb-1">Partner Phone</label>
                                <input
                                    type="tel"
                                    value={formData.partnerPhone}
                                    onChange={(e) => handleChange('partnerPhone', e.target.value)}
                                    placeholder="Optional"
                                    className="w-full bg-surface-highlight border border-white/10 rounded-lg px-3.5 py-2.5 text-white text-sm focus:outline-none focus:border-primary"
                                />
                            </div>
                        </div>

                        {requiresAgeCheck && (
                            <div>
                                <label className="block text-sm font-medium text-text-muted mb-1">
                                    Partner Date of Birth * <span className="text-xs text-purple-300">(Required for {tournament.ageCategory})</span>
                                </label>
                                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                                    <DatePicker
                                        value={formData.partnerDob}
                                        onChange={(e) => handleChange('partnerDob', e.target.value)}
                                        max={new Date().toISOString().split('T')[0]}
                                        placeholder="Select partner DOB"
                                        error={fieldErrors.partnerDob ? ' ' : ''}
                                        className="sm:max-w-xs"
                                    />
                                    {formData.partnerDob && (
                                        <span className="text-xs text-text-muted">
                                            Calculated Age: <strong className="text-white">{calculateAgeOnDate(formData.partnerDob, ageReferenceDate)} yrs</strong>
                                        </span>
                                    )}
                                </div>
                                {fieldErrors.partnerDob && (
                                    <p className="mt-1 text-xs text-red-400">{fieldErrors.partnerDob}</p>
                                )}
                            </div>
                        )}
                    </Card>
                )}

                {tournament.termsAndConditions?.trim() && (
                    <Card className="p-5 sm:p-6 space-y-4 border-white/10">
                        <h3 className="text-base font-semibold text-white">Terms &amp; Conditions</h3>
                        <div className="max-h-52 overflow-y-auto rounded-lg bg-surface-highlight/60 border border-white/10 p-4 text-xs sm:text-sm text-text-muted whitespace-pre-line leading-relaxed">
                            {tournament.termsAndConditions}
                        </div>
                        <label className="flex items-start gap-3 cursor-pointer select-none">
                            <input
                                type="checkbox"
                                checked={acceptedTerms}
                                onChange={(e) => {
                                    setAcceptedTerms(e.target.checked);
                                    if (fieldErrors.acceptedTerms) {
                                        setFieldErrors((prev) => ({ ...prev, acceptedTerms: '' }));
                                    }
                                }}
                                className="mt-1 h-4 w-4 rounded border-white/20 bg-surface-highlight text-primary focus:ring-primary cursor-pointer"
                            />
                            <span className="text-xs sm:text-sm text-white">
                                I have read and agree to the Tournament Terms &amp; Conditions.
                            </span>
                        </label>
                        {fieldErrors.acceptedTerms && (
                            <p className="text-xs text-red-400">{fieldErrors.acceptedTerms}</p>
                        )}
                    </Card>
                )}

                <Card className="p-5 bg-primary/5 border-primary/20">
                    <h3 className="text-sm font-semibold text-white mb-2">Next Steps</h3>
                    <ul className="text-text-muted text-xs sm:text-sm space-y-1">
                        <li>1. Submit your registration from your dashboard</li>
                        <li>2. Wait for academy admin approval</li>
                        <li>3. Track your live matches, brackets, and win history automatically in your Player Profile</li>
                    </ul>
                </Card>

                <div className="flex gap-3">
                    <Button
                        type="button"
                        variant="secondary"
                        onClick={() => router.push(user?.role === 'player' ? '/dashboard/player/tournaments' : `/dashboard/tournaments/${params.id}`)}
                    >
                        Cancel
                    </Button>
                    <Button type="submit" disabled={isLoading} className="flex-1 justify-center">
                        {isLoading
                            ? 'Submitting...'
                            : `Submit Registration ${tournament.entryFee > 0 ? `(₹${tournament.entryFee})` : '(Free)'}`}
                    </Button>
                </div>
            </form>
        </div>
    );
}
