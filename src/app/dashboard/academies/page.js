'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Plus, Edit, ExternalLink, ShieldCheck, ShieldOff } from 'lucide-react';
import Loader from '@/components/ui/Loader';
import AcademyTenantStatusModal from '@/components/academy/AcademyTenantStatusModal';
import useAuthStore from '@/store/useAuthStore';
import api from '@/lib/axios';

export default function MyAcademiesPage() {
    const { user } = useAuthStore();
    const [academies, setAcademies] = useState([]);
    const [loading, setLoading] = useState(true);
    const [statusModalAcademy, setStatusModalAcademy] = useState(null);

    useEffect(() => {
        if (user) {
            fetchMyAcademies();
        }
    }, [user]);

    const fetchMyAcademies = async () => {
        try {
            const res = await api.get('/academies');
            const data = res.data;
            
            if (data.success) {
                // API now returns filtered list based on user context
                setAcademies(data.data);
            }
        } catch (error) {
            console.error(error);
        } finally {
            setLoading(false);
        }
    };

    if (loading) return <Loader fullScreen text="Loading your academies..." />;

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <h1 className="text-xl sm:text-2xl font-bold text-white">My Academies</h1>
                {user?.role === 'owner' && (
                    <Link 
                        href="/dashboard/academies/create"
                        className="w-full sm:w-auto flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-500 text-white px-4 py-2.5 rounded-lg transition font-bold shadow-lg shadow-blue-600/20"
                    >
                        <Plus className="w-4 h-4" />
                        Create Academy
                    </Link>
                )}
            </div>

            {academies.length === 0 ? (
                <div className="bg-surface rounded-xl p-12 text-center border border-white/5">
                    <h3 className="text-lg sm:text-xl font-medium text-white mb-2">No Academies Yet</h3>
                    <p className="text-text-muted mb-6">
                        {user?.role === 'owner' 
                            ? "Create your first academy to start managing tournaments." 
                            : "You haven't been added to any academies yet."}
                    </p>
                    {user?.role === 'owner' && (
                        <Link 
                            href="/dashboard/academies/create"
                            className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-500 text-white px-6 py-3 rounded-lg transition"
                        >
                            Create Now
                        </Link>
                    )}
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {academies.map(academy => {
                        const isActive = academy.isActive !== false;
                        return (
                        <div key={academy._id} className={`bg-surface rounded-xl border overflow-hidden transition ${
                            isActive ? 'border-white/5 hover:border-white/10' : 'border-red-500/35 bg-red-950/10'
                        }`}>
                            <div className="h-32 bg-gradient-to-br from-gray-800 to-gray-900 relative">
                                {academy.logo && academy.logo !== 'no-photo.jpg' && (
                                    <img src={academy.logo} alt={academy.name} className={`w-full h-full object-cover ${isActive ? 'opacity-60' : 'opacity-30 grayscale'}`} />
                                )}
                                <div className="absolute top-3 right-3 flex items-center gap-1.5">
                                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase border ${
                                        isActive
                                            ? 'bg-green-500/20 text-green-300 border-green-500/35'
                                            : 'bg-red-500/20 text-red-300 border-red-500/40'
                                    }`}>
                                        {isActive ? 'Active' : 'Deactivated'}
                                    </span>
                                </div>
                            </div>
                            <div className="p-6">
                                <div className="flex items-start justify-between gap-2 mb-1">
                                    <h3 className="text-lg sm:text-xl font-bold text-white">{academy.name}</h3>
                                </div>
                                <div className="text-xs text-text-muted mb-2 flex flex-wrap items-center gap-2">
                                    <span>{academy.location?.city || 'No Location'}</span>
                                    {academy.tenantId && (
                                        <>
                                            <span>•</span>
                                            <span className="font-mono text-primary/90">{academy.tenantId}</span>
                                        </>
                                    )}
                                </div>
                                {user?.role === 'owner' && academy.subscription && (
                                    <div className="text-[11px] text-text-muted mb-3">
                                        Plan: <span className="text-white font-semibold">{academy.subscription.plan || 'Basic'}</span>{' '}
                                        (<span className="capitalize">{academy.subscription.status || 'trial'}</span>
                                        {academy.subscription.provider === 'manual' ? ' • Manual' : ''})
                                    </div>
                                )}
                                <div className="flex flex-wrap gap-2 mt-4">
                                    <Link 
                                        href={`/dashboard/academies/${academy.slug || academy._id}/settings`}
                                        className="flex-1 flex justify-center items-center gap-1.5 bg-white/5 hover:bg-white/10 text-white py-2 px-3 rounded-lg transition text-sm"
                                    >
                                        <Edit className="w-4 h-4" /> Manage
                                    </Link>
                                    {user?.role === 'owner' && (
                                        <button
                                            type="button"
                                            onClick={() => setStatusModalAcademy(academy)}
                                            className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                                                isActive
                                                    ? 'bg-red-500/15 hover:bg-red-500/25 text-red-400 border-red-500/30'
                                                    : 'bg-green-500/15 hover:bg-green-500/25 text-green-400 border-green-500/30'
                                            }`}
                                            title={isActive ? 'Deactivate academy tenant' : 'Activate academy & subscription'}
                                        >
                                            {isActive ? <ShieldOff className="w-3.5 h-3.5" /> : <ShieldCheck className="w-3.5 h-3.5" />}
                                            {isActive ? 'Deactivate' : 'Activate'}
                                        </button>
                                    )}
                                    <Link 
                                        href={`/academies/${academy.slug || academy._id}`}
                                        target="_blank"
                                        className="flex justify-center items-center gap-2 bg-white/5 hover:bg-white/10 text-text-muted hover:text-white px-3 py-2 rounded-lg transition"
                                    >
                                        <ExternalLink className="w-4 h-4" />
                                    </Link>
                                </div>
                            </div>
                        </div>
                        );
                    })}
                </div>
            )}

            <AcademyTenantStatusModal
                academy={statusModalAcademy}
                onClose={() => setStatusModalAcademy(null)}
                onUpdated={(updated) => {
                    if (!updated) return;
                    setAcademies((prev) =>
                        prev.map((a) => (a._id === updated._id ? { ...a, ...updated } : a))
                    );
                }}
            />
        </div>
    );
}
