"use client";

import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import {
    Search,
    ChevronDown,
    X,
    UserPlus,
    Mail,
    Check,
    Copy,
    RefreshCw,
    Users,
    Building2,
    MessageCircle,
    ShieldCheck
} from 'lucide-react';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import api from '@/lib/axios';
import { popup } from '@/store/usePopupStore';
import { normalizeWhatsAppNumber } from '@/lib/whatsapp';

function formatBatch(batch) {
    if (!batch) return '';
    return String(batch)
        .replace(/_/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());
}

function SearchablePlayerSelect({
    label,
    required = false,
    players = [],
    selectedPlayer,
    onSelect,
    excludedIds = [],
    poolType = 'directory',
    placeholder = 'Search by name, email, or phone...'
}) {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const containerRef = useRef(null);
    const inputRef = useRef(null);

    useEffect(() => {
        if (!open) return;
        const onDocClick = (e) => {
            if (containerRef.current && !containerRef.current.contains(e.target)) {
                setOpen(false);
            }
        };
        const onKey = (e) => {
            if (e.key === 'Escape') setOpen(false);
        };
        document.addEventListener('mousedown', onDocClick);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onDocClick);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    useEffect(() => {
        if (open && inputRef.current) {
            inputRef.current.focus();
        }
    }, [open]);

    const excludedSet = useMemo(() => new Set(excludedIds.filter(Boolean)), [excludedIds]);

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        return players.filter((p) => {
            if (excludedSet.has(p._id)) return false;
            if (!q) return true;
            return (
                (p.name || '').toLowerCase().includes(q) ||
                (p.email || '').toLowerCase().includes(q) ||
                (p.phone || '').toLowerCase().includes(q) ||
                (p.city || '').toLowerCase().includes(q) ||
                (p.academyName || '').toLowerCase().includes(q) ||
                (p.batch || '').toLowerCase().includes(q)
            );
        });
    }, [players, query, excludedSet]);

    return (
        <div ref={containerRef} className="relative">
            <label className="block text-sm font-medium text-text-muted mb-1.5">
                {label} {required && <span className="text-red-400">*</span>}
            </label>

            <button
                type="button"
                onClick={() => setOpen((o) => !o)}
                className={`w-full flex items-center justify-between gap-2 bg-surface-highlight border rounded-lg px-3.5 py-2.5 text-left text-sm transition-colors cursor-pointer ${
                    open ? 'border-primary ring-2 ring-primary/25' : 'border-white/10 hover:border-white/25'
                }`}
            >
                {selectedPlayer ? (
                    <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                            <span className="font-semibold text-white truncate">{selectedPlayer.name}</span>
                            {poolType === 'internal' && selectedPlayer.memberType && (
                                <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                        selectedPlayer.memberType === 'training'
                                            ? 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                                            : 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                                    }`}
                                >
                                    {selectedPlayer.memberType === 'training' ? 'Training' : 'Membership'}
                                </span>
                            )}
                        </div>
                        <div className="text-xs text-text-muted truncate">
                            {selectedPlayer.email || selectedPlayer.phone || formatBatch(selectedPlayer.batch) || 'Selected'}
                        </div>
                    </div>
                ) : (
                    <span className="text-text-muted/60 truncate">{placeholder}</span>
                )}

                <div className="flex items-center gap-1 shrink-0">
                    {selectedPlayer && (
                        <span
                            role="button"
                            tabIndex={-1}
                            onClick={(e) => {
                                e.stopPropagation();
                                onSelect(null);
                            }}
                            className="p-1 rounded hover:bg-white/10 text-text-muted hover:text-white"
                            title="Clear selection"
                        >
                            <X className="w-3.5 h-3.5" />
                        </span>
                    )}
                    <ChevronDown className={`w-4 h-4 text-text-muted transition-transform ${open ? 'rotate-180' : ''}`} />
                </div>
            </button>

            {open && (
                <div className="absolute left-0 right-0 top-full mt-1.5 z-50 rounded-xl bg-[#1b1b1f] border border-white/15 shadow-2xl shadow-black/70 overflow-hidden">
                    <div className="p-2 border-b border-white/10">
                        <div className="relative">
                            <Search className="w-4 h-4 text-text-muted absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                                ref={inputRef}
                                type="text"
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder={placeholder}
                                className="w-full bg-background border border-white/10 rounded-lg pl-9 pr-3 py-2 text-xs sm:text-sm text-white placeholder-text-muted/50 focus:outline-none focus:border-primary"
                            />
                        </div>
                    </div>

                    <div className="max-h-56 overflow-y-auto divide-y divide-white/5">
                        {filtered.length === 0 ? (
                            <div className="p-4 text-center text-xs text-text-muted">
                                {poolType === 'internal'
                                    ? 'No matching academy members found.'
                                    : 'No matching registered player found. Use "Invite New Player" below to send a signup link.'}
                            </div>
                        ) : (
                            filtered.map((p) => {
                                const isPicked = selectedPlayer?._id === p._id;
                                const hasConflict = Boolean(p.scheduleConflict);
                                const isDisabled = Boolean(p.alreadyRegistered) || hasConflict;
                                return (
                                    <button
                                        key={p._id}
                                        type="button"
                                        disabled={isDisabled}
                                        onClick={() => {
                                            onSelect(p);
                                            setOpen(false);
                                            setQuery('');
                                        }}
                                        className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2 transition-colors ${
                                            isDisabled
                                                ? 'opacity-50 cursor-not-allowed bg-white/[0.01]'
                                                : isPicked
                                                ? 'bg-primary/15 cursor-pointer'
                                                : 'hover:bg-white/5 cursor-pointer'
                                        }`}
                                    >
                                        <div className="min-w-0 flex-1">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <span className="text-sm font-semibold text-white truncate">{p.name}</span>
                                                {poolType === 'internal' && (
                                                    <span
                                                        className={`px-1.5 py-0.5 rounded text-[10px] font-bold uppercase ${
                                                            p.memberType === 'training'
                                                                ? 'bg-blue-500/20 text-blue-300'
                                                                : 'bg-purple-500/20 text-purple-300'
                                                        }`}
                                                    >
                                                        {p.memberType === 'training' ? 'Training' : 'Membership'}
                                                    </span>
                                                )}
                                                {p.alreadyRegistered && (
                                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-amber-500/20 text-amber-300">
                                                        Already Added
                                                    </span>
                                                )}
                                                {hasConflict && (
                                                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold uppercase bg-red-500/20 text-red-300">
                                                        Playing Another Tournament
                                                    </span>
                                                )}
                                            </div>
                                            <div className="text-xs text-text-muted truncate mt-0.5">
                                                {hasConflict ? (
                                                    <span className="text-red-300/90">
                                                        Playing in {p.scheduleConflict.tournamentTitle} ({p.scheduleConflict.dateLabel})
                                                    </span>
                                                ) : poolType === 'internal' ? (
                                                    <>
                                                        {p.phone || p.email || 'Member'}
                                                        {p.batch ? ` • ${formatBatch(p.batch)}` : ''}
                                                    </>
                                                ) : (
                                                    <>
                                                        {p.email}
                                                        {p.city ? ` • ${p.city}` : ''}
                                                        {p.academyName ? ` • ${p.academyName}` : ''}
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                        {isPicked && <Check className="w-4 h-4 text-primary shrink-0" />}
                                    </button>
                                );
                            })
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

export default function AddTeamModal({ isOpen, onClose, tournamentId, tournament, onTeamAdded }) {
    const [poolType, setPoolType] = useState(
        tournament?.registrationScope === 'internal' ? 'internal' : 'directory'
    );
    const [players, setPlayers] = useState([]);
    const [loadingPlayers, setLoadingPlayers] = useState(false);

    // Internal tournament sub-filter: all | membership | training
    const [memberFilter, setMemberFilter] = useState('all');

    // Selected players + team fields
    const [player1, setPlayer1] = useState(null);
    const [player2, setPlayer2] = useState(null);
    const [teamName, setTeamName] = useState('');
    const [city, setCity] = useState('');
    const [submitting, setSubmitting] = useState(false);

    // Invite new player (Common tournament only)
    const [showInvitePanel, setShowInvitePanel] = useState(false);
    const [inviteEmail, setInviteEmail] = useState('');
    const [inviteName, setInviteName] = useState('');
    const [invitePhone, setInvitePhone] = useState('');
    const [inviting, setInviting] = useState(false);
    const [inviteResult, setInviteResult] = useState(null);
    const [copiedLink, setCopiedLink] = useState(false);

    const isPartnerEvent = useMemo(() => {
        const label = `${tournament?.event || ''} ${tournament?.format || ''}`.toLowerCase();
        return label.includes('double') || label.includes('mixed') || label.includes('jumbled');
    }, [tournament?.event, tournament?.format]);

    const fetchEligiblePlayers = useCallback(async () => {
        if (!tournamentId) return;
        setLoadingPlayers(true);
        try {
            const res = await api.get(`/tournaments/${tournamentId}/eligible-players`);
            setPoolType(res.data?.poolType || (tournament?.registrationScope === 'internal' ? 'internal' : 'directory'));
            setPlayers(Array.isArray(res.data?.data) ? res.data.data : []);
        } catch (err) {
            console.error('Failed to load eligible players:', err);
            popup.error(err.response?.data?.message || 'Failed to load players list');
        } finally {
            setLoadingPlayers(false);
        }
    }, [tournamentId, tournament?.registrationScope]);

    useEffect(() => {
        if (isOpen) {
            fetchEligiblePlayers();
            setPlayer1(null);
            setPlayer2(null);
            setTeamName('');
            setCity(tournament?.academy?.location?.city || '');
            setMemberFilter('all');
            setShowInvitePanel(false);
            setInviteEmail('');
            setInviteName('');
            setInvitePhone('');
            setInviteResult(null);
        }
    }, [isOpen, fetchEligiblePlayers, tournament?.academy?.location?.city]);

    // Auto-suggest Team Name & City when players are selected
    const handleSelectPlayer1 = (picked) => {
        setPlayer1(picked);
        if (picked) {
            if (!city && picked.city) setCity(picked.city);
            setTeamName((prev) => {
                if (prev.trim()) return prev;
                if (player2?.name) return `${picked.name} & ${player2.name}`;
                return picked.name;
            });
        }
    };

    const handleSelectPlayer2 = (picked) => {
        setPlayer2(picked);
        if (picked && player1?.name) {
            setTeamName(`${player1.name} & ${picked.name}`);
        }
    };

    const visiblePlayers = useMemo(() => {
        if (poolType !== 'internal' || memberFilter === 'all') return players;
        return players.filter((p) => p.memberType === memberFilter);
    }, [players, poolType, memberFilter]);

    const membershipCount = useMemo(
        () => players.filter((p) => p.memberType === 'membership').length,
        [players]
    );
    const trainingCount = useMemo(
        () => players.filter((p) => p.memberType === 'training').length,
        [players]
    );

    const canSubmit =
        Boolean(teamName.trim()) &&
        Boolean(player1) &&
        (!isPartnerEvent || Boolean(player2)) &&
        !submitting;

    const handleAddTeam = async (e) => {
        e.preventDefault();
        if (!canSubmit) return;

        setSubmitting(true);
        try {
            const members = [
                poolType === 'internal'
                    ? { memberId: player1.memberId || player1._id, name: player1.name, email: player1.email, phone: player1.phone }
                    : { playerProfileId: player1.playerProfileId, userId: player1.userId, name: player1.name, email: player1.email, phone: player1.phone }
            ];

            if (player2) {
                members.push(
                    poolType === 'internal'
                        ? { memberId: player2.memberId || player2._id, name: player2.name, email: player2.email, phone: player2.phone }
                        : { playerProfileId: player2.playerProfileId, userId: player2.userId, name: player2.name, email: player2.email, phone: player2.phone }
                );
            }

            await api.post(`/tournaments/${tournamentId}/manual-register`, {
                teamName: teamName.trim(),
                teamMembers: members,
                city: city.trim()
            });

            popup.success('Team added to tournament successfully!', 'Team Added');
            if (typeof onTeamAdded === 'function') onTeamAdded();
            onClose();
        } catch (err) {
            popup.error(err.response?.data?.message || 'Failed to add team');
        } finally {
            setSubmitting(false);
        }
    };

    const handleSendInvite = async (e) => {
        e.preventDefault();
        const cleanEmail = inviteEmail.trim().toLowerCase();
        if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
            popup.error('Please enter a valid email address.');
            return;
        }
        setInviting(true);
        setInviteResult(null);
        try {
            const res = await api.post(`/tournaments/${tournamentId}/invite-player`, {
                email: cleanEmail,
                name: inviteName.trim()
            });
            setInviteResult(res.data);
            if (res.data?.alreadyHasAccount) {
                popup.info(res.data.message, 'Account Found');
                await fetchEligiblePlayers();
            } else {
                popup.success(res.data?.message || 'Invite link sent!', 'Invite Sent');
            }
        } catch (err) {
            popup.error(err.response?.data?.message || 'Failed to send invite');
        } finally {
            setInviting(false);
        }
    };

    const handleCopyInviteLink = async () => {
        if (!inviteResult?.inviteUrl) return;
        try {
            await navigator.clipboard.writeText(inviteResult.inviteUrl);
            setCopiedLink(true);
            setTimeout(() => setCopiedLink(false), 2000);
        } catch {
            // Ignore clipboard errors
        }
    };

    if (!isOpen) return null;

    const isInternal = poolType === 'internal';

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-3 sm:p-4">
            <Card className="w-full max-w-xl max-h-[92vh] overflow-y-auto p-5 sm:p-6 relative border-white/15">
                <button
                    type="button"
                    onClick={onClose}
                    className="absolute top-4 right-4 p-1.5 rounded-lg text-text-muted hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                    aria-label="Close modal"
                >
                    <X className="w-4 h-4" />
                </button>

                {/* Header */}
                <div className="mb-5 pr-8">
                    <div className="flex flex-wrap items-center gap-2 mb-1.5">
                        <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase border ${
                                isInternal
                                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                    : 'bg-primary/15 text-primary border-primary/30'
                            }`}
                        >
                            {isInternal ? <Building2 className="w-3 h-3" /> : <Users className="w-3 h-3" />}
                            {isInternal ? 'Membership Tournament • Academy Members Only' : 'Common Tournament • Player Directory'}
                        </span>
                    </div>
                    <h3 className="text-lg sm:text-xl font-bold text-white">Add Team to Tournament</h3>
                    <p className="text-xs text-text-muted mt-1">
                        {isInternal
                            ? 'Select active Membership Players or Training Students from your academy.'
                            : 'Select registered players from the Player Directory, or invite a new player by email first.'}
                    </p>
                </div>

                {/* Mode Toolbar: Refresh + Internal Member Filter OR Common Invite Toggle */}
                <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-3 border-b border-white/10">
                    {isInternal ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                            {[
                                { id: 'all', label: `All (${players.length})` },
                                { id: 'membership', label: `Membership (${membershipCount})` },
                                { id: 'training', label: `Training (${trainingCount})` }
                            ].map((tab) => (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setMemberFilter(tab.id)}
                                    className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                                        memberFilter === tab.id
                                            ? 'bg-primary text-[#171717] border-primary'
                                            : 'bg-white/5 text-text-muted border-white/10 hover:text-white'
                                    }`}
                                >
                                    {tab.label}
                                </button>
                            ))}
                        </div>
                    ) : (
                        <button
                            type="button"
                            onClick={() => setShowInvitePanel((v) => !v)}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                                showInvitePanel
                                    ? 'bg-primary/20 text-primary border-primary/40'
                                    : 'bg-white/5 text-white border-white/15 hover:border-primary/40'
                            }`}
                        >
                            <UserPlus className="w-3.5 h-3.5" />
                            {showInvitePanel ? 'Hide Invite Form' : 'New Player? Invite by Email'}
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={fetchEligiblePlayers}
                        disabled={loadingPlayers}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white/5 hover:bg-white/10 text-text-muted hover:text-white border border-white/10 transition-colors cursor-pointer"
                    >
                        <RefreshCw className={`w-3.5 h-3.5 ${loadingPlayers ? 'animate-spin' : ''}`} />
                        Refresh List
                    </button>
                </div>

                {/* Invite New Player Panel (Common tournaments only) */}
                {!isInternal && showInvitePanel && (
                    <form
                        onSubmit={handleSendInvite}
                        className="mb-5 p-4 rounded-xl bg-primary/5 border border-primary/25 space-y-3"
                    >
                        <div className="flex items-start gap-2">
                            <Mail className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                            <div>
                                <h4 className="text-sm font-bold text-white">Invite New Player to Create Account</h4>
                                <p className="text-xs text-text-muted mt-0.5">
                                    We&apos;ll email them a signup link. Once they create their Play Nexa account, click <strong>Refresh List</strong> to select and add them to a team.
                                </p>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                                <label className="block text-xs font-medium text-text-muted mb-1">
                                    Player Email <span className="text-red-400">*</span>
                                </label>
                                <input
                                    type="email"
                                    required
                                    value={inviteEmail}
                                    onChange={(e) => setInviteEmail(e.target.value)}
                                    placeholder="player@example.com"
                                    className="w-full bg-surface-highlight border border-white/10 rounded-lg px-3 py-2 text-xs sm:text-sm text-white focus:outline-none focus:border-primary"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-medium text-text-muted mb-1">
                                    Player Name (Optional)
                                </label>
                                <input
                                    type="text"
                                    value={inviteName}
                                    onChange={(e) => setInviteName(e.target.value)}
                                    placeholder="e.g. Rahul Sharma"
                                    className="w-full bg-surface-highlight border border-white/10 rounded-lg px-3 py-2 text-xs sm:text-sm text-white focus:outline-none focus:border-primary"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-medium text-text-muted mb-1">
                                    WhatsApp / Phone
                                </label>
                                <input
                                    type="tel"
                                    value={invitePhone}
                                    onChange={(e) => setInvitePhone(e.target.value)}
                                    placeholder="e.g. 9876543210"
                                    className="w-full bg-surface-highlight border border-white/10 rounded-lg px-3 py-2 text-xs sm:text-sm text-white focus:outline-none focus:border-primary"
                                />
                            </div>
                        </div>

                        <div className="flex justify-end">
                            <Button type="submit" size="sm" disabled={inviting || !inviteEmail.trim()}>
                                <Mail className="w-3.5 h-3.5 mr-1.5" />
                                {inviting ? 'Sending Invite...' : 'Send Invite Link'}
                            </Button>
                        </div>

                        {inviteResult && (
                            <div className="p-3 rounded-lg bg-surface border border-white/10 space-y-2 text-xs">
                                <p className="text-emerald-300 font-medium flex items-center gap-1.5">
                                    <ShieldCheck className="w-4 h-4 shrink-0" />
                                    {inviteResult.message}
                                </p>
                                {inviteResult.inviteUrl && (
                                    <div className="flex flex-wrap items-center gap-2 pt-1">
                                        <button
                                            type="button"
                                            onClick={handleCopyInviteLink}
                                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white border border-white/10 font-medium cursor-pointer"
                                        >
                                            {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                                            {copiedLink ? 'Copied!' : 'Copy Signup Link'}
                                        </button>
                                        <a
                                            href={`https://wa.me/${normalizeWhatsAppNumber(invitePhone, '91') || ''}?text=${encodeURIComponent(
                                                `Hi${inviteName ? ` ${inviteName}` : ''}, please create your Play Nexa player account here so we can add you to ${tournament?.title || 'the tournament'}: ${inviteResult.inviteUrl}`
                                            )}`}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 font-medium"
                                        >
                                            <MessageCircle className="w-3.5 h-3.5" />
                                            {normalizeWhatsAppNumber(invitePhone, '91') ? 'Send on WhatsApp' : 'Share on WhatsApp'}
                                        </a>
                                    </div>
                                )}
                            </div>
                        )}
                    </form>
                )}

                {/* Add Team Form */}
                <form onSubmit={handleAddTeam} className="space-y-4">
                    <SearchablePlayerSelect
                        label={isPartnerEvent ? 'Player 1' : 'Select Player'}
                        required
                        players={visiblePlayers}
                        selectedPlayer={player1}
                        onSelect={handleSelectPlayer1}
                        excludedIds={player2 ? [player2._id] : []}
                        poolType={poolType}
                        placeholder={
                            loadingPlayers
                                ? 'Loading players...'
                                : isInternal
                                ? 'Search academy members by name, phone, or batch...'
                                : 'Search Player Directory by name, email, or city...'
                        }
                    />

                    {isPartnerEvent && (
                        <SearchablePlayerSelect
                            label="Player 2 (Partner)"
                            required
                            players={visiblePlayers}
                            selectedPlayer={player2}
                            onSelect={handleSelectPlayer2}
                            excludedIds={player1 ? [player1._id] : []}
                            poolType={poolType}
                            placeholder={
                                loadingPlayers
                                    ? 'Loading players...'
                                    : isInternal
                                    ? 'Search partner from academy members...'
                                    : 'Search partner from Player Directory...'
                            }
                        />
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1.5">
                                Team Name <span className="text-red-400">*</span>
                            </label>
                            <input
                                type="text"
                                value={teamName}
                                onChange={(e) => setTeamName(e.target.value)}
                                className="w-full bg-surface-highlight border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-primary"
                                required
                                placeholder="Auto-filled from selected player(s)"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1.5">
                                City (Optional)
                            </label>
                            <input
                                type="text"
                                value={city}
                                onChange={(e) => setCity(e.target.value)}
                                className="w-full bg-surface-highlight border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-primary"
                                placeholder="e.g. Chennai"
                            />
                        </div>
                    </div>

                    <div className="flex justify-end gap-3 pt-4 border-t border-white/10">
                        <Button type="button" variant="secondary" onClick={onClose}>
                            Cancel
                        </Button>
                        <Button type="submit" disabled={!canSubmit}>
                            {submitting ? 'Adding Team...' : 'Add Team'}
                        </Button>
                    </div>
                </form>
            </Card>
        </div>
    );
}
