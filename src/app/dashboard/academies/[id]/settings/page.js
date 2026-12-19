'use client';

import { useState, useEffect, use } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Save, Loader2, Trash2, Plus } from 'lucide-react';
import Link from 'next/link';
import Loader from '@/components/ui/Loader';
import DeleteConfirmationModal from '@/components/ui/DeleteConfirmationModal';
import useAuthStore from '@/store/useAuthStore';
import api from '@/lib/axios';
import { popup } from '@/store/usePopupStore';


// Helper component for Image Upload
function ImageUploader({ label, value, onChange, onRemove }) {
    const [uploading, setUploading] = useState(false);

    const handleFileChange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setUploading(true);
        const formData = new FormData();
        formData.append('file', file);

        try {
            const res = await api.post('/upload', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            if (res.data.success) {
                onChange(res.data.url);
            } else {
                popup.error(res.data.error || 'Upload failed');
            }
        } catch (err) {
            console.error(err);
            popup.error(err.response?.data?.error || 'Upload failed');
        } finally {
            setUploading(false);
        }
    };

    return (
        <div>
            <label className="block text-sm font-medium text-text-muted mb-1">{label}</label>
            <div className="flex flex-col sm:flex-row items-center gap-4">
                {value ? (
                    <div className="relative group">
                        <img src={value} alt="Preview" className="w-24 h-24 object-cover rounded-lg border border-white/10" />
                        <button 
                            type="button"
                            onClick={onRemove}
                            className="absolute -top-2 -right-2 bg-red-500 text-white p-1 rounded-full opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                        >
                            <Trash2 className="w-3 h-3" />
                        </button>
                    </div>
                ) : (
                    <div className="w-24 h-24 border-2 border-dashed border-white/10 rounded-lg flex items-center justify-center bg-surface-highlight">
                         {uploading ? <Loader2 className="w-6 h-6 animate-spin text-text-muted" /> : <span className="text-xs text-text-muted">No Image</span>}
                    </div>
                )}
                <div className="flex-1 w-full sm:w-auto">
                     <input
                        type="file"
                        accept="image/*"
                        onChange={handleFileChange}
                        className="block w-full text-sm text-text-muted
                          file:mr-4 file:py-2 file:px-4
                          file:rounded-full file:border-0
                          file:text-sm file:font-semibold
                          file:bg-primary file:text-[#171717]
                          hover:file:bg-primary/90
                          w-full sm:max-w-xs
                        "
                        disabled={uploading}
                      />
                      <p className="text-xs text-text-muted mt-1">Supported: JPG, PNG, WEBP</p>
                </div>
            </div>
        </div>
    );
}

export default function AcademySettingsPage({ params }) {
    // Unwrap params using React.use()
    const unwrappedParams = use(params);
    const { id } = unwrappedParams;
    
    const router = useRouter();
    const { user } = useAuthStore();
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState(null);
    const [success, setSuccess] = useState(null);
    const [deleteModalOpen, setDeleteModalOpen] = useState(false);
    
    // Basic form state
    const [formData, setFormData] = useState({
        name: '',
        description: '',
        contactEmail: '',
        contactPhone: '',
        website: '',
        mapLink: '',
        city: '',
        logo: '',
        bannerImage: '',
        gallery: [],
        sports: [],
        numberOfCourts: 2,
        street: '',
        state: '',
        zipcode: ''
    });

    useEffect(() => {
        fetchAcademy();
    }, [id]);

    const fetchAcademy = async () => {
        try {
            const res = await api.get(`/academies/${id}`);
            const data = res.data;
            if (data.success) {
                const a = data.data;
                setFormData({
                    name: a.name || '',
                    description: a.description || '',
                    contactEmail: a.contactEmail || '',
                    contactPhone: a.contactPhone || '',
                    website: a.website || '',
                    mapLink: a.mapLink || '',
                    city: a.location?.city || '',
                    logo: a.logo || '',
                    bannerImage: a.bannerImage || '',
                    gallery: a.gallery || [],
                    sports: a.sports || [],
                    numberOfCourts: a.numberOfCourts || 2,
                    street: a.location?.street || '',
                    state: a.location?.state || '',
                    zipcode: a.location?.zipcode || ''
                });
            } else {
                setError(data.error);
            }
        } catch (err) {
            setError('Failed to load academy');
        } finally {
            setLoading(false);
        }
    };

    const handleChange = (e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
    };



    const isFormValid = formData.name.trim().length > 0 && (formData.sports?.length ?? 0) > 0;

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!isFormValid || saving) return;
        setSaving(true);
        setError(null);
        setSuccess(null);

        try {
            const payload = {
                ...formData,
                name: formData.name.trim(),
                numberOfCourts: Math.max(1, Math.min(50, Math.floor(Number(formData.numberOfCourts) || 2))),
                location: {
                    city: formData.city,
                    street: formData.street,
                    state: formData.state,
                    zipcode: formData.zipcode
                }
            };

            const res = await api.put(`/academies/${id}`, payload);
            const data = res.data;

            if (data.success) {
                setSuccess('Academy updated successfully');
                router.refresh();
            } else {
                setError(data.error || 'Failed to update academy');
            }
        } catch (err) {
            setError(err.response?.data?.error || 'An error occurred. Please try again.');
        } finally {
            setSaving(false);
        }
    };

    if (loading) return <Loader fullScreen text="Loading Academy Settings..." />;

    return (
        <div className="max-w-3xl mx-auto space-y-6">
            <div className="bg-surface rounded-xl border border-white/5 p-6">
                {error && (
                    <div className="mb-6 p-4 bg-red-500/10 border border-red-500/20 text-red-500 rounded-lg text-sm">
                        {error}
                    </div>
                )}
                {success && (
                    <div className="mb-6 p-4 bg-green-500/10 border border-green-500/20 text-green-500 rounded-lg text-sm">
                        {success}
                    </div>
                )}
                
                <form onSubmit={handleSubmit} className="space-y-6">
                    <div className="space-y-4">
                        <h2 className="text-lg font-semibold text-white border-b border-white/5 pb-2">Basic Details</h2>
                        
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">Academy Name</label>
                            <input
                                type="text"
                                name="name"
                                required
                                value={formData.name}
                                onChange={handleChange}
                                className="w-full bg-background border border-white/10 rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-primary/50"
                            />
                        </div>

                        <div>
                            <div className="flex items-center justify-between mb-1">
                                <label className="block text-sm font-medium text-text-muted">Academy Bio / Description</label>
                                <span className="text-xs text-text-muted">{formData.description.length} / 1000</span>
                            </div>
                            <textarea
                                name="description"
                                rows="4"
                                maxLength={1000}
                                value={formData.description}
                                onChange={handleChange}
                                placeholder="Write a short bio about your academy, coaching philosophy, courts, and facilities..."
                                className="w-full bg-background border border-white/10 rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-primary/50"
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
                                Tournament matches are automatically allocated across Court 1 to Court {Math.max(1, Number(formData.numberOfCourts) || 1)} and shown on Live TV.
                            </p>
                        </div>
                    </div>


                    <div className="space-y-6">
                        <h2 className="text-lg font-semibold text-white border-b border-white/5 pb-2">Images & Gallery</h2>
                        
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                             <ImageUploader 
                                label="Academy Logo" 
                                value={formData.logo} 
                                onChange={(url) => setFormData(prev => ({ ...prev, logo: url }))}
                                onRemove={() => setFormData(prev => ({ ...prev, logo: '' }))}
                             />
                             <ImageUploader 
                                label="Banner Image" 
                                value={formData.bannerImage} 
                                onChange={(url) => setFormData(prev => ({ ...prev, bannerImage: url }))}
                                onRemove={() => setFormData(prev => ({ ...prev, bannerImage: '' }))}
                             />
                        </div>

                        {/* Gallery Section */}
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-2">Gallery Photos</label>
                            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
                                {formData.gallery?.map((url, index) => (
                                    <div key={index} className="relative group aspect-square">
                                        <img src={url} alt={`Gallery ${index}`} className="w-full h-full object-cover rounded-lg border border-white/10" />
                                        <button 
                                            type="button"
                                            onClick={() => setFormData(prev => ({ ...prev, gallery: prev.gallery.filter((_, i) => i !== index) }))}
                                            className="absolute top-2 right-2 bg-red-500 text-white p-1.5 rounded-lg opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </div>
                                ))}
                                <div className="aspect-square border-2 border-dashed border-white/10 rounded-lg flex flex-col items-center justify-center bg-surface-highlight hover:bg-white/5 transition-colors relative">
                                    <Plus className="w-8 h-8 text-text-muted mb-2" />
                                    <span className="text-xs text-text-muted">Add Photo</span>
                                    <input 
                                        type="file" 
                                        accept="image/*"
                                        className="absolute inset-0 opacity-0 cursor-pointer"
                                        onChange={async (e) => {
                                            const file = e.target.files?.[0];
                                            if (!file) return;
                                            
                                            // Upload directly
                                            const fd = new FormData();
                                            fd.append('file', file);
                                            try {
                                                const res = await api.post('/upload', fd, { headers: { 'Content-Type': 'multipart/form-data' }});
                                                if (res.data.success) {
                                                    setFormData(prev => ({ ...prev, gallery: [...(prev.gallery || []), res.data.url] }));
                                                }
                                            } catch (err) {
                                                console.error(err);
                                                popup.error(err.response?.data?.error || 'Upload failed');
                                            }
                                        }}
                                    />
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="space-y-4">
                        <h2 className="text-lg font-semibold text-white border-b border-white/5 pb-2">Location & Address</h2>
                        
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-text-muted mb-1">Street Address</label>
                                <input
                                    type="text"
                                    name="street"
                                    value={formData.street}
                                    onChange={handleChange}
                                    placeholder="123 Sport Ave"
                                    className="w-full bg-background border border-white/10 rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-primary/50"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-text-muted mb-1">City</label>
                                <input
                                    type="text"
                                    name="city"
                                    value={formData.city}
                                    onChange={handleChange}
                                    placeholder="City"
                                    className="w-full bg-background border border-white/10 rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-primary/50"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-text-muted mb-1">State / Province</label>
                                <input
                                    type="text"
                                    name="state"
                                    value={formData.state}
                                    onChange={handleChange}
                                    placeholder="State"
                                    className="w-full bg-background border border-white/10 rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-primary/50"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-text-muted mb-1">Zip / Postal Code</label>
                                <input
                                    type="text"
                                    name="zipcode"
                                    value={formData.zipcode}
                                    onChange={handleChange}
                                    placeholder="Zip Code"
                                    className="w-full bg-background border border-white/10 rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-primary/50"
                                />
                            </div>
                            <div className="md:col-span-2">
                                <div className="flex items-center justify-between mb-1">
                                    <label className="block text-sm font-medium text-text-muted">
                                        Google Maps / Location Link
                                    </label>
                                    {formData.mapLink && /^https?:\/\/.+/i.test(formData.mapLink.trim()) && (
                                        <a
                                            href={formData.mapLink.trim()}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="text-xs font-semibold text-primary hover:underline"
                                        >
                                            Preview Map Link ↗
                                        </a>
                                    )}
                                </div>
                                <input
                                    type="url"
                                    name="mapLink"
                                    value={formData.mapLink}
                                    onChange={handleChange}
                                    placeholder="https://maps.app.goo.gl/... or https://maps.google.com/..."
                                    className="w-full bg-background border border-white/10 rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-primary/50"
                                />
                                <p className="text-xs text-text-muted mt-1">
                                    Paste your Google Maps share link so players can easily get directions to your academy.
                                </p>
                            </div>
                        </div>
                    </div>

                    <div className="space-y-4">
                        <h2 className="text-lg font-semibold text-white border-b border-white/5 pb-2">Contact Information</h2>
                        
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-text-muted mb-1">Contact Email</label>
                                <input
                                    type="email"
                                    name="contactEmail"
                                    value={formData.contactEmail}
                                    onChange={handleChange}
                                    placeholder="info@academy.com"
                                    className="w-full bg-background border border-white/10 rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-primary/50"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-text-muted mb-1">Contact Phone</label>
                                <input
                                    type="text"
                                    name="contactPhone"
                                    value={formData.contactPhone}
                                    onChange={handleChange}
                                    placeholder="+1 234 567 890"
                                    className="w-full bg-background border border-white/10 rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-primary/50"
                                />
                            </div>
                            <div className="md:col-span-2">
                                <label className="block text-sm font-medium text-text-muted mb-1">Website</label>
                                <input
                                    type="url"
                                    name="website"
                                    value={formData.website}
                                    onChange={handleChange}
                                    placeholder="https://academy.com"
                                    className="w-full bg-background border border-white/10 rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-primary/50"
                                />
                            </div>
                        </div>
                    </div>

                    <div className="space-y-4">
                        <h2 className="text-lg font-semibold text-white border-b border-white/5 pb-2">Sports Offered</h2>
                        <div>
                            <div className="flex flex-wrap gap-3">
                                {['Badminton'].map(sport => (
                                    <button
                                        key={sport}
                                        type="button"
                                        onClick={() => {
                                            const newSports = formData.sports.includes(sport)
                                                ? formData.sports.filter(s => s !== sport)
                                                : [...formData.sports, sport];
                                            setFormData(prev => ({ ...prev, sports: newSports }));
                                        }}
                                        className={`px-4 py-2 rounded-lg border transition-all ${
                                            formData.sports.includes(sport)
                                                ? 'bg-primary border-primary text-[#171717] font-semibold shadow-lg shadow-primary/20'
                                                : 'bg-background border-white/10 text-text-muted hover:border-white/20'
                                        }`}
                                    >
                                        {sport}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>

                    <div className="pt-8 flex flex-col sm:flex-row justify-end gap-3 border-t border-white/5">
                        <Link 
                            href="/dashboard/academies"
                            className="w-full sm:w-auto text-center bg-transparent hover:bg-white/5 text-text-muted hover:text-white px-6 py-2.5 rounded-lg font-medium transition border border-white/5 sm:border-transparent"
                        >
                            Cancel
                        </Link>
                        <button
                            type="submit"
                            disabled={saving || !isFormValid}
                            className="w-full sm:w-auto bg-blue-600 hover:bg-blue-500 text-white px-6 py-2.5 rounded-lg font-medium transition flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg shadow-blue-500/20"
                        >
                            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                            Save Changes
                        </button>
                    </div>
                </form>

                {user?.role === 'owner' && (
                    <div className="mt-12 pt-8 border-t border-red-500/20">
                        <h3 className="text-lg font-bold text-red-500 mb-4">Danger Zone</h3>
                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 p-5 border border-red-500/20 rounded-xl bg-red-500/5">
                            <div>
                                <div className="font-semibold text-white">Delete Academy</div>
                                <div className="text-sm text-text-muted mt-1">This action cannot be undone. All tournaments and matches will be lost.</div>
                            </div>
                            <button 
                                onClick={() => setDeleteModalOpen(true)}
                                className="w-full sm:w-auto px-6 py-2.5 bg-red-500 hover:bg-red-600 text-white rounded-lg text-sm font-bold transition shadow-lg shadow-red-500/20"
                            >
                                Delete Academy
                            </button>
                        </div>
                    </div>
                )}
            </div>

            <DeleteConfirmationModal 
                isOpen={deleteModalOpen}
                onClose={() => setDeleteModalOpen(false)}
                onConfirm={async () => {
                   try {
                       await api.delete(`/academies/${id}`);
                       await popup.success('Academy deleted successfully.', 'Academy Deleted');
                       router.push('/dashboard/academies');
                   } catch (err) {
                       popup.error(err.response?.data?.error || 'Failed to delete academy');
                   }
                }}
                title="Delete Academy"
                message="Are you absolutely sure? This will permanently delete the academy and all associated data."
            />
        </div>
    );
}
