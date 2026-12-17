"use client";

import React, { useState, useEffect } from 'react';
import Card from '@/components/ui/Card';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import { useRouter, useSearchParams } from 'next/navigation';
import useTournamentStore from '@/store/useTournamentStore';
import useAuthStore from '@/store/useAuthStore';
import Loader from '@/components/ui/Loader';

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
      startDate: '',
      maxParticipants: 16,
      selectedAcademy: preSelectedAcademyId || ''
  });

  const [fieldErrors, setFieldErrors] = useState({});

  const { title, game, format, event, startDate, maxParticipants, selectedAcademy } = formData;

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
      const parsedMax = Number(maxParticipants);
      if (!maxParticipants || Number.isNaN(parsedMax) || parsedMax < 2) {
          errs.maxParticipants = 'Max teams must be at least 2.';
      }
      setFieldErrors(errs);
      if (Object.keys(errs).length > 0) return;

      const payload = { 
          title: title.trim(), game, format, event, startDate, maxParticipants: parsedMax,
          academy: effectiveAcademy || undefined
      };

      const newTournament = await createTournament(payload);
      
      if (newTournament) {
          router.push(`/dashboard/tournaments/${newTournament._id}`);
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
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <Input 
                    label="Start Date" 
                    name="startDate"
                    value={startDate}
                    onChange={onChange}
                    type="date" 
                />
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
