"use client";

import React from 'react';
import { useParams, useRouter } from 'next/navigation';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import DatePicker from '@/components/ui/DatePicker';
import useAuthStore from '@/store/useAuthStore';
import useTournamentStore from '@/store/useTournamentStore';
import { popup } from '@/store/usePopupStore';
import { BADMINTON_AGE_CATEGORIES, isAgeRestrictedCategory } from '@/lib/tournamentAge';
import { DEFAULT_TOURNAMENT_TERMS } from '@/lib/tournamentTerms';

export default function TournamentSettingsPage() {
    const params = useParams();
    const router = useRouter();
    const { user } = useAuthStore();
    const { deleteTournament } = useTournamentStore();
    const [showDeleteModal, setShowDeleteModal] = React.useState(false);
    const [deleting, setDeleting] = React.useState(false);

    const handleDeleteClick = () => {
        setShowDeleteModal(true);
    };

    const confirmDelete = async () => {
        if (deleting) return;
        setDeleting(true);
        try {
            await deleteTournament(params.id);
            await popup.success('Tournament deleted successfully.', 'Tournament Deleted');
            router.push('/dashboard');
        } catch (error) {
            console.error("Failed to delete tournament", error);
            popup.error(error.response?.data?.message || 'Failed to delete tournament');
            setShowDeleteModal(false);
        } finally {
            setDeleting(false);
        }
    };

    const canManage = user?.role === 'owner' || user?.role === 'admin';

    if (!canManage) {
        return <div className="text-center text-text-muted py-10">You do not have permission to view this page.</div>;
    }

    return (
        <div className="space-y-6">
             <div>
                <h2 className="text-2xl font-bold text-white mb-2">Settings</h2>
                <p className="text-text-muted">Manage tournament configuration</p>
            </div>

            <UpdateTournamentForm tournamentId={params.id} />

            <Card className="p-6 border-red-500/20 bg-red-500/5">
                <h3 className="text-lg font-bold text-red-500 mb-2">Danger Zone</h3>
                <p className="text-text-muted mb-4 text-sm">
                    Deleting a tournament is permanent and cannot be undone. All matches, participants, and stats associated with this tournament will be removed.
                </p>
                <Button variant="danger" onClick={handleDeleteClick}>
                    Delete Tournament
                </Button>
            </Card>

            {/* Custom Delete Confirmation Modal */}
            {showDeleteModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
                    <Card className="w-full max-w-md p-6 border-red-500/30">
                        <h3 className="text-xl font-bold text-white mb-4">Delete Tournament?</h3>
                        <p className="text-text-muted mb-6">
                            Are you sure you want to delete this tournament? This action cannot be undone.
                        </p>
                        <div className="flex justify-end gap-3">
                            <Button variant="secondary" onClick={() => setShowDeleteModal(false)}>
                                Cancel
                            </Button>
                            <Button variant="danger" onClick={confirmDelete} disabled={deleting}>
                                {deleting ? 'Deleting...' : 'Yes, Delete'}
                            </Button>
                        </div>
                    </Card>
                </div>
            )}
        </div>
    );
}

const badmintonTournamentTypes = [
  "Knockout Tournament (Single Elimination)",
  "League Tournament (Round Robin)",
  "Knockout-Cum-League Tournament",
  "League-Cum-Knockout Tournament",
  "Challenge Tournament",
  "Swiss League System",
  "Consolation Tournament"
];

const eligibilityCategories = [
  "Open",
  "Beginner",
  "Non-Medalist",
  "Beginner & Non-Medalist",
  "Intermediate",
  "Medalist",
  "Advanced / Pro"
];

