"use client";

import React, { useState, useEffect } from 'react';
import { User, Lock, Building2, CheckCircle, AlertCircle, Save } from 'lucide-react';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Loader from '@/components/ui/Loader';
import PasswordStrengthMeter from '@/components/ui/PasswordStrengthMeter';
import api from '@/lib/axios';
import useAuthStore from '@/store/useAuthStore';

export default function DashboardSettingsPage() {
    const { user, activeTenantId } = useAuthStore();
    const [loading, setLoading] = useState(true);
    const [savingProfile, setSavingProfile] = useState(false);
    const [savingPassword, setSavingPassword] = useState(false);
    const [message, setMessage] = useState(null); // { type: 'success' | 'error', text: string }

    const [profile, setProfile] = useState({
        name: '',
        email: '',
        role: '',
        tenantId: '',
        phone: '',
        pincode: '',
        city: '',
        state: '',
        country: 'India',
        associatedAcademies: []
    });

    const [profileErrors, setProfileErrors] = useState({});

    const [passwords, setPasswords] = useState({
        currentPassword: '',
        newPassword: '',
        confirmPassword: ''
    });
    const [pwdErrors, setPwdErrors] = useState({});

    const newPwdMatch =
        passwords.newPassword.trim().length >= 6 &&
        passwords.confirmPassword.length > 0 &&
        passwords.newPassword === passwords.confirmPassword;
    const newPwdMismatch =
        passwords.confirmPassword.length > 0 &&
        passwords.newPassword !== passwords.confirmPassword;

    useEffect(() => {
        const fetchProfile = async () => {
            try {
                const res = await api.get('/profile');
                setProfile({
                    name: res.data.name || '',
                    email: res.data.email || '',
                    role: res.data.role || '',
                    tenantId: res.data.tenantId || '',
                    phone: res.data.phone || '',
                    pincode: res.data.pincode || '',
                    city: res.data.city || '',
                    state: res.data.state || '',
                    country: res.data.country || 'India',
                    associatedAcademies: res.data.associatedAcademies || []
                });
            } catch (err) {
                setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to load profile' });
            } finally {
                setLoading(false);
            }
        };
        fetchProfile();
    }, []);

    const handleProfileSubmit = async (e) => {
        e.preventDefault();
        setMessage(null);
        const errs = {};
        if (!profile.name.trim()) errs.name = 'Full name is required.';
        setProfileErrors(errs);
        if (Object.keys(errs).length > 0) return;

        setSavingProfile(true);
        try {
            const res = await api.put('/profile', {
                name: profile.name,
                phone: profile.phone,
                pincode: profile.pincode,
                city: profile.city,
                state: profile.state,
                country: profile.country
            });
            // Sync name into localStorage user object
            if (typeof window !== 'undefined') {
                const stored = JSON.parse(localStorage.getItem('user') || '{}');
                localStorage.setItem('user', JSON.stringify({ ...stored, name: res.data.name }));
            }
            setMessage({ type: 'success', text: 'Profile updated successfully.' });
        } catch (err) {
            setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to update profile' });
        } finally {
            setSavingProfile(false);
        }
    };

    const handlePasswordSubmit = async (e) => {
        e.preventDefault();
        setMessage(null);

        const errs = {};
        if (!passwords.currentPassword) errs.currentPassword = 'Current password is required.';
        if (!passwords.newPassword) {
            errs.newPassword = 'New password is required.';
        } else if (passwords.newPassword.trim().length < 6) {
            errs.newPassword = 'New password must be at least 6 characters.';
        }
        if (!passwords.confirmPassword) {
            errs.confirmPassword = 'Please confirm your new password.';
        } else if (passwords.newPassword !== passwords.confirmPassword) {
            errs.confirmPassword = 'Passwords do not match.';
        }
        setPwdErrors(errs);
        if (Object.keys(errs).length > 0) return;

        setSavingPassword(true);
        try {
            await api.put('/profile', {
                currentPassword: passwords.currentPassword,
                newPassword: passwords.newPassword
            });
            setPasswords({ currentPassword: '', newPassword: '', confirmPassword: '' });
            setMessage({ type: 'success', text: 'Password updated successfully.' });
        } catch (err) {
            setMessage({ type: 'error', text: err.response?.data?.message || 'Failed to update password' });
        } finally {
            setSavingPassword(false);
        }
    };

    if (loading) return <Loader fullScreen text="Loading Settings..." />;

    const assignedAcademy = profile.associatedAcademies?.[0]?.academy;

    return (
        <div className="max-w-4xl mx-auto space-y-6">
            <div>
                <h1 className="text-2xl font-bold text-white">Account Settings</h1>
                <p className="text-sm text-text-muted mt-1">Manage your profile information, security, and tenant access.</p>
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

            {/* Account & Tenant Info */}
            <Card className="p-6">
                <div className="flex items-center gap-2 mb-4">
                    <Building2 size={18} className="text-primary" />
                    <h2 className="text-lg font-semibold text-white">Role & Tenant Context</h2>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                    <div className="p-3 rounded-lg bg-background border border-white/5">
                        <div className="text-xs text-text-muted uppercase mb-1">Role</div>
                        <div className="font-semibold text-white capitalize">{profile.role || user?.role}</div>
                    </div>
                    <div className="p-3 rounded-lg bg-background border border-white/5">
                        <div className="text-xs text-text-muted uppercase mb-1">Assigned Academy</div>
                        <div className="font-semibold text-white">
                            {profile.role === 'owner'
                                ? 'Platform Owner (All Academies)'
                                : (assignedAcademy?.name || 'Unassigned')}
                        </div>
                    </div>
                    <div className="p-3 rounded-lg bg-background border border-white/5">
                        <div className="text-xs text-text-muted uppercase mb-1">Active Tenant ID</div>
                        <div className="font-mono text-xs text-primary">
                            {profile.tenantId || activeTenantId || 'Platform-wide'}
                        </div>
                    </div>
                </div>
            </Card>

            {/* Profile Form */}
            <Card className="p-6">
                <div className="flex items-center gap-2 mb-5">
                    <User size={18} className="text-primary" />
                    <h2 className="text-lg font-semibold text-white">Profile Details</h2>
                </div>
                <form onSubmit={handleProfileSubmit} className="space-y-4" noValidate>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">Full Name</label>
                            <input
                                type="text"
                                value={profile.name}
                                onChange={(e) => {
                                    setProfile({ ...profile, name: e.target.value });
                                    if (profileErrors.name) setProfileErrors((prev) => ({ ...prev, name: '' }));
                                }}
                                className={`w-full bg-background border rounded-lg px-3.5 py-2 text-white focus:outline-none ${
                                    profileErrors.name
                                        ? 'border-red-500 focus:border-red-500'
                                        : 'border-white/10 focus:border-primary/50'
                                }`}
                            />
                            {profileErrors.name && (
                                <p className="mt-1 text-xs text-red-400">{profileErrors.name}</p>
                            )}
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">Email</label>
                            <input
                                type="email"
                                value={profile.email}
                                disabled
                                className="w-full bg-background border border-white/10 rounded-lg px-3.5 py-2 text-text-muted opacity-70 cursor-not-allowed"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">Phone</label>
                            <input
                                type="tel"
                                value={profile.phone}
                                onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                                placeholder="+91 9876543210"
                                className="w-full bg-background border border-white/10 rounded-lg px-3.5 py-2 text-white focus:outline-none focus:border-primary/50"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">Pincode</label>
                            <input
                                type="text"
                                value={profile.pincode}
                                onChange={(e) => setProfile({ ...profile, pincode: e.target.value })}
                                placeholder="560001"
                                className="w-full bg-background border border-white/10 rounded-lg px-3.5 py-2 text-white focus:outline-none focus:border-primary/50"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">City</label>
                            <input
                                type="text"
                                value={profile.city}
                                onChange={(e) => setProfile({ ...profile, city: e.target.value })}
                                className="w-full bg-background border border-white/10 rounded-lg px-3.5 py-2 text-white focus:outline-none focus:border-primary/50"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">State</label>
                            <input
                                type="text"
                                value={profile.state}
                                onChange={(e) => setProfile({ ...profile, state: e.target.value })}
                                className="w-full bg-background border border-white/10 rounded-lg px-3.5 py-2 text-white focus:outline-none focus:border-primary/50"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">Country</label>
                            <input
                                type="text"
                                value={profile.country}
                                onChange={(e) => setProfile({ ...profile, country: e.target.value })}
                                className="w-full bg-background border border-white/10 rounded-lg px-3.5 py-2 text-white focus:outline-none focus:border-primary/50"
                            />
                        </div>
                    </div>

                    <div className="flex justify-end pt-2">
                        <Button type="submit" disabled={savingProfile} className="flex items-center gap-2">
                            <Save size={16} />
                            {savingProfile ? 'Saving...' : 'Save Profile'}
                        </Button>
                    </div>
                </form>
            </Card>

            {/* Password Change Form */}
            <Card className="p-6">
                <div className="flex items-center gap-2 mb-5">
                    <Lock size={18} className="text-primary" />
                    <h2 className="text-lg font-semibold text-white">Change Password</h2>
                </div>
                <form onSubmit={handlePasswordSubmit} className="space-y-4" noValidate>
                    <div>
                        <label className="block text-sm font-medium text-text-muted mb-1">Current Password</label>
                        <input
                            type="password"
                            value={passwords.currentPassword}
                            onChange={(e) => {
                                setPasswords({ ...passwords, currentPassword: e.target.value });
                                if (pwdErrors.currentPassword) setPwdErrors((p) => ({ ...p, currentPassword: '' }));
                            }}
                            className={`w-full bg-background border rounded-lg px-3.5 py-2 text-white focus:outline-none ${
                                pwdErrors.currentPassword ? 'border-red-500 border-b-2' : 'border-white/10 focus:border-primary/50'
                            }`}
                        />
                        {pwdErrors.currentPassword && (
                            <p className="mt-1 text-xs text-red-400">{pwdErrors.currentPassword}</p>
                        )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">New Password</label>
                            <input
                                type="password"
                                value={passwords.newPassword}
                                onChange={(e) => {
                                    setPasswords({ ...passwords, newPassword: e.target.value });
                                    if (pwdErrors.newPassword) setPwdErrors((p) => ({ ...p, newPassword: '' }));
                                }}
                                className={`w-full bg-background border rounded-lg px-3.5 py-2 text-white focus:outline-none ${
                                    pwdErrors.newPassword
                                        ? 'border-red-500 border-b-2'
                                        : passwords.newPassword.trim().length >= 8
                                        ? 'border-white/10 border-b-2 border-b-green-500'
                                        : 'border-white/10 focus:border-primary/50'
                                }`}
                            />
                            {pwdErrors.newPassword && (
                                <p className="mt-1 text-xs text-red-400">{pwdErrors.newPassword}</p>
                            )}
                            <PasswordStrengthMeter password={passwords.newPassword} />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">Confirm New Password</label>
                            <input
                                type="password"
                                value={passwords.confirmPassword}
                                onChange={(e) => {
                                    setPasswords({ ...passwords, confirmPassword: e.target.value });
                                    if (pwdErrors.confirmPassword) setPwdErrors((p) => ({ ...p, confirmPassword: '' }));
                                }}
                                className={`w-full bg-background border rounded-lg px-3.5 py-2 text-white focus:outline-none ${
                                    pwdErrors.confirmPassword || newPwdMismatch
                                        ? 'border-red-500 border-b-2'
                                        : newPwdMatch
                                        ? 'border-white/10 border-b-2 border-b-green-500'
                                        : 'border-white/10 focus:border-primary/50'
                                }`}
                            />
                            {pwdErrors.confirmPassword || newPwdMismatch ? (
                                <p className="mt-1 text-xs text-red-400">
                                    {pwdErrors.confirmPassword || 'Passwords do not match.'}
                                </p>
                            ) : newPwdMatch ? (
                                <p className="mt-1 text-xs text-green-400 font-medium">Passwords match ✓</p>
                            ) : null}
                        </div>
                    </div>
                    <div className="flex justify-end pt-2">
                        <Button type="submit" variant="secondary" disabled={savingPassword}>
                            {savingPassword ? 'Updating...' : 'Update Password'}
                        </Button>
                    </div>
                </form>
            </Card>
        </div>
    );
}
