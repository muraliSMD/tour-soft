"use client";

import React, { useEffect, useState } from 'react';
import { Save, CheckCircle, AlertCircle, Trophy, Award, Users } from 'lucide-react';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Loader from '@/components/ui/Loader';
import api from '@/lib/axios';

const SPORTS_OPTIONS = ['Badminton'];

export default function MyPlayerProfilePage() {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [academies, setAcademies] = useState([]);
    const [recentMatches, setRecentMatches] = useState([]);
    const [pointsHistory, setPointsHistory] = useState([]);
    const [matchTab, setMatchTab] = useState('all'); // 'all' | 'won' | 'lost' | 'pending'
    const [message, setMessage] = useState(null);
    const [fieldErrors, setFieldErrors] = useState({});

    const [form, setForm] = useState({
        name: '',
        email: '',
        phone: '',
        bio: '',
        sports: ['Badminton'],
        skillLevel: 'Intermediate',
        playingHand: 'Right',
        preferredCategory: 'Singles',
        academyId: '',
        customAcademyName: '',
        city: '',
        state: '',
        country: 'India',
        matchesPlayed: 0,
        matchesWon: 0,
        matchesLost: 0,
        winRate: 0,
        tournamentsPlayed: 0,
        rank: null,
        rankingPoints: 0
    });

    useEffect(() => {
        const load = async () => {
            try {
                const [meRes, acadRes] = await Promise.all([
                    api.get('/players/me'),
                    api.get('/academies?public=true')
                ]);
                const p = meRes.data?.profile;
                setAcademies(acadRes.data?.data || []);
                setRecentMatches(meRes.data?.recentMatches || []);
                setPointsHistory(meRes.data?.pointsHistory || []);

                if (p) {
                    setForm({
                        name: p.name || '',
                        email: p.email || '',
                        phone: p.phone || '',
                        bio: p.bio || '',
                        sports: ['Badminton'],
                        skillLevel: p.skillLevel || 'Intermediate',
                        playingHand: p.playingHand || 'Right',
                        preferredCategory: p.preferredCategory || 'Singles',
                        academyId: p.academy?._id ? p.academy._id : (p.academyName ? '__other__' : ''),
                        customAcademyName: p.academy?._id ? '' : (p.academyName || ''),
                        city: p.city || '',
                        state: p.state || '',
                        country: p.country || 'India',
                        matchesPlayed: p.matchesPlayed || 0,
                        matchesWon: p.matchesWon || 0,
                        matchesLost: p.matchesLost || 0,
                        winRate: p.winRate || 0,
                        tournamentsPlayed: p.tournamentsPlayed || 0,
                        rank: p.rank || null,
                        rankingPoints: p.rankingPoints || 0
                    });
                }
            } catch (err) {
                setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to load profile' });
            } finally {
                setLoading(false);
            }
        };
        load();
    }, []);

    const handleSubmit = async (e) => {
        e.preventDefault();
        setMessage(null);

        const errs = {};
        if (!form.name.trim()) errs.name = 'Full name is required.';
        if (form.academyId === '__other__' && !form.customAcademyName.trim()) {
            errs.customAcademyName = 'Please enter your academy name.';
        }
        setFieldErrors(errs);
        if (Object.keys(errs).length > 0) return;

        setSaving(true);
        try {
            await api.put('/players/me', {
                name: form.name.trim(),
                phone: form.phone,
                bio: form.bio,
                sports: ['Badminton'],
                skillLevel: form.skillLevel,
                playingHand: form.playingHand,
                preferredCategory: form.preferredCategory,
                academyId: form.academyId === '__other__' ? '' : form.academyId,
                academyName: form.academyId === '__other__' ? form.customAcademyName.trim() : '',
                city: form.city,
                state: form.state,
                country: form.country
            });
            setMessage({ type: 'success', text: 'Player profile saved! Your updates are now visible in the Players Directory.' });
        } catch (err) {
            setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to save profile' });
        } finally {
            setSaving(false);
        }
    };

    if (loading) return <Loader text="Loading Your Player Profile..." />;

    return (
        <div className="max-w-4xl mx-auto space-y-6">
            <div>
                <h1 className="text-xl sm:text-2xl font-bold text-white">My Player Profile</h1>
                <p className="text-sm text-text-muted mt-1">
                    Keep your sports profile and academy affiliation up to date for tournaments and the Players Directory.
                </p>
            </div>

            {message && (
                <div className={`p-4 rounded-xl border flex items-center gap-3 text-sm ${
                    message.type === 'success'
                        ? 'bg-green-500/10 border-green-500/20 text-green-400'
                        : 'bg-red-500/10 border-red-500/20 text-red-400'
                }`}>
                    {message.type === 'success' ? <CheckCircle size={18} /> : <AlertCircle size={18} />}
                    <span>{message.text}</span>
                </div>
            )}

            {/* Stats & Ranking Summary */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
                <Card className="p-4 text-center border-yellow-500/30 bg-yellow-500/5">
                    <div className="text-xs text-text-muted uppercase">Global Rank</div>
                    <div className="text-2xl font-extrabold text-yellow-400 mt-1">
                        {form.rank ? `#${form.rank}` : '—'}
                    </div>
                </Card>
                <Card className="p-4 text-center border-primary/30 bg-primary/5">
                    <div className="text-xs text-text-muted uppercase">Ranking Points</div>
                    <div className="text-2xl font-extrabold text-primary mt-1">
                        {(form.rankingPoints || 0).toLocaleString()}
                    </div>
                </Card>
                <Card
                    onClick={() => setMatchTab('all')}
                    className={`p-4 text-center cursor-pointer transition-colors ${matchTab === 'all' ? 'border-white/30' : 'hover:border-white/20'}`}
                >
                    <div className="text-xs text-text-muted uppercase">Played</div>
                    <div className="text-2xl font-bold text-white mt-1">{form.matchesPlayed}</div>
                </Card>
                <Card
                    onClick={() => setMatchTab('won')}
                    className={`p-4 text-center cursor-pointer transition-colors ${matchTab === 'won' ? 'border-green-500/50 bg-green-500/5' : 'hover:border-green-500/30'}`}
                >
                    <div className="text-xs text-text-muted uppercase">Won</div>
                    <div className="text-2xl font-bold text-green-400 mt-1">{form.matchesWon}</div>
                </Card>
                <Card
                    onClick={() => setMatchTab('lost')}
                    className={`p-4 text-center cursor-pointer transition-colors ${matchTab === 'lost' ? 'border-red-500/50 bg-red-500/5' : 'hover:border-red-500/30'}`}
                >
                    <div className="text-xs text-text-muted uppercase">Lost</div>
                    <div className="text-2xl font-bold text-red-400 mt-1">{form.matchesLost}</div>
                </Card>
                <Card className="p-4 text-center">
                    <div className="text-xs text-text-muted uppercase">Win Rate</div>
                    <div className="text-2xl font-bold text-primary mt-1">{form.winRate}%</div>
                </Card>
            </div>

            {/* Editable Profile Form */}
            <Card className="p-5 sm:p-6">
                <div className="flex items-center gap-2 mb-5">
                    <Award size={18} className="text-primary" />
                    <h2 className="text-lg font-semibold text-white">Player Details</h2>
                </div>

                <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">Full Name</label>
                            <input
                                type="text"
                                value={form.name}
                                onChange={(e) => {
                                    setForm({ ...form, name: e.target.value });
                                    if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: '' }));
                                }}
                                className={`w-full bg-background border rounded-lg px-3.5 py-2 text-white focus:outline-none ${
                                    fieldErrors.name
                                        ? 'border-red-500 focus:border-red-500'
                                        : 'border-white/10 focus:border-primary/50'
                                }`}
                                required
                            />
                            {fieldErrors.name && (
                                <p className="mt-1 text-xs text-red-400">{fieldErrors.name}</p>
                            )}
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">
                                Home Academy <span className="text-xs opacity-70">(Optional)</span>
                            </label>
                            <select
                                value={form.academyId}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    setForm({
                                        ...form,
                                        academyId: val,
                                        customAcademyName: val === '__other__' ? form.customAcademyName : ''
                                    });
                                    if (fieldErrors.customAcademyName) {
                                        setFieldErrors((prev) => ({ ...prev, customAcademyName: '' }));
                                    }
                                }}
                                className="w-full bg-background border border-white/10 rounded-lg px-3.5 py-2 text-white focus:outline-none focus:border-primary/50"
                            >
                                <option value="">Independent (No Academy)</option>
                                {academies.map((a) => (
                                    <option key={a._id} value={a._id}>{a.name}</option>
                                ))}
                                <option value="__other__">Other Academy (Enter name)</option>
                            </select>

                            {form.academyId === '__other__' && (
                                <div className="mt-2.5">
                                    <input
                                        type="text"
                                        value={form.customAcademyName}
                                        onChange={(e) => {
                                            setForm({ ...form, customAcademyName: e.target.value });
                                            if (fieldErrors.customAcademyName) {
                                                setFieldErrors((prev) => ({ ...prev, customAcademyName: '' }));
                                            }
                                        }}
                                        placeholder="Enter your academy / club name"
                                        className={`w-full bg-background border rounded-lg px-3.5 py-2 text-white focus:outline-none ${
                                            fieldErrors.customAcademyName
                                                ? 'border-red-500 focus:border-red-500'
                                                : 'border-white/10 focus:border-primary/50'
                                        }`}
                                    />
                                    {fieldErrors.customAcademyName && (
                                        <p className="mt-1 text-xs text-red-400">{fieldErrors.customAcademyName}</p>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Sport (Badminton Only) */}
                    <div>
                        <label className="block text-sm font-medium text-text-muted mb-2">Sport</label>
                        <div className="flex flex-wrap gap-2">
                            {SPORTS_OPTIONS.map((sport) => (
                                <span
                                    key={sport}
                                    className="px-3 py-1.5 rounded-lg text-xs font-medium border bg-primary/20 border-primary text-white"
                                >
                                    {sport}
                                </span>
                            ))}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">Skill Level</label>
                            <select
                                value={form.skillLevel}
                                onChange={(e) => setForm({ ...form, skillLevel: e.target.value })}
                                className="w-full bg-background border border-white/10 rounded-lg px-3.5 py-2 text-white"
                            >
                                <option value="Beginner">Beginner</option>
                                <option value="Intermediate">Intermediate</option>
                                <option value="Advanced">Advanced</option>
                                <option value="Pro">Pro</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">Playing Hand</label>
                            <select
                                value={form.playingHand}
                                onChange={(e) => setForm({ ...form, playingHand: e.target.value })}
                                className="w-full bg-background border border-white/10 rounded-lg px-3.5 py-2 text-white"
                            >
                                <option value="Right">Right</option>
                                <option value="Left">Left</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">Preferred Category</label>
                            <select
                                value={form.preferredCategory}
                                onChange={(e) => setForm({ ...form, preferredCategory: e.target.value })}
                                className="w-full bg-background border border-white/10 rounded-lg px-3.5 py-2 text-white"
                            >
                                <option value="Singles">Singles</option>
                                <option value="Doubles">Doubles</option>
                                <option value="Mixed">Mixed</option>
                            </select>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">Phone</label>
                            <input
                                type="tel"
                                value={form.phone}
                                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                                className="w-full bg-background border border-white/10 rounded-lg px-3.5 py-2 text-white"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">City</label>
                            <input
                                type="text"
                                value={form.city}
                                onChange={(e) => setForm({ ...form, city: e.target.value })}
                                className="w-full bg-background border border-white/10 rounded-lg px-3.5 py-2 text-white"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">State</label>
                            <input
                                type="text"
                                value={form.state}
                                onChange={(e) => setForm({ ...form, state: e.target.value })}
                                className="w-full bg-background border border-white/10 rounded-lg px-3.5 py-2 text-white"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-text-muted mb-1">Bio</label>
                        <textarea
                            rows={3}
                            value={form.bio}
                            onChange={(e) => setForm({ ...form, bio: e.target.value })}
                            placeholder="Tell other players about your playing style, achievements, etc."
                            className="w-full bg-background border border-white/10 rounded-lg px-3.5 py-2 text-white focus:outline-none focus:border-primary/50"
                        />
                    </div>

                    <div className="flex justify-end">
                        <Button
                            type="submit"
                            disabled={saving}
                            className="w-full sm:w-auto justify-center flex items-center gap-2"
                        >
                            <Save size={16} />
                            {saving ? 'Saving...' : 'Save Player Profile'}
                        </Button>
                    </div>
                </form>
            </Card>

            {/* Ranking Points Breakdown */}
            <Card className="p-5 sm:p-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                    <div className="flex items-center gap-2">
                        <Award size={18} className="text-yellow-400" />
                        <h2 className="text-lg font-semibold text-white">Ranking Points Breakdown</h2>
                    </div>
                    <span className="text-xs text-text-muted">
                        Champion: 10,000 · Runner-Up: 8,000 · Semi-Finalist: 5,000 (split equally in Doubles)
                    </span>
                </div>
                {pointsHistory.length === 0 ? (
                    <p className="text-sm text-text-muted">
                        No ranking points earned yet. Reach the Semi-Finals, Runner-Up, or Champion spot in a tournament to earn points!
                    </p>
                ) : (
                    <div className="space-y-2.5">
                        {pointsHistory.map((item, idx) => (
                            <div key={`${item.tournamentId}-${idx}`} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 rounded-lg bg-background border border-white/5">
                                <div className="space-y-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-sm font-semibold text-white">{item.tournamentTitle}</span>
                                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                            item.placement === 'champion' ? 'bg-yellow-500/15 text-yellow-400' :
                                            item.placement === 'runnerUp' ? 'bg-slate-400/15 text-slate-300' :
                                            'bg-primary/15 text-primary'
                                        }`}>
                                            {item.placementLabel}
                                        </span>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2 text-xs text-text-muted">
                                        <span>{item.event}</span>
                                        {item.splitCount > 1 && (
                                            <span className="text-amber-300">
                                                ({item.teamPoints.toLocaleString()} ÷ {item.splitCount} players)
                                            </span>
                                        )}
                                        {item.partnerName && (
                                            <span className="inline-flex items-center gap-1 text-primary">
                                                <Users size={11} />
                                                Partnered with: {item.partnerName}
                                            </span>
                                        )}
                                    </div>
                                </div>
                                <div className="text-right font-mono font-extrabold text-primary text-base shrink-0">
                                    +{item.playerPoints.toLocaleString()} pts
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </Card>

            {/* Match History with All / Won / Lost / Upcoming Tabs */}
            <Card className="p-5 sm:p-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                    <div className="flex items-center gap-2">
                        <Trophy size={18} className="text-primary" />
                        <h2 className="text-lg font-semibold text-white">Match History</h2>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                        {[
                            { id: 'all', label: `All (${recentMatches.length})` },
                            { id: 'won', label: `Won (${recentMatches.filter(m => m.result === 'won').length})` },
                            { id: 'lost', label: `Lost (${recentMatches.filter(m => m.result === 'lost').length})` },
                            { id: 'pending', label: `Upcoming (${recentMatches.filter(m => m.result === 'pending').length})` }
                        ].map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setMatchTab(tab.id)}
                                className={`px-3 py-1 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                                    matchTab === tab.id
                                        ? tab.id === 'won'
                                            ? 'bg-green-500/20 border-green-500/50 text-green-400'
                                            : tab.id === 'lost'
                                            ? 'bg-red-500/20 border-red-500/50 text-red-400'
                                            : 'bg-primary/20 border-primary text-white'
                                        : 'bg-background border-white/10 text-text-muted hover:text-white'
                                }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>
                </div>

                {(() => {
                    const filteredMatches = matchTab === 'all'
                        ? recentMatches
                        : recentMatches.filter((m) => m.result === matchTab);

                    if (filteredMatches.length === 0) {
                        return (
                            <p className="text-sm text-text-muted">
                                {matchTab === 'won'
                                    ? 'No won matches recorded yet.'
                                    : matchTab === 'lost'
                                    ? 'No lost matches recorded yet.'
                                    : matchTab === 'pending'
                                    ? 'No upcoming or live matches right now.'
                                    : 'No match history yet. Join a tournament to start tracking matches!'}
                            </p>
                        );
                    }

                    return (
                        <div className="space-y-3">
                            {filteredMatches.map((m) => (
                                <div key={m._id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3.5 rounded-lg bg-background border border-white/5">
                                    <div className="space-y-1">
                                        <div className="text-sm font-medium text-white">
                                            {m.team1?.name} <span className="text-primary font-bold">{m.team1?.score}</span>
                                            {' - '}
                                            <span className="text-primary font-bold">{m.team2?.score}</span> {m.team2?.name}
                                        </div>
                                        <div className="flex flex-wrap items-center gap-2 text-xs text-text-muted">
                                            <span>{m.tournament?.title || 'Tournament'}</span>
                                            {m.eventType && (
                                                <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-[11px] text-white/80">
                                                    {m.eventType}
                                                </span>
                                            )}
                                            {m.partnerName && (
                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-primary/10 border border-primary/25 text-[11px] text-primary font-medium">
                                                    <Users size={11} />
                                                    Partnered with: {m.partnerName}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                    <span className={`self-start sm:self-auto px-2.5 py-0.5 rounded-full text-xs font-medium uppercase ${
                                        m.result === 'won' ? 'bg-green-500/10 text-green-400' :
                                        m.result === 'lost' ? 'bg-red-500/10 text-red-400' :
                                        'bg-yellow-500/10 text-yellow-400'
                                    }`}>
                                        {m.result}
                                    </span>
                                </div>
                            ))}
                        </div>
                    );
                })()}
            </Card>
        </div>
    );
}
