"use client";

import React, { useState, useEffect } from 'react';
import Card from '@/components/ui/Card';
import Input from '@/components/ui/Input';
import DatePicker from '@/components/ui/DatePicker';
import Button from '@/components/ui/Button';
import { useRouter, useSearchParams } from 'next/navigation';
import useTournamentStore from '@/store/useTournamentStore';
import useAuthStore from '@/store/useAuthStore';
import Loader from '@/components/ui/Loader';
import { BADMINTON_AGE_CATEGORIES, isAgeRestrictedCategory } from '@/lib/tournamentAge';
import { DEFAULT_TOURNAMENT_TERMS } from '@/lib/tournamentTerms';

const sports = [
  "Badminton"
];

const badmintonEvents = [
  "Men's Singles",
  "Women's Singles",
  "Men's Doubles",
  "Women's Doubles",
  "Mixed Doubles",
  "Jumbled Doubles"
];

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

const registrationScopes = [
  {
    value: 'open',
    label: 'Open to All',
    desc: 'Players from any city or academy can register'
  },
  {
    value: 'city',
    label: 'City-Based',
    desc: 'Only players from the specified city can register'
  },
  {
    value: 'internal',
    label: 'Internal (Members Only)',
    desc: 'Only active members of this academy can register'
  }
];

