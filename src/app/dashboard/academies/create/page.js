'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Save } from 'lucide-react';
import Link from 'next/link';
import Loader from '@/components/ui/Loader';
import api from '@/lib/axios';
import { toSlug } from '@/lib/routes';

export default function CreateAcademyPage() {
    const router = useRouter();
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState(null);
    const [fieldErrors, setFieldErrors] = useState({});
    const [isSlugManual, setIsSlugManual] = useState(false);
    
    // Basic form state
    const [formData, setFormData] = useState({
        name: '',
        slug: '',
        description: '',
        contactEmail: '',
        contactPhone: '',
        website: '',
        mapLink: '',
        city: '',
        sports: ['Badminton'],
        numberOfCourts: 2
    });

    const handleChange = (e) => {
        const { name, value } = e.target;
        if (name === 'name') {
            setFormData(prev => ({
                ...prev,
                name: value,
                slug: isSlugManual ? prev.slug : toSlug(value)
            }));
            if (fieldErrors.name || (!isSlugManual && fieldErrors.slug)) {
                setFieldErrors(prev => ({ ...prev, name: '', slug: !isSlugManual ? '' : prev.slug }));
            }
            return;
        }
        if (name === 'slug') {
            setIsSlugManual(true);
            setFormData(prev => ({
                ...prev,
                slug: value.toLowerCase().replace(/[^a-z0-9-]/g, '')
            }));
            if (fieldErrors.slug) setFieldErrors(prev => ({ ...prev, slug: '' }));
            return;
        }
        setFormData(prev => ({ ...prev, [name]: value }));
        if (fieldErrors[name]) setFieldErrors(prev => ({ ...prev, [name]: '' }));
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (loading) return;
        setError(null);

        const errs = {};
        if (!formData.name.trim()) {
            errs.name = 'Academy name is required.';
        }
        if (!formData.slug.trim()) {
            errs.slug = 'Academy URL slug is required.';
        } else if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(formData.slug.trim())) {
            errs.slug = 'Use lowercase letters, numbers, and hyphens only (e.g. elite-sports-academy).';
        }
        if (formData.contactEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.contactEmail.trim())) {
            errs.contactEmail = 'Please enter a valid contact email address.';
        }
        if (formData.website.trim() && !/^https?:\/\/.+/i.test(formData.website.trim())) {
            errs.website = 'Website must start with http:// or https://';
        }
        if (formData.mapLink.trim() && !/^https?:\/\/.+/i.test(formData.mapLink.trim())) {
            errs.mapLink = 'Map location link must start with http:// or https://';
        }
        setFieldErrors(errs);
        if (Object.keys(errs).length > 0) return;

        setLoading(true);

        try {
            // Construct payload matching Academy model
            const payload = {
                ...formData,
                name: formData.name.trim(),
                slug: formData.slug.trim(),
                numberOfCourts: Math.max(1, Math.min(50, Math.floor(Number(formData.numberOfCourts) || 2))),
                location: {
                    city: formData.city
                }
            };

            const res = await api.post('/academies', payload);
            const data = res.data;

            if (data.success) {
                router.push('/dashboard/academies');
                router.refresh();
            } else {
                setError(data.error || 'Failed to create academy');
            }
        } catch (err) {
            setError(err.response?.data?.error || 'An error occurred. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="max-w-3xl mx-auto space-y-6">
            <div className="flex items-center gap-3">
                 <Link href="/dashboard/academies" className="p-2 hover:bg-white/5 rounded-full transition text-text-muted hover:text-white flex-shrink-0">
                    <ArrowLeft className="w-5 h-5" />
                 </Link>
                 <h1 className="text-xl sm:text-2xl font-bold text-white truncate">Create New Academy</h1>
            </div>

            <div className="bg-surface rounded-xl border border-white/5 p-6">
                {error && (
                    <div className="mb-6 p-4 bg-red-500/10 border border-red-500/20 text-red-500 rounded-lg text-sm">
                        {error}
                    </div>
                )}
                
                <form onSubmit={handleSubmit} className="space-y-6" noValidate>
                    <div className="space-y-4">
                        <h2 className="text-lg font-semibold text-white border-b border-white/5 pb-2">Basic Details</h2>
                        
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">Academy Name *</label>
                            <input
                                type="text"
                                name="name"
                                required
                                value={formData.name}
                                onChange={handleChange}
                                className={`w-full bg-background border rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 ${
                                    fieldErrors.name
                                        ? 'border-red-500 focus:ring-red-500/40'
                                        : 'border-white/10 focus:ring-primary/50'
                                }`}
                                placeholder="e.g. Elite Sports Academy"
                            />
                            {fieldErrors.name && (
                                <p className="mt-1 text-xs text-red-400">{fieldErrors.name}</p>
                            )}
                        </div>

                        <div>
                            <div className="flex items-center justify-between mb-1">
                                <label className="block text-sm font-medium text-text-muted">Academy URL Slug *</label>
                                {isSlugManual && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setIsSlugManual(false);
                                            setFormData(prev => ({ ...prev, slug: toSlug(prev.name) }));
                                            setFieldErrors(prev => ({ ...prev, slug: '' }));
                                        }}
                                        className="text-xs text-primary hover:underline"
                                    >
                                        Reset from name
                                    </button>
                                )}
                            </div>
                            <input
                                type="text"
                                name="slug"
                                required
                                value={formData.slug}
                                onChange={handleChange}
                                className={`w-full bg-background border rounded-lg px-4 py-2 font-mono text-sm text-white focus:outline-none focus:ring-2 ${
                                    fieldErrors.slug
                                        ? 'border-red-500 focus:ring-red-500/40'
                                        : 'border-white/10 focus:ring-primary/50'
                                }`}
                                placeholder="e.g. elite-sports-academy"
                            />
                            {fieldErrors.slug && (
                                <p className="mt-1 text-xs text-red-400">{fieldErrors.slug}</p>
                            )}
                            <p className="text-xs text-text-muted mt-1.5">
                                Portal URL:{' '}
                                <span className="font-mono text-primary">
                                    /{formData.slug || 'academy-slug'}/dashboard
                                </span>
                            </p>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">Description</label>
                            <textarea
                                name="description"
                                rows="3"
                                value={formData.description}
                                onChange={handleChange}
                                className="w-full bg-background border border-white/10 rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-primary/50"
                                placeholder="Tell us about your academy..."
                            ></textarea>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">
                                Number of Playing Courts
                            </label>
                            <div className="flex flex-wrap items-center gap-3">
                                <input
                                    type="number"
                                    name="numberOfCourts"
                                    min={1}
                                    max={50}
                                    value={formData.numberOfCourts}
                                    onChange={handleChange}
                                    className="w-28 bg-background border border-white/10 rounded-lg px-4 py-2 text-white font-semibold focus:outline-none focus:ring-2 focus:ring-primary/50"
                                />
                                <div className="flex flex-wrap items-center gap-1.5">
                                    {[2, 3, 4, 6, 8].map((count) => (
                                        <button
                                            key={count}
                                            type="button"
                                            onClick={() => setFormData((prev) => ({ ...prev, numberOfCourts: count }))}
                                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                                                Number(formData.numberOfCourts) === count
                                                    ? 'bg-primary text-[#171717] border-primary'
                                                    : 'bg-background text-text-muted border-white/10 hover:text-white'
                                            }`}
                                        >
                                            {count} Courts
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <p className="text-xs text-text-muted mt-1.5">
                                Tournament matches will be allocated across Court 1 to Court {Math.max(1, Number(formData.numberOfCourts) || 1)}.
                            </p>
                        </div>
                    </div>

                    <div className="space-y-4">
                        <h2 className="text-lg font-semibold text-white border-b border-white/5 pb-2">Contact & Location</h2>
                        
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-text-muted mb-1">Contact Email</label>
                                <input
                                    type="email"
                                    name="contactEmail"
                                    value={formData.contactEmail}
                                    onChange={handleChange}
                                    className={`w-full bg-background border rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 ${
                                        fieldErrors.contactEmail
                                            ? 'border-red-500 focus:ring-red-500/40'
                                            : 'border-white/10 focus:ring-primary/50'
                                    }`}
                                />
                                {fieldErrors.contactEmail && (
                                    <p className="mt-1 text-xs text-red-400">{fieldErrors.contactEmail}</p>
                                )}
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-text-muted mb-1">Phone Number</label>
                                <input
                                    type="tel"
                                    name="contactPhone"
                                    value={formData.contactPhone}
                                    onChange={handleChange}
                                    className="w-full bg-background border border-white/10 rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-primary/50"
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                             <div>
                                <label className="block text-sm font-medium text-text-muted mb-1">City/Location</label>
                                <input
                                    type="text"
                                    name="city"
                                    value={formData.city}
                                    onChange={handleChange}
                                    className="w-full bg-background border border-white/10 rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-primary/50"
                                    placeholder="e.g. New York, NY"
                                />
                            </div>
                             <div>
                                <label className="block text-sm font-medium text-text-muted mb-1">Website</label>
                                <input
                                    type="url"
                                    name="website"
                                    value={formData.website}
                                    onChange={handleChange}
                                    className={`w-full bg-background border rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 ${
                                        fieldErrors.website
                                            ? 'border-red-500 focus:ring-red-500/40'
                                            : 'border-white/10 focus:ring-primary/50'
                                    }`}
                                    placeholder="https://..."
                                />
                                {fieldErrors.website && (
                                    <p className="mt-1 text-xs text-red-400">{fieldErrors.website}</p>
                                )}
                            </div>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">
                                Google Maps / Location Link <span className="text-xs opacity-70">(Optional)</span>
                            </label>
                            <input
                                type="url"
                                name="mapLink"
                                value={formData.mapLink}
                                onChange={handleChange}
                                className={`w-full bg-background border rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 ${
                                    fieldErrors.mapLink
                                        ? 'border-red-500 focus:ring-red-500/40'
                                        : 'border-white/10 focus:ring-primary/50'
                                }`}
                                placeholder="https://maps.app.goo.gl/... or https://maps.google.com/..."
                            />
                            {fieldErrors.mapLink && (
                                <p className="mt-1 text-xs text-red-400">{fieldErrors.mapLink}</p>
                            )}
                            <p className="text-xs text-text-muted mt-1">
                                Paste your Google Maps share link so players can easily navigate to your academy.
                            </p>
                        </div>
                    </div>

{/* Sports selection removed as per requirement - defaulting to Badminton */}

                    <div className="pt-6 flex flex-col sm:flex-row justify-end gap-3 border-t border-white/5">
                        <Link 
                            href="/dashboard/academies"
                            className="w-full sm:w-auto text-center px-6 py-2.5 rounded-lg font-bold text-text-muted hover:text-white hover:bg-white/5 transition border border-white/5 sm:border-transparent"
                        >
                            Cancel
                        </Link>
                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full sm:w-auto bg-blue-600 hover:bg-blue-500 text-white px-8 py-2.5 rounded-lg font-bold transition flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-blue-600/20"
                        >
                            {loading ? <Loader size="small" /> : <Save className="w-4 h-4" />}
                            Create Academy
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
