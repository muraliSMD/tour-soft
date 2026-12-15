"use client";

import React, { useEffect, useState } from 'react';
import { Save, CheckCircle, AlertCircle, Trophy, Award } from 'lucide-react';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Loader from '@/components/ui/Loader';
import api from '@/lib/axios';

const SPORTS_OPTIONS = ['Badminton', 'Tennis', 'Table Tennis', 'Pickleball', 'Squash'];

export default function MyPlayerProfilePage() {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [academies, setAcademies] = useState([]);
    const [recentMatches, setRecentMatches] = useState([]);
    const [message, setMessage] = useState(null);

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
        city: '',
        state: '',
        country: 'India',
        matchesPlayed: 0,
        matchesWon: 0,
        matchesLost: 0,
        winRate: 0,
        tournamentsPlayed: 0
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

                if (p) {
                    setForm({
                        name: p.name || '',
                        email: p.email || '',
                        phone: p.phone || '',
                        bio: p.bio || '',
                        sports: p.sports?.length ? p.sports : ['Badminton'],
                        skillLevel: p.skillLevel || 'Intermediate',
                        playingHand: p.playingHand || 'Right',
                        preferredCategory: p.preferredCategory || 'Singles',
                        academyId: p.academy?._id || '',
                        city: p.city || '',
                        state: p.state || '',
                        country: p.country || 'India',
                        matchesPlayed: p.matchesPlayed || 0,
                        matchesWon: p.matchesWon || 0,
                        matchesLost: p.matchesLost || 0,
                        winRate: p.winRate || 0,
                        tournamentsPlayed: p.tournamentsPlayed || 0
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

    const toggleSport = (sport) => {
        setForm((prev) => {
            const exists = prev.sports.includes(sport);
            if (exists && prev.sports.length === 1) return prev; // Keep at least one sport
            return {
                ...prev,
                sports: exists ? prev.sports.filter(s => s !== sport) : [...prev.sports, sport]
            };
        });
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setSaving(true);
        setMessage(null);
        try {
            await api.put('/players/me', {
                name: form.name,
                phone: form.phone,
                bio: form.bio,
                sports: form.sports,
                skillLevel: form.skillLevel,
                playingHand: form.playingHand,
                preferredCategory: form.preferredCategory,
                academyId: form.academyId,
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

            {/* Stats Summary */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                <Card className="p-4 text-center">
                    <div className="text-xs text-text-muted uppercase">Played</div>
                    <div className="text-2xl font-bold text-white mt-1">{form.matchesPlayed}</div>
                </Card>
                <Card className="p-4 text-center">
                    <div className="text-xs text-text-muted uppercase">Won</div>
                    <div className="text-2xl font-bold text-green-400 mt-1">{form.matchesWon}</div>
                </Card>
                <Card className="p-4 text-center">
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

                <form onSubmit={handleSubmit} className="space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">Full Name</label>
                            <input
                                type="text"
                                value={form.name}
                                onChange={(e) => setForm({ ...form, name: e.target.value })}
                                className="w-full bg-background border border-white/10 rounded-lg px-3.5 py-2 text-white focus:outline-none focus:border-primary/50"
                                required
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">Home Academy</label>
                            <select
                                value={form.academyId}
                                onChange={(e) => setForm({ ...form, academyId: e.target.value })}
                                className="w-full bg-background border border-white/10 rounded-lg px-3.5 py-2 text-white focus:outline-none focus:border-primary/50"
                            >
                                <option value="">Independent (No Academy)</option>
                                {academies.map((a) => (
                                    <option key={a._id} value={a._id}>{a.name}</option>
                                ))}
                            </select>
                        </div>
                    </div>

                    {/* Sports Multi-Select */}
                    <div>
                        <label className="block text-sm font-medium text-text-muted mb-2">Sports Played</label>
                        <div className="flex flex-wrap gap-2">
                            {SPORTS_OPTIONS.map((sport) => {
                                const active = form.sports.includes(sport);
                                return (
                                    <button
                                        key={sport}
                                        type="button"
                                        onClick={() => toggleSport(sport)}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                                            active
                                                ? 'bg-primary/20 border-primary text-white'
                                                : 'bg-background border-white/10 text-text-muted hover:text-white'
                                        }`}
                                    >
                                        {sport}
                                    </button>
                                );
                            })}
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
                            disabled={saving || !form.name.trim() || !form.sports?.length}
                            className="w-full sm:w-auto justify-center flex items-center gap-2"
                        >
                            <Save size={16} />
                            {saving ? 'Saving...' : 'Save Player Profile'}
                        </Button>
                    </div>
                </form>
            </Card>

            {/* Recent Matches */}
            <Card className="p-5 sm:p-6">
                <div className="flex items-center gap-2 mb-4">
                    <Trophy size={18} className="text-primary" />
                    <h2 className="text-lg font-semibold text-white">Recent Matches</h2>
                </div>
                {recentMatches.length === 0 ? (
                    <p className="text-sm text-text-muted">No match history yet. Join a tournament to start tracking matches!</p>
                ) : (
                    <div className="space-y-3">
                        {recentMatches.map((m) => (
                            <div key={m._id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-lg bg-background border border-white/5">
                                <div>
                                    <div className="text-sm font-medium text-white">
                                        {m.team1?.name} <span className="text-primary font-bold">{m.team1?.score}</span>
                                        {' - '}
                                        <span className="text-primary font-bold">{m.team2?.score}</span> {m.team2?.name}
                                    </div>
                                    <div className="text-xs text-text-muted">{m.tournament?.title || 'Tournament'}</div>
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
                )}
            </Card>
        </div>
    );
}