const TIME_SLOTS = Array.from({ length: 37 }, (_, idx) => {
  const totalMins = 5 * 60 + idx * 30; // 05:00 to 23:00
  const h24 = Math.floor(totalMins / 60);
  const m = totalMins % 60;
  const value = `${String(h24).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return { value, label: `${h12}:${String(m).padStart(2, '0')} ${period}` };
});

export default function CreateTournamentPage() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const preSelectedAcademyId = searchParams.get('academy');
  const { user } = useAuthStore();

  const { createTournament, isLoading, isError, message } = useTournamentStore();

  const [formData, setFormData] = useState({
      title: '',
      game: 'Badminton',
      format: 'Knockout Tournament (Single Elimination)',
      event: '', // For badminton events
      ageCategory: 'Open Age',
      ageCutoffDate: '',
      eligibilityCategory: 'Open',
      registrationScope: 'open',
      allowedCity: '',
      startDate: '',
      startTime: '09:00',
      endTime: '18:00',
      maxParticipants: 16,
      entryFee: '',
      termsAndConditions: DEFAULT_TOURNAMENT_TERMS,
      selectedAcademy: preSelectedAcademyId || ''
  });

  const [fieldErrors, setFieldErrors] = useState({});

  const {
      title,
      game,
      format,
      event,
      ageCategory,
      ageCutoffDate,
      eligibilityCategory,
      registrationScope,
      allowedCity,
      startDate,
      startTime,
      endTime,
      maxParticipants,
      entryFee,
      termsAndConditions,
      selectedAcademy
  } = formData;

  // Get academies from user profile
  const userAcademies = user?.associatedAcademies || [];
  // Also include academies where user is owner (if not in associated list for some reason, though they should be)
  // For simplicity, we rely on associatedAcademies being distinct. 
  // If user is platform owner, they might want to fetch ALL academies. 
  // For now, let's stick to associated ones + owned.
  
  // If user is platform owner, we might need to fetch all academies API if we want them to be able to create for ANY academy.
  // But usually Owner operates via the Academy Dashboard context.
  
  // Filter for unique academies just in case
  const availableAcademies = userAcademies;

  // Derive effective academy without triggering setState in an effect
  const effectiveAcademy = selectedAcademy || (
      availableAcademies.length === 1
          ? (availableAcademies[0].academy?._id || availableAcademies[0].academy)
          : ''
  );

  const onChange = (e) => {
      const { name, value } = e.target;
      setFormData((prevState) => ({
          ...prevState,
          [name]: value,
      }));
      if (fieldErrors[name]) {
          setFieldErrors((prev) => ({ ...prev, [name]: '' }));
      }
  };

  const onSubmit = async (e) => {
      e.preventDefault();
      if (isLoading) return;

      const errs = {};
      if (!title.trim()) errs.title = 'Tournament name is required.';
      if (game === 'Badminton' && !event) errs.event = 'Please select a badminton event.';
      if (!format) errs.format = 'Please select a tournament type.';
      if (registrationScope === 'city' && !allowedCity.trim()) {
          errs.allowedCity = 'Please enter the city allowed to register for this tournament.';
      }
      const parsedMax = Number(maxParticipants);
      if (!maxParticipants || Number.isNaN(parsedMax) || parsedMax < 2) {
          errs.maxParticipants = 'Max teams must be at least 2.';
      }
      const parsedEntryFee = entryFee === '' ? 0 : Number(entryFee);
      if (Number.isNaN(parsedEntryFee) || parsedEntryFee < 0) {
          errs.entryFee = 'Entry fee must be 0 or a positive amount.';
      }
      if (startTime && endTime && endTime <= startTime) {
          errs.endTime = 'End time must be after start time.';
      }
      setFieldErrors(errs);
      if (Object.keys(errs).length > 0) return;

      const payload = { 
          title: title.trim(),
          game,
          format,
          event,
          ageCategory,
          ageCutoffDate: isAgeRestrictedCategory(ageCategory) && ageCutoffDate ? ageCutoffDate : null,
          eligibilityCategory,
          registrationScope,
          allowedCity: registrationScope === 'city' ? allowedCity.trim() : '',
          startDate,
          startTime,
          endTime,
          maxParticipants: parsedMax,
          entryFee: parsedEntryFee,
          termsAndConditions: termsAndConditions.trim(),
          academy: effectiveAcademy || undefined
      };

      const newTournament = await createTournament(payload);
      
      if (newTournament) {
          router.push(`/dashboard/tournaments/${newTournament.slug || newTournament._id}`);
      }
  };

  return (
    <div className="max-w-3xl mx-auto">
      <div className="mb-8">
        <h1 className="text-xl sm:text-3xl font-bold text-white">Create Tournament</h1>
        <p className="text-text-muted mt-2">Set up your new league or cup event.</p>
        
        {preSelectedAcademyId && (
            <div className="mt-2 inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                Academy Linked
            </div>
        )}
      </div>
      
      {isError && (
          <div className="mb-4 p-3 rounded bg-red-500/10 border border-red-500/20 text-red-500 text-sm">
              {message}
          </div>
      )}

      <Card className="p-8">
        <form className="space-y-8" onSubmit={onSubmit} noValidate>
          {/* Tournament Details */}
          <section className="space-y-4">
            <h2 className="text-xl font-semibold text-white border-b border-white/5 pb-2">Details</h2>
            
            {/* Academy Selector - Show if not pre-selected and user has academies */}
            {!preSelectedAcademyId && userAcademies.length > 0 && (
                 <div>
                    <label className="block text-sm font-medium text-text-muted mb-1.5">Select Academy (Optional)</label>
                    <div className="text-xs text-text-muted mb-2">Assign this tournament to an academy you manage.</div>
                    <select 
                      name="selectedAcademy"
                      value={selectedAcademy}
                      onChange={onChange}
                      className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2.5 text-white focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all placeholder-text-muted/50"
                    >
                      <option value="">-- Personal Tournament (No Academy) --</option>
                      {user?.associatedAcademies?.map((assoc) => (
                           <option key={assoc.academy?._id || assoc.academy} value={assoc.academy?._id || assoc.academy}>
                               {assoc.academyName || 'Academy'} ({assoc.role})
                           </option>
                      ))}
                    </select>
                 </div>
            )}
            
            <Input 
                label="Tournament Name" 
                name="title"
                value={title}
                onChange={onChange}
                placeholder="Ex: Winter Championship 2024" 
                error={fieldErrors.title}
                required
            />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
               <div>
                  <label className="block text-sm font-medium text-text-muted mb-1.5">Game / Sport</label>
                  <select 
                    name="game"
                    value={game}
                    onChange={onChange}
                    className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2.5 text-white focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all placeholder-text-muted/50"
                    required
                    disabled
                  >
                    <option value="Badminton">Badminton</option>
                  </select>
               </div>

            {/* Badminton Event Selection */}
              <div>
                <label className="block text-sm font-medium text-text-muted mb-1.5">Badminton Event</label>
                <select 
                  name="event"
                  value={event}
                  onChange={onChange}
                  className={`w-full bg-surface-highlight border rounded-lg px-4 py-2.5 text-white focus:ring-2 outline-none transition-all placeholder-text-muted/50 ${
                    fieldErrors.event
                      ? 'border-red-500 focus:ring-red-500/40'
                      : 'border-white/10 focus:ring-primary focus:border-transparent'
                  }`}
                  required
                >
                  <option value="" disabled>Select an event</option>
                  {badmintonEvents.map(e => <option key={e} value={e}>{e}</option>)}
                </select>
                {fieldErrors.event && (
                  <p className="mt-1.5 text-xs text-red-400">{fieldErrors.event}</p>
                )}
              </div>
             </div>
             
              {/* Tournament Format */}
              <div>
                   <label className="block text-sm font-medium text-text-muted mb-1.5">
                     Tournament Type
                   </label>
                   <select 
                     name="format"
                     value={format}
                     onChange={onChange}
                     className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2.5 text-white focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all placeholder-text-muted/50"
                   >
                       {badmintonTournamentTypes.map(type => (
                         <option key={type} value={type}>{type}</option>
                       ))}
                   </select>
              </div>

              {/* Age Category & Player Level */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                   <div>
                        <label className="block text-sm font-medium text-text-muted mb-1.5">
                          Age Category (e.g. U-15, U-17)
                        </label>
                        <select
                          name="ageCategory"
                          value={ageCategory}
                          onChange={(e) => {
                            const val = e.target.value;
                            setFormData((prev) => ({
                              ...prev,
                              ageCategory: val,
                              ageCutoffDate: isAgeRestrictedCategory(val) ? prev.ageCutoffDate : ''
                            }));
                          }}
                          className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2.5 text-white focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all"
                        >
                          {BADMINTON_AGE_CATEGORIES.map((cat) => (
                            <option key={cat.value} value={cat.value}>
                              {cat.label}
                            </option>
                          ))}
                        </select>
                   </div>

                   <div>
                        <label className="block text-sm font-medium text-text-muted mb-1.5">
                          Player Level / Eligibility Category
                        </label>
                        <select
                          name="eligibilityCategory"
                          value={eligibilityCategory}
                          onChange={onChange}
                          className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2.5 text-white focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all"
                        >
                          {eligibilityCategories.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat === 'Open' ? 'Open Tournament (All Levels)' : cat}
                            </option>
                          ))}
                        </select>
                   </div>
              </div>

              {isAgeRestrictedCategory(ageCategory) && (
                <div className="p-4 rounded-xl bg-primary/5 border border-primary/25 space-y-2">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
                    <div>
                      <label className="block text-sm font-medium text-text-muted mb-1.5">
                        Age Cutoff Reference Date <span className="text-xs opacity-75">(Optional)</span>
                      </label>
                      <DatePicker
                        name="ageCutoffDate"
                        value={ageCutoffDate}
                        onChange={onChange}
                        placeholder="Select cutoff date"
                      />
                    </div>
                    <p className="text-xs text-text-muted pb-1">
                      Only players eligible for <strong className="text-primary">{ageCategory}</strong> on{' '}
                      {ageCutoffDate ? new Date(ageCutoffDate).toLocaleDateString() : 'the tournament start date'} will be able to register.
                    </p>
                  </div>
                </div>
              )}

              {/* Registration Access Scope */}
              <div className="space-y-3">
                   <label className="block text-sm font-medium text-text-muted">
                     Who Can Register?
                   </label>
                   <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                     {registrationScopes.map((scope) => {
                       const active = registrationScope === scope.value;
                       return (
                         <button
                           key={scope.value}
                           type="button"
                           onClick={() => {
                             setFormData((prev) => ({
                               ...prev,
                               registrationScope: scope.value,
                               allowedCity: scope.value === 'city' ? prev.allowedCity : ''
                             }));
                             if (fieldErrors.allowedCity) {
                               setFieldErrors((prev) => ({ ...prev, allowedCity: '' }));
                             }
                           }}
                           className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer ${
                             active
                               ? 'bg-primary/15 border-primary text-white shadow-sm shadow-primary/20'
                               : 'bg-surface-highlight/60 border-white/10 text-text-muted hover:border-white/25 hover:text-white'
                           }`}
                         >
                           <div className={`text-sm font-bold ${active ? 'text-primary' : 'text-white'}`}>
                             {scope.label}
                           </div>
                           <div className="text-[11px] text-text-muted mt-1 leading-snug">
                             {scope.desc}
                           </div>
                         </button>
                       );
                     })}
                   </div>

                   {registrationScope === 'city' && (
                     <div className="pt-1">
                       <Input
                         label="Allowed City *"
                         name="allowedCity"
                         value={allowedCity}
                         onChange={onChange}
                         placeholder="e.g. Bengaluru, Chennai, Hyderabad"
                         error={fieldErrors.allowedCity}
                         required
                       />
                       <p className="mt-1 text-xs text-text-muted">
                         Only players registering from this city will be allowed to join.
                       </p>
                     </div>
                   )}

                   {registrationScope === 'internal' && (
                     <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs text-amber-300">
                       Internal Tournament: Only active members of this academy will be able to register.
                     </div>
                   )}
              </div>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <DatePicker
                    label="Start Date"
                    name="startDate"
                    value={startDate}
                    onChange={onChange}
                    placeholder="Select start date"
                />
                <div>
                    <label className="block text-sm font-medium text-text-muted mb-1.5">
                        Start Time
                    </label>
                    <select
                        name="startTime"
                        value={startTime}
                        onChange={onChange}
                        className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2.5 text-sm text-white focus:ring-2 focus:ring-primary focus:border-transparent outline-none"
                    >
                        <option value="">All Day (No specific time)</option>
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
                        name="endTime"
                        value={endTime}
                        onChange={onChange}
                        disabled={!startTime}
                        className={`w-full bg-surface-highlight border rounded-lg px-4 py-2.5 text-sm text-white focus:ring-2 outline-none disabled:opacity-50 ${
                            fieldErrors.endTime
                                ? 'border-red-500 focus:ring-red-500/40'
                                : 'border-white/10 focus:ring-primary focus:border-transparent'
                        }`}
                    >
                        <option value="">Default (+3 hrs)</option>
                        {TIME_SLOTS.map((slot) => (
                            <option key={slot.value} value={slot.value}>{slot.label}</option>
                        ))}
                    </select>
                    {fieldErrors.endTime && (
                        <p className="mt-1 text-xs text-red-400">{fieldErrors.endTime}</p>
                    )}
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                 <Input 
                    label="Max Teams" 
                    name="maxParticipants"
                    value={maxParticipants}
                    onChange={onChange}
                    type="number" 
                    min={2}
                    placeholder="16"
                    error={fieldErrors.maxParticipants}
                />
                <div>
                  <Input
                      label="Entry Fee (₹)"
                      name="entryFee"
                      value={entryFee}
                      onChange={onChange}
                      type="number"
                      min={0}
                      step="1"
                      placeholder="0 (Free)"
                      error={fieldErrors.entryFee}
                  />
                  <p className="mt-1 text-xs text-text-muted">Leave blank or 0 for free entry.</p>
                </div>
            </div>

            {/* Terms & Conditions */}
            <div className="space-y-2 pt-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="block text-sm font-medium text-text-muted">
                  Terms &amp; Conditions (T&amp;C)
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setFormData((prev) => ({
                        ...prev,
                        termsAndConditions: DEFAULT_TOURNAMENT_TERMS
                      }))
                    }
                    className="px-2.5 py-1 rounded-md text-xs font-medium bg-primary/15 text-primary border border-primary/30 hover:bg-primary/25 transition-colors cursor-pointer"
                  >
                    Use Default T&amp;C
                  </button>
                  {termsAndConditions.trim().length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        setFormData((prev) => ({
                          ...prev,
                          termsAndConditions: ''
                        }))
                      }
                      className="px-2.5 py-1 rounded-md text-xs font-medium bg-white/5 text-text-muted border border-white/10 hover:text-white hover:border-white/20 transition-colors cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
              <textarea
                name="termsAndConditions"
                rows={6}
                value={termsAndConditions}
                onChange={onChange}
                placeholder="Enter tournament rules, reporting time, refund policy, dress code, etc. Click 'Use Default T&C' to load standard terms."
                className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-3 text-sm text-white focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all placeholder-text-muted/50 resize-y leading-relaxed"
              />
              <p className="text-xs text-text-muted">
                Default terms are pre-filled. You can edit or add your academy&apos;s own rules here — players will see and agree to these during registration.
              </p>
            </div>
          </section>

          <div className="pt-4 flex items-center justify-end gap-4">
             <Button variant="ghost" type="button" onClick={() => router.push('/dashboard/tournaments')}>Cancel</Button>
             <Button type="submit" disabled={isLoading}>
                {isLoading ? <Loader size="small" /> : 'Create Tournament'}
             </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
