import React, { useState, useEffect } from 'react';
import { X, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import PasswordStrengthMeter from '@/components/ui/PasswordStrengthMeter';
import api from '@/lib/axios';

const buildInitialFormData = (user, currentUserRole, academies) => {
    const defaultRole = currentUserRole === 'admin' ? 'referee' : 'player';
    if (user) {
        const firstAssoc = user.associatedAcademies?.[0]?.academy;
        const assocId = typeof firstAssoc === 'object' ? firstAssoc?._id : firstAssoc;
        const matchedByTenant = !assocId && user.tenantId
            ? academies.find(a => a.tenantId === user.tenantId)?._id
            : '';

        return {
            name: user.name || '',
            email: user.email || '',
            role: user.role || defaultRole,
            sports: user.sports || [],
            academyId: assocId || matchedByTenant || '',
            academyName: user.academyName || '',
            phone: user.phone || '',
            pincode: user.pincode || '',
            city: user.city || '',
            state: user.state || '',
            country: user.country || 'India',
            password: ''
        };
    }
    return {
        name: '',
        email: '',
        password: '',
        role: defaultRole,
        sports: [],
        academyId: '',
        academyName: '',
        phone: '',
        pincode: '',
        city: '',
        state: '',
        country: 'India',
        otp: '',
        otpToken: ''
    };
};

const UserModal = (props) => {
    if (!props.isOpen) return null;
    const modalKey = `${props.user?._id || 'new'}-${props.currentUserRole || ''}`;
    return <UserModalInner key={modalKey} {...props} />;
};

const UserModalInner = ({ onClose, onSave, user, currentUserRole, academies = [] }) => {
    const [formData, setFormData] = useState(() => buildInitialFormData(user, currentUserRole, academies));
    const [showPassword, setShowPassword] = useState(false);
    const [saving, setSaving] = useState(false);
    const [otpSentTo, setOtpSentTo] = useState('');
    const [sendingOtp, setSendingOtp] = useState(false);
    const [otpStatus, setOtpStatus] = useState({ type: '', text: '' });
    const [fieldErrors, setFieldErrors] = useState({});

    // Dynamic Country -> State -> City options from /api/locations
    const [countries, setCountries] = useState([]);
    const [states, setStates] = useState([]);
    const [cities, setCities] = useState([]);
    const [loadingCountries, setLoadingCountries] = useState(false);
    const [loadingStates, setLoadingStates] = useState(false);
    const [loadingCities, setLoadingCities] = useState(false);

    useEffect(() => {
        let active = true;
        setLoadingCountries(true);
        fetch('/api/locations')
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => {
                if (active && Array.isArray(data?.countries)) {
                    setCountries(data.countries.map((c) => c.name));
                }
            })
            .catch(() => {})
            .finally(() => {
                if (active) setLoadingCountries(false);
            });
        return () => { active = false; };
    }, []);

    useEffect(() => {
        let active = true;
        if (!formData.country) {
            setStates([]);
            return () => { active = false; };
        }
        setLoadingStates(true);
        fetch(`/api/locations?country=${encodeURIComponent(formData.country)}`)
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => {
                if (active && Array.isArray(data?.states)) {
                    setStates(data.states.map((s) => s.name));
                } else if (active) {
                    setStates([]);
                }
            })
            .catch(() => {
                if (active) setStates([]);
            })
            .finally(() => {
                if (active) setLoadingStates(false);
            });
        return () => { active = false; };
    }, [formData.country]);

    useEffect(() => {
        let active = true;
        if (!formData.country || !formData.state) {
            setCities([]);
            return () => { active = false; };
        }
        setLoadingCities(true);
        fetch(
            `/api/locations?country=${encodeURIComponent(formData.country)}&state=${encodeURIComponent(formData.state)}`
        )
            .then((res) => (res.ok ? res.json() : null))
            .then((data) => {
                if (active && Array.isArray(data?.cities)) {
                    setCities(data.cities);
                } else if (active) {
                    setCities([]);
                }
            })
            .catch(() => {
                if (active) setCities([]);
            })
            .finally(() => {
                if (active) setLoadingCities(false);
            });
        return () => { active = false; };
    }, [formData.country, formData.state]);

    const requiresAdminOtp = !user && formData.role === 'admin';
    const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim());

    const handleChange = (e) => {
        const { name, value } = e.target;
        if (fieldErrors[name]) {
            setFieldErrors(prev => ({ ...prev, [name]: '' }));
        }
        if (name === 'email' && otpSentTo && value.trim().toLowerCase() !== otpSentTo) {
            setOtpSentTo('');
            setOtpStatus({ type: '', text: '' });
            setFormData(prev => ({ ...prev, email: value, otp: '', otpToken: '' }));
            return;
        }
        if (name === 'country') {
            setFormData(prev => ({ ...prev, country: value, state: '', city: '' }));
            return;
        }
        if (name === 'state') {
            setFormData(prev => ({ ...prev, state: value, city: '' }));
            return;
        }
        setFormData(prev => ({ ...prev, [name]: value }));
    };

    const handleSendAdminOtp = async () => {
        if (!isEmailValid || sendingOtp) return;
        setSendingOtp(true);
        setOtpStatus({ type: '', text: '' });
        try {
            const res = await api.post('/users/send-otp', {
                email: formData.email.trim(),
                name: formData.name.trim()
            });
            setOtpSentTo(formData.email.trim().toLowerCase());
            setFormData(prev => ({ ...prev, otpToken: res.data?.otpToken || '' }));
            setOtpStatus({
                type: 'success',
                text: res.data?.devOtp
                    ? `${res.data.message} (Dev OTP: ${res.data.devOtp})`
                    : (res.data?.message || '6-digit OTP sent to email.')
            });
        } catch (err) {
            setOtpStatus({
                type: 'error',
                text: err.response?.data?.message || 'Failed to send OTP'
            });
        } finally {
            setSendingOtp(false);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (saving) return;

        const errs = {};
        if (!formData.name.trim()) errs.name = 'Full name is required.';
        if (!formData.email.trim()) {
            errs.email = 'Email address is required.';
        } else if (!isEmailValid) {
            errs.email = 'Please enter a valid email address.';
        }
        if (!user) {
            if (!formData.password) {
                errs.password = 'Password is required.';
            } else if (formData.password.trim().length < 6) {
                errs.password = 'Password must be at least 6 characters.';
            }
        } else if (formData.password && formData.password.trim().length < 6) {
            errs.password = 'New password must be at least 6 characters.';
        }
        if (requiresAdminOtp) {
            if (!formData.otpToken) {
                errs.otp = 'Please click "Send OTP" to send a 6-digit code to this email first.';
            } else if (!/^\d{6}$/.test((formData.otp || '').trim())) {
                errs.otp = 'Please enter the 6-digit OTP code sent to this email.';
            }
        }
        setFieldErrors(errs);
        if (Object.keys(errs).length > 0) return;

        setSaving(true);
        try {
            await onSave({
                ...formData,
                name: formData.name.trim(),
                email: formData.email.trim()
            });
        } finally {
            setSaving(false);
        }
    };

    return (
        <div
            className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm"
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div className="bg-surface border border-white/10 rounded-xl w-full max-w-lg max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-scale-in">
                {/* Fixed Header */}
                <div className="flex items-center justify-between px-5 py-4 sm:px-6 border-b border-white/5 flex-shrink-0">
                    <h2 className="text-lg sm:text-xl font-bold text-white">
                        {user ? 'Edit User' : (currentUserRole === 'admin' ? 'Add Referee' : 'Add New User')}
                    </h2>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1 text-text-muted hover:text-white rounded-lg hover:bg-white/5 transition-colors"
                    >
                        <X size={22} />
                    </button>
                </div>

                {/* Scrollable Form + Pinned Footer */}
                <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0" noValidate>
                    <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6 space-y-4">
                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">Name</label>
                            <input
                                type="text"
                                name="name"
                                value={formData.name}
                                onChange={handleChange}
                                className={`w-full bg-background border rounded-lg px-3.5 py-2 text-white focus:outline-none transition-colors ${
                                    fieldErrors.name ? 'border-red-500 border-b-2' : 'border-white/10 focus:border-primary/50'
                                }`}
                                placeholder="Full Name"
                            />
                            {fieldErrors.name && <p className="mt-1 text-xs text-red-400">{fieldErrors.name}</p>}
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">Email</label>
                            <div className="flex gap-2">
                                <input
                                    type="email"
                                    name="email"
                                    value={formData.email}
                                    onChange={handleChange}
                                    className={`flex-1 bg-background border rounded-lg px-3.5 py-2 text-white focus:outline-none transition-colors disabled:opacity-60 ${
                                        fieldErrors.email ? 'border-red-500 border-b-2' : 'border-white/10 focus:border-primary/50'
                                    }`}
                                    placeholder="email@example.com"
                                    disabled={!!user && currentUserRole !== 'owner'}
                                />
                                {requiresAdminOtp && (
                                    <button
                                        type="button"
                                        onClick={handleSendAdminOtp}
                                        disabled={!isEmailValid || sendingOtp}
                                        className="px-3 py-2 text-xs font-semibold rounded-lg bg-primary/15 hover:bg-primary/25 text-primary border border-primary/30 transition-colors disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
                                    >
                                        {sendingOtp ? 'Sending...' : (otpSentTo ? 'Resend OTP' : 'Send OTP')}
                                    </button>
                                )}
                            </div>
                            {fieldErrors.email && <p className="mt-1 text-xs text-red-400">{fieldErrors.email}</p>}
                            {requiresAdminOtp && otpStatus.text && (
                                <p className={`text-xs mt-1.5 ${otpStatus.type === 'error' ? 'text-red-400' : 'text-green-400'}`}>
                                    {otpStatus.text}
                                </p>
                            )}
                        </div>

                        {requiresAdminOtp && (
                            <div className={`p-3.5 rounded-xl bg-background/70 border space-y-2 ${fieldErrors.otp ? 'border-red-500/60' : 'border-primary/25'}`}>
                                <label className="flex items-center gap-1.5 text-xs font-semibold text-primary">
                                    <ShieldCheck size={14} />
                                    6-Digit Email Verification OTP (Required for Admin)
                                </label>
                                <input
                                    type="text"
                                    inputMode="numeric"
                                    maxLength={6}
                                    name="otp"
                                    value={formData.otp || ''}
                                    onChange={(e) => {
                                        if (fieldErrors.otp) setFieldErrors(prev => ({ ...prev, otp: '' }));
                                        setFormData(prev => ({
                                            ...prev,
                                            otp: e.target.value.replace(/\D/g, '').slice(0, 6)
                                        }));
                                    }}
                                    placeholder="Enter 6-digit OTP"
                                    className="w-full bg-surface border border-white/10 rounded-lg px-3.5 py-2 text-white font-mono tracking-[0.35em] text-center focus:outline-none focus:border-primary"
                                />
                                {fieldErrors.otp && <p className="text-xs text-red-400">{fieldErrors.otp}</p>}
                            </div>
                        )}

                        {/* Assign Exact Academy (Owner assigning Admin or Referee) */}
                        {currentUserRole === 'owner' && (formData.role === 'admin' || formData.role === 'referee') && (
                            <div>
                                <label className="block text-sm font-medium text-text-muted mb-1">Assigned Academy</label>
                                <select
                                    name="academyId"
                                    value={formData.academyId}
                                    onChange={handleChange}
                                    className="w-full bg-background border border-white/10 rounded-lg px-3.5 py-2 text-white focus:outline-none focus:border-primary/50 transition-colors"
                                >
                                    <option value="">-- Unassigned --</option>
                                    {academies.map((academy) => (
                                        <option key={academy._id} value={academy._id}>
                                            {academy.name}{academy.tenantId ? ` (${academy.tenantId})` : ''}
                                        </option>
                                    ))}
                                </select>
                                <p className="text-xs text-text-muted mt-1">
                                    Locks this {formData.role} to the selected academy&apos;s tenant ID.
                                </p>
                            </div>
                        )}

                        {/* Extended Fields for Admin/Owner Creation */}
                        {(currentUserRole === 'owner' || formData.role === 'admin' || formData.role === 'owner') && (
                            <>
                                <div>
                                    <label className="block text-sm font-medium text-text-muted mb-1">Phone Number</label>
                                    <input
                                        type="tel"
                                        name="phone"
                                        value={formData.phone}
                                        onChange={handleChange}
                                        className="w-full bg-background border border-white/10 rounded-lg px-3.5 py-2 text-white focus:outline-none focus:border-primary/50 transition-colors"
                                        placeholder="+91 9876543210"
                                    />
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-text-muted mb-1">Pincode</label>
                                        <input
                                            type="text"
                                            name="pincode"
                                            value={formData.pincode}
                                            onChange={handleChange}
                                            className="w-full bg-background border border-white/10 rounded-lg px-3.5 py-2 text-white focus:outline-none focus:border-primary/50 transition-colors"
                                            placeholder="560001"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-text-muted mb-1">Country</label>
                                        <select
                                            name="country"
                                            value={formData.country}
                                            onChange={handleChange}
                                            disabled={loadingCountries}
                                            className="w-full bg-background border border-white/10 rounded-lg px-3.5 py-2 text-white focus:outline-none focus:border-primary/50 transition-colors disabled:opacity-60"
                                        >
                                            <option value="">{loadingCountries ? 'Loading countries...' : 'Select Country'}</option>
                                            {formData.country && !countries.includes(formData.country) && (
                                                <option value={formData.country}>{formData.country}</option>
                                            )}
                                            {countries.map(c => <option key={c} value={c}>{c}</option>)}
                                        </select>
                                    </div>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-text-muted mb-1">State</label>
                                        <select
                                            name="state"
                                            value={formData.state}
                                            onChange={handleChange}
                                            disabled={!formData.country || loadingStates}
                                            className="w-full bg-background border border-white/10 rounded-lg px-3.5 py-2 text-white focus:outline-none focus:border-primary/50 transition-colors disabled:opacity-60"
                                        >
                                            <option value="">
                                                {!formData.country
                                                    ? 'Select Country first'
                                                    : loadingStates
                                                        ? 'Loading states...'
                                                        : states.length === 0
                                                            ? 'No states available'
                                                            : 'Select State'}
                                            </option>
                                            {formData.state && !states.includes(formData.state) && (
                                                <option value={formData.state}>{formData.state}</option>
                                            )}
                                            {states.map(s => <option key={s} value={s}>{s}</option>)}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-text-muted mb-1">City</label>
                                        <select
                                            name="city"
                                            value={formData.city}
                                            onChange={handleChange}
                                            disabled={!formData.state || loadingCities}
                                            className="w-full bg-background border border-white/10 rounded-lg px-3.5 py-2 text-white focus:outline-none focus:border-primary/50 transition-colors disabled:opacity-60"
                                        >
                                            <option value="">
                                                {!formData.state
                                                    ? 'Select State first'
                                                    : loadingCities
                                                        ? 'Loading cities...'
                                                        : cities.length === 0
                                                            ? 'No cities available'
                                                            : 'Select City'}
                                            </option>
                                            {formData.city && !cities.includes(formData.city) && (
                                                <option value={formData.city}>{formData.city}</option>
                                            )}
                                            {cities.map(c => <option key={c} value={c}>{c}</option>)}
                                        </select>
                                    </div>
                                </div>
                            </>
                        )}

                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">
                                {user ? 'New Password (leave blank to keep current)' : 'Password'}
                            </label>
                            <div className="relative">
                                <input
                                    type={showPassword ? "text" : "password"}
                                    name="password"
                                    value={formData.password}
                                    onChange={handleChange}
                                    className={`w-full bg-background border rounded-lg px-3.5 py-2 pr-10 text-white focus:outline-none transition-colors ${
                                        fieldErrors.password ? 'border-red-500 border-b-2' : 'border-white/10 focus:border-primary/50'
                                    }`}
                                    placeholder={user ? "********" : "Enter password (min 6 chars)"}
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-text-muted hover:text-white"
                                >
                                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                </button>
                            </div>
                            {fieldErrors.password && <p className="mt-1 text-xs text-red-400">{fieldErrors.password}</p>}
                            <PasswordStrengthMeter password={formData.password} />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1">Role</label>
                            <select
                                name="role"
                                value={formData.role}
                                onChange={handleChange}
                                className="w-full bg-background border border-white/10 rounded-lg px-3.5 py-2 text-white focus:outline-none focus:border-primary/50 transition-colors"
                            >
                                {/* Admin sees Referee & Player (and preserves existing admin role if editing an admin). Owner sees all. */}
                                {currentUserRole === 'admin' ? (
                                    <>
                                        <option value="referee">Referee (Internal User)</option>
                                        <option value="player">Player</option>
                                        {user?.role === 'admin' && <option value="admin">Admin</option>}
                                    </>
                                ) : (
                                    <>
                                        <option value="player">Player</option>
                                        <option value="referee">Referee</option>
                                        <option value="admin">Admin</option>
                                        <option value="owner">Owner</option>
                                    </>
                                )}
                            </select>
                        </div>
                    </div>

                    {/* Pinned Footer - always visible */}
                    <div className="flex items-center justify-end gap-3 px-5 py-4 sm:px-6 border-t border-white/10 bg-surface flex-shrink-0">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2 text-sm text-text-muted hover:text-white rounded-lg hover:bg-white/5 transition-colors"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={saving}
                            className="px-5 py-2 text-sm bg-primary hover:bg-[#f0e300] text-[#171717] rounded-lg font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                        >
                            {saving ? 'Saving...' : (user ? 'Save Changes' : 'Create User')}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
};

export default UserModal;
