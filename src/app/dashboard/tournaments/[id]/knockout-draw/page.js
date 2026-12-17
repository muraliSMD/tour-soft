"use client";

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
    GitBranch,
    Users,
    UserPlus,
    ArrowLeftRight,
    Lock,
    Unlock,
    CheckCircle2,
    AlertTriangle,
    History,
    Sparkles,
    Trophy,
    RefreshCw
} from 'lucide-react';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Loader from '@/components/ui/Loader';
import api from '@/lib/axios';
import useAuthStore from '@/store/useAuthStore';
import useTournamentStore from '@/store/useTournamentStore';
import { popup } from '@/store/usePopupStore';
import { nextPowerOfTwo } from '@/lib/knockoutDraw';

const CATEGORIES = [
    "Men's Singles",
    "Women's Singles",
    "Men's Doubles",
    "Women's Doubles",
    "Mixed Doubles",
    "Jumbled Doubles"
];

export default function KnockoutDrawManagementPage() {
    const params = useParams();
    const router = useRouter();
    const { user } = useAuthStore();
    const { activeTournament, getTournament } = useTournamentStore();

    const canManage = user?.role === 'owner' || user?.role === 'admin';

    const [tournamentsList, setTournamentsList] = useState([]);
    const [selectedCategory, setSelectedCategory] = useState(activeTournament?.event || "Men's Singles");
    const [registrations, setRegistrations] = useState([]);
    const [selectedIds, setSelectedIds] = useState([]);
    const [draw, setDraw] = useState(null);
    const [nextByeInfo, setNextByeInfo] = useState(null);
    const [hasStartedMatches, setHasStartedMatches] = useState(false);
    const [availableCategories, setAvailableCategories] = useState([]);
    const [loading, setLoading] = useState(true);
    const [working, setWorking] = useState(false);

    // Dynamic BYE late-registration input
    const [quickPlayerName, setQuickPlayerName] = useState('');
    const [quickPlayerError, setQuickPlayerError] = useState('');

    // Manual slot swap & ranking seeding state
    const [seedByPoints, setSeedByPoints] = useState(true);
    const [swapMode, setSwapMode] = useState(false);
    const [firstSwapSlot, setFirstSwapSlot] = useState(null);

    const fetchDrawData = useCallback(async (categoryOverride) => {
        if (!params.id) return;
        const cat = categoryOverride || selectedCategory;
        try {
            const [drawRes, toursRes] = await Promise.all([
                api.get(`/tournaments/${params.id}/knockout-draw?category=${encodeURIComponent(cat)}`),
                api.get('/tournaments').catch(() => ({ data: [] }))
            ]);

            const data = drawRes.data;
            const regs = Array.isArray(data.registrations) ? data.registrations : [];
            setRegistrations(regs);
            setDraw(data.draw || null);
            setNextByeInfo(data.nextByeInfo || null);
            setHasStartedMatches(Boolean(data.hasStartedMatches));
            setAvailableCategories(Array.isArray(data.availableCategories) ? data.availableCategories : []);
            setTournamentsList(Array.isArray(toursRes.data) ? toursRes.data : []);

            // Default selection: all approved registrations (or all non-rejected if none approved yet)
            setSelectedIds((prev) => {
                if (prev.length > 0) return prev;
                const approved = regs.filter((r) => r.status === 'approved').map((r) => r._id);
                return approved.length >= 2 ? approved : regs.map((r) => r._id);
            });
        } catch (err) {
            console.error('Failed to load knockout draw:', err);
            popup.error(err.response?.data?.message || 'Failed to load knockout draw data');
        } finally {
            setLoading(false);
        }
    }, [params.id, selectedCategory]);

    useEffect(() => {
        if (activeTournament?.event) {
            setSelectedCategory(activeTournament.event);
        }
    }, [activeTournament?.event]);

    useEffect(() => {
        fetchDrawData(selectedCategory);
    }, [fetchDrawData, selectedCategory]);

    // Helper that handles 409 requiresAdminApproval prompts automatically
    const callDrawApi = async (payload) => {
        setWorking(true);
        try {
            const res = await api.post(`/tournaments/${params.id}/knockout-draw`, payload);
            setDraw(res.data.draw || null);
            setNextByeInfo(res.data.nextByeInfo || null);
            setHasStartedMatches(Boolean(res.data.hasStartedMatches));
            if (res.data.message) {
                popup.success(res.data.message, 'Knockout Draw Updated');
            }
            if (payload.action === 'publish') {
                await getTournament(params.id, { silent: true });
            }
            return true;
        } catch (err) {
            const status = err.response?.status;
            const data = err.response?.data;

            if (status === 409 && data?.requiresAdminApproval) {
                const confirmed = await popup.confirm({
                    title: 'Admin Approval Required',
                    message: `${data.message}\n\nDo you approve this revision to the published draw?`,
                    confirmText: 'Approve Revision',
                    type: 'warning'
                });
                if (confirmed) {
                    const retryRes = await api.post(`/tournaments/${params.id}/knockout-draw`, {
                        ...payload,
                        adminApproved: true
                    });
                    setDraw(retryRes.data.draw || null);
                    setNextByeInfo(retryRes.data.nextByeInfo || null);
                    setHasStartedMatches(Boolean(retryRes.data.hasStartedMatches));
                    popup.success(retryRes.data.message || 'Revision approved and applied.', 'Revision Approved');
                    return true;
                }
                return false;
            }

            popup.error(data?.message || 'Operation failed');
            return false;
        } finally {
            setWorking(false);
        }
    };

    const togglePlayerSelection = (regId) => {
        setSelectedIds((prev) =>
            prev.includes(regId) ? prev.filter((id) => id !== regId) : [...prev, regId]
        );
    };

    const handleGenerateDraw = async () => {
        const chosen = registrations
            .filter((r) => selectedIds.includes(r._id))
            .map((r) => ({
                participantId: r._id,
                name: r.teamName,
                rankingPoints: r.rankingPoints || 0
            }));

        if (chosen.length < 2) {
            popup.error('Please select at least 2 registered players/teams to generate a knockout draw.');
            return;
        }

        await callDrawApi({
            action: 'generate',
            category: selectedCategory,
            participants: chosen,
            seedByPoints
        });
        setSwapMode(false);
        setFirstSwapSlot(null);
    };

    const handleAddRegisteredPlayerToBye = async (reg) => {
        await callDrawApi({
            action: 'add-player',
            category: selectedCategory,
            participant: { participantId: reg._id, name: reg.teamName }
        });
    };

    const handleQuickAddPlayerToBye = async (e) => {
        e.preventDefault();
        const clean = quickPlayerName.trim();
        if (!clean) {
            setQuickPlayerError('Please enter a player or team name.');
            return;
        }
        setQuickPlayerError('');
        const ok = await callDrawApi({
            action: 'add-player',
            category: selectedCategory,
            participant: { participantId: null, name: clean }
        });
        if (ok) {
            setQuickPlayerName('');
        }
    };

    const handleSlotClick = async (slotNumber) => {
        if (!swapMode || !canManage || working) return;
        if (firstSwapSlot === null) {
            setFirstSwapSlot(slotNumber);
            return;
        }
        if (firstSwapSlot === slotNumber) {
            setFirstSwapSlot(null);
            return;
        }

        const slotA = firstSwapSlot;
        setFirstSwapSlot(null);
        await callDrawApi({
            action: 'swap-slots',
            category: selectedCategory,
            slotNumberA: slotA,
            slotNumberB: slotNumber
        });
    };

    const handlePublishDraw = async () => {
        const confirmed = await popup.confirm({
            title: 'Publish Knockout Draw',
            message: `Publish this ${draw.bracketSize}-slot draw (${draw.playerCount} players, ${draw.byeCount} BYEs)? Live matches will be created and automatic draw edits will be locked.`,
            confirmText: 'Publish Draw',
            type: 'info'
        });
        if (!confirmed) return;

        await callDrawApi({
            action: 'publish',
            category: selectedCategory
        });
        setSwapMode(false);
        setFirstSwapSlot(null);
    };

    const handleUnpublishDraw = async () => {
        await callDrawApi({
            action: 'unpublish',
            category: selectedCategory
        });
    };

    // Registered players NOT yet in the current draw (eligible to fill available BYEs!)
    const unassignedRegistrations = useMemo(() => {
        if (!draw) return [];
        const inDrawIds = new Set((draw.slots || []).map((s) => s.participantId).filter(Boolean));
        const inDrawNames = new Set((draw.slots || []).filter((s) => !s.isBye).map((s) => s.name.trim().toLowerCase()));
        return registrations.filter(
            (r) => !inDrawIds.has(r._id) && !inDrawNames.has((r.teamName || '').trim().toLowerCase())
        );
    }, [draw, registrations]);

    // Group draw matches by round for visual bracket rendering
    const roundsList = useMemo(() => {
        if (!draw?.matches?.length) return [];
        const map = new Map();
        for (const m of draw.matches) {
            if (!map.has(m.round)) {
                map.set(m.round, { round: m.round, roundName: m.roundName, matches: [] });
            }
            map.get(m.round).matches.push(m);
        }
        return Array.from(map.values()).sort((a, b) => a.round - b.round);
    }, [draw]);

    // Preview stats for currently selected players before generating
    const previewSize = selectedIds.length >= 2 ? nextPowerOfTwo(selectedIds.length) : 0;
    const previewByes = previewSize > 0 ? previewSize - selectedIds.length : 0;

    if (loading) return <Loader text="Loading Knockout Draw Manager..." />;

    return (
        <div className="space-y-6">
            {/* Top Bar: Tournament & Category Selector */}
            <Card className="p-5 border-white/10">
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                    <div className="space-y-1">
                        <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary uppercase tracking-wider">
                            <GitBranch className="w-3.5 h-3.5" />
                            Knockout Draw &amp; Dynamic BYE Management
                        </div>
                        <h2 className="text-xl font-bold text-white">
                            {activeTournament?.title || 'Tournament'} — {selectedCategory}
                        </h2>
                        <p className="text-xs text-text-muted">
                            Auto-calculates next power of 2, allocates BYEs bottom-to-top, and replaces the last BYE first when late players join without shifting existing positions.
                        </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full lg:w-auto">
                        {tournamentsList.length > 1 && (
                            <div>
                                <label className="block text-[11px] font-medium text-text-muted mb-1">Switch Tournament</label>
                                <select
                                    value={params.id}
                                    onChange={(e) => router.push(`/dashboard/tournaments/${e.target.value}/knockout-draw`)}
                                    className="w-full bg-background border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-primary"
                                >
                                    {tournamentsList.map((t) => (
                                        <option key={t._id} value={t._id}>{t.title}</option>
                                    ))}
                                </select>
                            </div>
                        )}
                        <div>
                            <label className="block text-[11px] font-medium text-text-muted mb-1">Playing Category</label>
                            <select
                                value={selectedCategory}
                                onChange={(e) => {
                                    setSelectedCategory(e.target.value);
                                    setSwapMode(false);
                                    setFirstSwapSlot(null);
                                }}
                                className="w-full bg-background border border-white/10 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-primary"
                            >
                                {CATEGORIES.map((cat) => {
                                    const saved = availableCategories.find((c) => c.category === cat);
                                    return (
                                        <option key={cat} value={cat}>
                                            {cat}{saved ? ` (${saved.status === 'published' ? 'Published' : 'Draft'})` : ''}
                                        </option>
                                    );
                                })}
                            </select>
                        </div>
                    </div>
                </div>
            </Card>

            {/* Draw KPI Cards */}
            {draw && (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                    <Card className="p-4">
                        <div className="text-xs text-text-muted uppercase">Players in Draw</div>
                        <div className="text-2xl font-bold text-white mt-1">{draw.playerCount}</div>
                    </Card>
                    <Card className="p-4">
                        <div className="text-xs text-text-muted uppercase">Bracket Size (2ⁿ)</div>
                        <div className="text-2xl font-bold text-primary mt-1">{draw.bracketSize}</div>
                    </Card>
                    <Card className="p-4">
                        <div className="text-xs text-text-muted uppercase">Available BYEs</div>
                        <div className="text-2xl font-bold text-amber-400 mt-1">{draw.byeCount}</div>
                        <div className="text-[11px] text-text-muted mt-0.5">
                            {draw.byeCount > 0 ? 'Allocated bottom-to-top' : 'All slots filled'}
                        </div>
                    </Card>
                    <Card className="p-4">
                        <div className="text-xs text-text-muted uppercase">Draw Status</div>
                        <div className="mt-1.5 flex items-center gap-2">
                            {draw.status === 'published' ? (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-green-500/15 text-green-400 border border-green-500/30">
                                    <Lock className="w-3.5 h-3.5" /> Published (Locked)
                                </span>
                            ) : (
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-yellow-500/15 text-yellow-400 border border-yellow-500/30">
                                    <Unlock className="w-3.5 h-3.5" /> Draft Preview
                                </span>
                            )}
                        </div>
                    </Card>
                </div>
            )}

            {/* Admin Controls: Two-Column Setup & Dynamic BYE Replacement */}
            {canManage && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Panel A: Select Registered Players & Generate Draw */}
                    <Card className="p-5 space-y-4">
                        <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <Users className="w-4 h-4 text-primary" />
                                <h3 className="text-base font-semibold text-white">
                                    1. Select Registered Players ({selectedIds.length}/{registrations.length})
                                </h3>
                            </div>
                            <div className="flex gap-2 text-xs">
                                <button
                                    type="button"
                                    onClick={() => setSelectedIds(registrations.map((r) => r._id))}
                                    className="text-primary hover:underline cursor-pointer"
                                >
                                    Select All
                                </button>
                                <span className="text-white/20">|</span>
                                <button
                                    type="button"
                                    onClick={() => setSelectedIds([])}
                                    className="text-text-muted hover:text-white cursor-pointer"
                                >
                                    Clear
                                </button>
                            </div>
                        </div>

                        {registrations.length === 0 ? (
                            <div className="p-4 rounded-lg bg-background border border-white/5 text-xs text-text-muted">
                                No registered players/teams in this tournament yet. Add teams from the{' '}
                                <Link href={`/dashboard/tournaments/${params.id}/registrations`} className="text-primary hover:underline">
                                    Teams tab
                                </Link>{' '}
                                first.
                            </div>
                        ) : (
                            <div className="max-h-52 overflow-y-auto space-y-1.5 pr-1">
                                {registrations.map((reg, idx) => {
                                    const checked = selectedIds.includes(reg._id);
                                    return (
                                        <label
                                            key={reg._id}
                                            className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                                                checked
                                                    ? 'bg-primary/10 border-primary/35 text-white'
                                                    : 'bg-background border-white/5 text-text-muted hover:text-white'
                                            }`}
                                        >
                                            <span className="flex items-center gap-2.5 min-w-0">
                                                <input
                                                    type="checkbox"
                                                    checked={checked}
                                                    onChange={() => togglePlayerSelection(reg._id)}
                                                    className="rounded border-white/20 bg-surface text-primary focus:ring-primary"
                                                />
                                                <span className="text-text-muted font-mono">#{idx + 1}</span>
                                                <span className="font-medium truncate">{reg.teamName}</span>
                                                {(reg.rankingPoints || 0) > 0 && (
                                                    <span className="px-1.5 py-0.5 rounded bg-primary/15 text-primary font-mono text-[10px] font-bold shrink-0">
                                                        {reg.rankingPoints.toLocaleString()} pts
                                                    </span>
                                                )}
                                            </span>
                                            <span className={`px-2 py-0.5 rounded-full text-[10px] uppercase font-semibold shrink-0 ${
                                                reg.status === 'approved'
                                                    ? 'bg-green-500/15 text-green-400'
                                                    : 'bg-yellow-500/15 text-yellow-400'
                                            }`}>
                                                {reg.status}
                                            </span>
                                        </label>
                                    );
                                })}
                            </div>
                        )}

                        {selectedIds.length >= 2 && (
                            <div className="p-3 rounded-lg bg-background border border-white/10 text-xs text-text-muted flex flex-wrap items-center justify-between gap-2">
                                <span>
                                    Preview: <strong className="text-white">{selectedIds.length}</strong> players →{' '}
                                    <strong className="text-primary">{previewSize}-slot</strong> bracket
                                </span>
                                <span className="text-amber-400 font-semibold">
                                    {previewByes} BYE{previewByes === 1 ? '' : 's'} (bottom-to-top)
                                </span>
                            </div>
                        )}

                        <label className="flex items-center gap-2 text-xs text-text-muted cursor-pointer select-none">
                            <input
                                type="checkbox"
                                checked={seedByPoints}
                                onChange={(e) => setSeedByPoints(e.target.checked)}
                                className="rounded border-white/20 bg-surface text-primary focus:ring-primary"
                            />
                            <span>
                                Seed &amp; place players by <strong className="text-white">Combined Ranking Points</strong> (highest points first)
                            </span>
                        </label>

                        <Button
                            type="button"
                            onClick={handleGenerateDraw}
                            disabled={working || selectedIds.length < 2 || (draw?.status === 'published' && hasStartedMatches)}
                            className="w-full justify-center"
                        >
                            <Sparkles className="w-4 h-4 mr-2" />
                            {working ? 'Processing...' : (draw ? 'Regenerate Knockout Draw' : 'Generate Knockout Draw')}
                        </Button>
                    </Card>

                    {/* Panel B: Dynamic BYE Replacement (Bottom-to-Top) */}
                    <Card className="p-5 space-y-4">
                        <div className="flex items-center gap-2">
                            <UserPlus className="w-4 h-4 text-amber-400" />
                            <h3 className="text-base font-semibold text-white">
                                2. Dynamic BYE Replacement (Bottom-to-Top)
                            </h3>
                        </div>

                        {!draw ? (
                            <p className="text-xs text-text-muted">
                                Generate a knockout draw first. When late players register, they will automatically replace the last available BYE without changing any existing player positions.
                            </p>
                        ) : nextByeInfo ? (
                            <>
                                <div className="p-3.5 rounded-lg bg-amber-500/10 border border-amber-500/25 text-xs space-y-1">
                                    <div className="font-semibold text-amber-300">
                                        Next Available BYE: BYE #{nextByeInfo.slot.byeOrder} (Slot #{nextByeInfo.slot.slotNumber})
                                    </div>
                                    <p className="text-text-muted">
                                        The next player added will replace <strong className="text-amber-300">BYE #{nextByeInfo.slot.byeOrder}</strong> in{' '}
                                        <strong className="text-white">Match #{nextByeInfo.matchNumber}</strong> and compete against{' '}
                                        <strong className="text-white">{nextByeInfo.opponentSlot?.name}</strong>. All existing players retain their exact positions.
                                    </p>
                                </div>

                                {draw.status === 'published' && (
                                    <div className="p-3 rounded-lg bg-yellow-500/10 border border-yellow-500/25 text-xs text-yellow-300 flex items-start gap-2">
                                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                                        <span>
                                            This draw is <strong>Published</strong>. Automatic changes are locked — adding a player requires explicit Admin Approval and is blocked if Match #{nextByeInfo.matchNumber} or its Round 2 match has started.
                                        </span>
                                    </div>
                                )}

                                {/* Unassigned registered players ready for 1-click BYE replacement */}
                                {unassignedRegistrations.length > 0 && (
                                    <div className="space-y-2">
                                        <div className="text-xs font-medium text-text-muted">
                                            Newly Registered Players (Not Yet in Draw):
                                        </div>
                                        <div className="max-h-32 overflow-y-auto space-y-1.5">
                                            {unassignedRegistrations.map((reg) => (
                                                <div
                                                    key={reg._id}
                                                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-background border border-white/10 text-xs"
                                                >
                                                    <span className="text-white font-medium truncate">{reg.teamName}</span>
                                                    <Button
                                                        type="button"
                                                        size="sm"
                                                        disabled={working}
                                                        onClick={() => handleAddRegisteredPlayerToBye(reg)}
                                                    >
                                                        Replace BYE #{nextByeInfo.slot.byeOrder}
                                                    </Button>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {/* Quick-add a late player directly into the last BYE */}
                                <form onSubmit={handleQuickAddPlayerToBye} className="space-y-2" noValidate>
                                    <label className="block text-xs font-medium text-text-muted">
                                        Add Late Player Directly into BYE #{nextByeInfo.slot.byeOrder}
                                    </label>
                                    <div className="flex gap-2">
                                        <input
                                            type="text"
                                            value={quickPlayerName}
                                            onChange={(e) => {
                                                setQuickPlayerName(e.target.value);
                                                if (quickPlayerError) setQuickPlayerError('');
                                            }}
                                            placeholder={`e.g. Player ${draw.playerCount + 1}`}
                                            className={`flex-1 bg-background border rounded-lg px-3 py-2 text-xs text-white focus:outline-none ${
                                                quickPlayerError ? 'border-red-500' : 'border-white/10 focus:border-primary'
                                            }`}
                                        />
                                        <Button type="submit" size="sm" disabled={working}>
                                            Fill Last BYE
                                        </Button>
                                    </div>
                                    {quickPlayerError && (
                                        <p className="text-xs text-red-400">{quickPlayerError}</p>
                                    )}
                                </form>
                            </>
                        ) : (
                            <div className="p-4 rounded-lg bg-green-500/10 border border-green-500/25 text-xs text-green-300 flex items-center gap-2">
                                <CheckCircle2 className="w-4 h-4 shrink-0" />
                                <span>
                                    All {draw.bracketSize} bracket positions are filled (0 BYEs remaining). Every Round 1 match is a full head-to-head match!
                                </span>
                            </div>
                        )}
                    </Card>
                </div>
            )}

            {/* Draw Toolbar: Manual Adjustment + Publish / Unlock */}
            {draw && (
                <Card className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                        {canManage && (
                            <Button
                                type="button"
                                size="sm"
                                variant={swapMode ? 'primary' : 'secondary'}
                                onClick={() => {
                                    setSwapMode((prev) => !prev);
                                    setFirstSwapSlot(null);
                                }}
                                disabled={working}
                            >
                                <ArrowLeftRight className="w-3.5 h-3.5 mr-1.5" />
                                {swapMode ? 'Done Adjusting Slots' : 'Manual Adjust (Swap Slots)'}
                            </Button>
                        )}
                        {swapMode && (
                            <span className="text-xs text-primary">
                                {firstSwapSlot
                                    ? `Slot #${firstSwapSlot} selected — click another Round 1 slot to swap.`
                                    : 'Click any two Round 1 slots below to swap their positions.'}
                            </span>
                        )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => fetchDrawData(selectedCategory)}
                            disabled={working}
                        >
                            <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                            Refresh
                        </Button>
                        {canManage && draw.status === 'draft' && (
                            <Button
                                type="button"
                                size="sm"
                                onClick={handlePublishDraw}
                                disabled={working}
                            >
                                <CheckCircle2 className="w-4 h-4 mr-1.5" />
                                Publish Draw
                            </Button>
                        )}
                        {canManage && draw.status === 'published' && !hasStartedMatches && (
                            <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                onClick={handleUnpublishDraw}
                                disabled={working}
                            >
                                <Unlock className="w-3.5 h-3.5 mr-1.5" />
                                Unlock to Draft
                            </Button>
                        )}
                    </div>
                </Card>
            )}

            {/* Visual Knockout Bracket */}
            <Card className="p-4 sm:p-6 bg-surface-highlight/15 overflow-x-auto min-h-[380px]">
                {!draw ? (
                    <div className="text-center py-16 space-y-2">
                        <Trophy className="w-10 h-10 text-primary/40 mx-auto" />
                        <p className="text-white font-semibold">No Knockout Draw Generated Yet</p>
                        <p className="text-xs text-text-muted max-w-md mx-auto">
                            Select registered players above and click <strong>Generate Knockout Draw</strong> to preview the bracket with automatic bottom-to-top BYE allocation.
                        </p>
                    </div>
                ) : (
                    <div className="flex gap-6 sm:gap-10 min-w-max pb-4">
                        {roundsList.map((roundObj) => (
                            <div key={roundObj.round} className="flex flex-col w-72 shrink-0">
                                <div className="text-center mb-4 pb-2 border-b border-white/10">
                                    <span className="text-xs font-bold uppercase tracking-wider text-primary">
                                        {roundObj.roundName}
                                    </span>
                                    <div className="text-[11px] text-text-muted mt-0.5">
                                        {roundObj.matches.length} {roundObj.matches.length === 1 ? 'Match' : 'Matches'}
                                    </div>
                                </div>

                                <div className="flex flex-col justify-around flex-1 gap-4">
                                    {roundObj.matches.map((m) => {
                                        const isR1 = m.round === 1;
                                        const canClickMatch = !swapMode && draw.status === 'published' && !m.isByeMatch && m.matchId;

                                        const renderSide = (side, sideKey, slotNumber, score) => {
                                            const isSelectedSwap = swapMode && isR1 && firstSwapSlot === slotNumber;
                                            const isWinner = m.winner === sideKey;
                                            const slotObj = isR1 ? draw.slots?.find((s) => s.slotNumber === slotNumber) : null;

                                            return (
                                                <div
                                                    onClick={() => isR1 && swapMode && handleSlotClick(slotNumber)}
                                                    className={`flex items-center justify-between px-3 py-2 text-xs transition-colors ${
                                                        swapMode && isR1 ? 'cursor-pointer hover:bg-primary/15' : ''
                                                    } ${
                                                        isSelectedSwap
                                                            ? 'bg-primary/25 ring-1 ring-inset ring-primary'
                                                            : side.isBye
                                                            ? 'bg-amber-500/10'
                                                            : isWinner
                                                            ? 'bg-green-500/10'
                                                            : ''
                                                    }`}
                                                >
                                                    <div className="flex items-center gap-2 min-w-0 pr-2">
                                                        {isR1 && slotNumber && (
                                                            <span className="text-[10px] font-mono text-text-muted w-5 shrink-0">
                                                                #{slotNumber}
                                                            </span>
                                                        )}
                                                        <span className={`truncate ${
                                                            side.isBye
                                                                ? 'text-amber-400 font-bold italic'
                                                                : side.name === 'TBD'
                                                                ? 'text-text-muted italic'
                                                                : isWinner
                                                                ? 'text-green-400 font-semibold'
                                                                : 'text-white font-medium'
                                                        }`}>
                                                            {side.isBye && slotObj?.byeOrder
                                                                ? `BYE #${slotObj.byeOrder}`
                                                                : side.name}
                                                        </span>
                                                        {!side.isBye && (side.seed || slotObj?.seed) && (
                                                            <span className="px-1 py-0.5 rounded bg-yellow-500/15 text-yellow-400 font-mono text-[9px] font-bold shrink-0">
                                                                S{side.seed || slotObj?.seed}
                                                            </span>
                                                        )}
                                                        {!side.isBye && ((side.rankingPoints || slotObj?.rankingPoints || 0) > 0) && (
                                                            <span className="text-[10px] font-mono text-primary/90 shrink-0">
                                                                {(side.rankingPoints || slotObj?.rankingPoints).toLocaleString()}p
                                                            </span>
                                                        )}
                                                    </div>

                                                    <span className="font-mono text-xs font-bold shrink-0">
                                                        {m.isByeMatch ? (
                                                            side.isBye ? (
                                                                <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px]">
                                                                    BYE
                                                                </span>
                                                            ) : (
                                                                <span className="px-1.5 py-0.5 rounded bg-green-500/20 text-green-400 text-[10px]">
                                                                    QUALIFIED
                                                                </span>
                                                            )
                                                        ) : (
                                                            <span className={isWinner ? 'text-green-400' : 'text-text-muted'}>
                                                                {score ?? 0}
                                                            </span>
                                                        )}
                                                    </span>
                                                </div>
                                            );
                                        };

                                        const cardBody = (
                                            <div className={`rounded-lg bg-surface border overflow-hidden shadow-md transition-all ${
                                                m.isByeMatch
                                                    ? 'border-amber-500/30'
                                                    : m.status === 'in-progress'
                                                    ? 'border-blue-500/50'
                                                    : m.status === 'completed'
                                                    ? 'border-green-500/30'
                                                    : 'border-white/10'
                                            } ${canClickMatch ? 'hover:border-primary/60 cursor-pointer' : ''}`}>
                                                <div className="flex items-center justify-between px-3 py-1.5 bg-white/5 border-b border-white/5">
                                                    <span className="text-[11px] text-text-muted font-medium">
                                                        Match #{m.matchNumber}
                                                    </span>
                                                    <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                                                        m.isByeMatch
                                                            ? 'bg-amber-500/15 text-amber-400'
                                                            : m.status === 'completed'
                                                            ? 'bg-green-500/15 text-green-400'
                                                            : m.status === 'in-progress'
                                                            ? 'bg-blue-500/15 text-blue-400 animate-pulse'
                                                            : 'bg-white/5 text-text-muted'
                                                    }`}>
                                                        {m.isByeMatch ? 'BYE (No Stat Count)' : m.status}
                                                    </span>
                                                </div>

                                                {renderSide(m.team1, 'team1', m.slot1Number, m.team1Score)}
                                                <div className="h-[1px] bg-white/5" />
                                                {renderSide(m.team2, 'team2', m.slot2Number, m.team2Score)}
                                            </div>
                                        );

                                        return canClickMatch ? (
                                            <Link key={m.matchNumber} href={`/dashboard/matches/${m.matchId}/score`}>
                                                {cardBody}
                                            </Link>
                                        ) : (
                                            <div key={m.matchNumber}>{cardBody}</div>
                                        );
                                    })}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </Card>

            {/* Revision & Approval Audit History */}
            {draw?.revisionHistory?.length > 0 && (
                <Card className="p-5 space-y-3">
                    <div className="flex items-center gap-2">
                        <History className="w-4 h-4 text-primary" />
                        <h3 className="text-sm font-semibold text-white">Draw Revision &amp; Approval Log</h3>
                    </div>
                    <div className="space-y-2 max-h-48 overflow-y-auto">
                        {[...draw.revisionHistory].reverse().map((rev, idx) => (
                            <div
                                key={`${rev.timestamp}-${idx}`}
                                className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 p-2.5 rounded-lg bg-background border border-white/5 text-xs"
                            >
                                <span className="text-white">{rev.summary}</span>
                                <span className="text-text-muted text-[11px] shrink-0">
                                    By {rev.approvedByName || 'Admin'} · {rev.timestamp ? new Date(rev.timestamp).toLocaleString() : ''}
                                </span>
                            </div>
                        ))}
                    </div>
                </Card>
            )}
        </div>
    );
}