const TIME_SLOTS = Array.from({ length: 37 }, (_, idx) => {
  const totalMins = 5 * 60 + idx * 30;
  const h24 = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  const value = `${String(h24).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return { value, label: `${h12}:${String(m).padStart(2, '0')} ${period}` };
});

function UpdateTournamentForm({ tournamentId }) {
    const { getTournament, activeTournament, updateTournament, isLoading } = useTournamentStore();
    const [formData, setFormData] = React.useState({
        title: '',
        format: '',
        ageCategory: 'Open Age',
        ageCutoffDate: '',
        eligibilityCategory: 'Open',
        registrationScope: 'open',
        allowedCity: '',
        startDate: '',
        startTime: '',
        endTime: '',
        maxParticipants: 16,
        entryFee: 0,
        termsAndConditions: ''
    });
    const [message, setMessage] = React.useState({ text: '', isError: false });

    React.useEffect(() => {
        if (!activeTournament) {
            getTournament(tournamentId);
        } else {
            setFormData({
                title: activeTournament.title || activeTournament.name || '',
                format: activeTournament.format || 'Knockout Tournament (Single Elimination)',
                ageCategory: activeTournament.ageCategory || 'Open Age',
                ageCutoffDate: activeTournament.ageCutoffDate
                    ? new Date(activeTournament.ageCutoffDate).toISOString().split('T')[0]
                    : '',
                eligibilityCategory: activeTournament.eligibilityCategory || 'Open',
                registrationScope: activeTournament.registrationScope || 'open',
                allowedCity: activeTournament.allowedCity || '',
                startDate: activeTournament.startDate || '',
                startTime: activeTournament.startTime || '',
                endTime: activeTournament.endTime || '',
                maxParticipants: activeTournament.maxParticipants || 16,
                entryFee: activeTournament.entryFee ?? 0,
                termsAndConditions: activeTournament.termsAndConditions || ''
            });
        }
    }, [activeTournament, tournamentId, getTournament]);

    const parsedEntryFee = formData.entryFee === '' ? 0 : Number(formData.entryFee);
    const timeRangeValid = !formData.startTime || !formData.endTime || formData.endTime > formData.startTime;
    const isValid =
        formData.title.trim().length > 0 &&
        Boolean(formData.format) &&
        Number(formData.maxParticipants) >= 2 &&
        !Number.isNaN(parsedEntryFee) &&
        parsedEntryFee >= 0 &&
        timeRangeValid &&
        (formData.registrationScope !== 'city' || formData.allowedCity.trim().length > 0);

    const handleUpdate = async () => {
        if (!isValid || isLoading) return;
        try {
            await updateTournament(tournamentId, {
                ...formData,
                title: formData.title.trim(),
                ageCutoffDate: isAgeRestrictedCategory(formData.ageCategory) && formData.ageCutoffDate ? formData.ageCutoffDate : null,
                allowedCity: formData.registrationScope === 'city' ? formData.allowedCity.trim() : '',
                maxParticipants: Number(formData.maxParticipants),
                entryFee: parsedEntryFee,
                termsAndConditions: (formData.termsAndConditions || '').trim()
            });
            setMessage({ text: 'Settings updated successfully.', isError: false });
            setTimeout(() => setMessage({ text: '', isError: false }), 3000);
        } catch (error) {
            console.error('Update failed', error);
            setMessage({ text: error.response?.data?.message || 'Failed to update settings', isError: true });
        }
    };

    return (
        <Card className="p-6">
            <h3 className="text-lg font-semibold text-white mb-4">Configuration</h3>
            
            <div className="space-y-4 max-w-2xl">
                <div>
                    <label className="block text-sm font-medium text-text-muted mb-1.5">
                        Tournament Name
                    </label>
                    <input 
                        type="text"
                        value={formData.title}
                        onChange={(e) => setFormData({...formData, title: e.target.value})}
                        className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2.5 text-white focus:ring-2 focus:ring-primary focus:border-transparent outline-none"
                    />
                </div>

                <div>
                  <label className="block text-sm font-medium text-text-muted mb-1.5">
                    Tournament Type
                  </label>
                  <select 
                    value={formData.format}
                    onChange={(e) => setFormData({...formData, format: e.target.value})}
                    className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2.5 text-white focus:ring-2 focus:ring-primary focus:border-transparent outline-none"
                  >
                      {badmintonTournamentTypes.map(type => (
                        <option key={type} value={type}>{type}</option>
                      ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-text-muted mb-1.5">
                      Age Category
                    </label>
                    <select
                      value={formData.ageCategory}
                      onChange={(e) => setFormData({
                        ...formData,
                        ageCategory: e.target.value,
                        ageCutoffDate: isAgeRestrictedCategory(e.target.value) ? formData.ageCutoffDate : ''
                      })}
                      className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2.5 text-white focus:ring-2 focus:ring-primary focus:border-transparent outline-none"
                    >
                      {BADMINTON_AGE_CATEGORIES.map((cat) => (
                        <option key={cat.value} value={cat.value}>{cat.label}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-text-muted mb-1.5">
                      Player Level
                    </label>
                    <select
                      value={formData.eligibilityCategory}
                      onChange={(e) => setFormData({ ...formData, eligibilityCategory: e.target.value })}
                      className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2.5 text-white focus:ring-2 focus:ring-primary focus:border-transparent outline-none"
                    >
                      {eligibilityCategories.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat === 'Open' ? 'Open Tournament (All Levels)' : cat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {isAgeRestrictedCategory(formData.ageCategory) && (
                  <div>
                    <label className="block text-sm font-medium text-text-muted mb-1.5">
                      Age Cutoff Date (Optional)
                    </label>
                    <DatePicker
                      value={formData.ageCutoffDate}
                      onChange={(e) => setFormData({ ...formData, ageCutoffDate: e.target.value })}
                      placeholder="Select cutoff date"
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-text-muted mb-1.5">
                      Registration Access
                    </label>
                    <select
                      value={formData.registrationScope}
                      onChange={(e) => setFormData({
                        ...formData,
                        registrationScope: e.target.value,
                        allowedCity: e.target.value === 'city' ? formData.allowedCity : ''
                      })}
                      className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2.5 text-white focus:ring-2 focus:ring-primary focus:border-transparent outline-none"
                    >
                      <option value="open">Open to All</option>
                      <option value="city">City-Based</option>
                      <option value="internal">Internal (Members Only)</option>
                    </select>
                  </div>

                  {formData.registrationScope === 'city' && (
                    <div>
                      <label className="block text-sm font-medium text-text-muted mb-1.5">
                        Allowed City *
                      </label>
                      <input
                        type="text"
                        value={formData.allowedCity}
                        onChange={(e) => setFormData({ ...formData, allowedCity: e.target.value })}
                        placeholder="e.g. Bengaluru"
                        className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2.5 text-white focus:ring-2 focus:ring-primary focus:border-transparent outline-none"
                      />
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                        <label className="block text-sm font-medium text-text-muted mb-1.5">
                            Start Date
                        </label>
                        <DatePicker
                            value={formData.startDate ? new Date(formData.startDate).toISOString().split('T')[0] : ''}
                            onChange={(e) => setFormData({...formData, startDate: e.target.value})}
                            placeholder="Select start date"
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-text-muted mb-1.5">
                            Start Time
                        </label>
                        <select
                            value={formData.startTime}
                            onChange={(e) => setFormData({ ...formData, startTime: e.target.value, endTime: e.target.value ? formData.endTime : '' })}
                            className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2.5 text-sm text-white focus:ring-2 focus:ring-primary focus:border-transparent outline-none"
                        >
                            <option value="">All Day</option>
                            {TIME_SLOTS.map((slot) => (
                                <option key={slot.value} value={slot.value}>{slot.label}</option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-text-muted mb-1.5">
                            End Time
                        </label>
                        <select
                            value={formData.endTime}
                            onChange={(e) => setFormData({ ...formData, endTime: e.target.value })}
                            disabled={!formData.startTime}
                            className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2.5 text-sm text-white focus:ring-2 focus:ring-primary focus:border-transparent outline-none disabled:opacity-50"
                        >
                            <option value="">Default (+3 hrs)</option>
                            {TIME_SLOTS.map((slot) => (
                                <option key={slot.value} value={slot.value}>{slot.label}</option>
                            ))}
                        </select>
                        {!timeRangeValid && (
                            <p className="mt-1 text-xs text-red-400">End time must be after start time.</p>
                        )}
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                     <div>
                        <label className="block text-sm font-medium text-text-muted mb-1.5">
                            Max Participants
                        </label>
                        <input 
                            type="number"
                            min={2}
                            value={formData.maxParticipants}
                            onChange={(e) => setFormData({...formData, maxParticipants: e.target.value})}
                            className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2.5 text-white focus:ring-2 focus:ring-primary focus:border-transparent outline-none"
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-text-muted mb-1.5">
                            Entry Fee (₹)
                        </label>
                        <input
                            type="number"
                            min={0}
                            step="1"
                            value={formData.entryFee}
                            onChange={(e) => setFormData({ ...formData, entryFee: e.target.value })}
                            placeholder="0 (Free)"
                            className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2.5 text-white focus:ring-2 focus:ring-primary focus:border-transparent outline-none"
                        />
                    </div>
                </div>

                <div className="space-y-2 pt-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <label className="block text-sm font-medium text-text-muted">
                            Terms &amp; Conditions (T&amp;C)
                        </label>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => setFormData({ ...formData, termsAndConditions: DEFAULT_TOURNAMENT_TERMS })}
                                className="px-2.5 py-1 rounded-md text-xs font-medium bg-primary/15 text-primary border border-primary/30 hover:bg-primary/25 transition-colors cursor-pointer"
                            >
                                Use Default T&amp;C
                            </button>
                            {formData.termsAndConditions?.trim().length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setFormData({ ...formData, termsAndConditions: '' })}
                                    className="px-2.5 py-1 rounded-md text-xs font-medium bg-white/5 text-text-muted border border-white/10 hover:text-white hover:border-white/20 transition-colors cursor-pointer"
                                >
                                    Clear
                                </button>
                            )}
                        </div>
                    </div>
                    <textarea
                        rows={6}
                        value={formData.termsAndConditions}
                        onChange={(e) => setFormData({ ...formData, termsAndConditions: e.target.value })}
                        placeholder="Add tournament terms and conditions, or click 'Use Default T&C'..."
                        className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-3 text-sm text-white focus:ring-2 focus:ring-primary focus:border-transparent outline-none resize-y leading-relaxed"
                    />
                </div>

                <div className="flex items-center gap-4 pt-4">
                    <Button onClick={handleUpdate} disabled={isLoading || !isValid}>
                        {isLoading ? 'Saving...' : 'Save Changes'}
                    </Button>
                    {message.text && (
                        <span className={`text-sm ${message.isError ? 'text-red-400' : 'text-green-400'}`}>
                            {message.text}
                        </span>
                    )}
                </div>
            </div>
        </Card>
    );
}
