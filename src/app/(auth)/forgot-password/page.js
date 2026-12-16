"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Card from '@/components/ui/Card';
import Input from '@/components/ui/Input';
import Button from '@/components/ui/Button';
import PasswordStrengthMeter from '@/components/ui/PasswordStrengthMeter';
import api from '@/lib/axios';

export default function ForgotPasswordPage() {
    const router = useRouter();
    const [step, setStep] = useState(1); // 1 = request token, 2 = reset password
    const [email, setEmail] = useState('');
    const [token, setToken] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [fieldErrors, setFieldErrors] = useState({});

    const passwordsMatch =
        newPassword.trim().length >= 6 &&
        confirmPassword.length > 0 &&
        newPassword === confirmPassword;
    const passwordsMismatch =
        confirmPassword.length > 0 && newPassword !== confirmPassword;

    const handleRequestReset = async (e) => {
        e.preventDefault();
        const errs = {};
        if (!email.trim()) {
            errs.email = 'Email address is required.';
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
            errs.email = 'Please enter a valid email address.';
        }
        setFieldErrors(errs);
        if (Object.keys(errs).length > 0) return;

        setLoading(true);
        setError('');
        setSuccess('');
        try {
            const res = await api.post('/auth/forgot-password', { email: email.trim() });
            if (res.data?.resetToken) {
                setToken(res.data.resetToken);
            }
            setSuccess(res.data?.message || 'Reset instructions sent.');
            setStep(2);
        } catch (err) {
            setError(err.response?.data?.message || 'Failed to request password reset');
        } finally {
            setLoading(false);
        }
    };

    const handleResetPassword = async (e) => {
        e.preventDefault();
        setError('');
        setSuccess('');

        const errs = {};
        if (!token.trim()) errs.token = 'Reset token is required.';
        if (!newPassword) {
            errs.newPassword = 'New password is required.';
        } else if (newPassword.trim().length < 6) {
            errs.newPassword = 'Password must be at least 6 characters.';
        }
        if (!confirmPassword) {
            errs.confirmPassword = 'Please confirm your new password.';
        } else if (newPassword !== confirmPassword) {
            errs.confirmPassword = 'Passwords do not match.';
        }
        setFieldErrors(errs);
        if (Object.keys(errs).length > 0) return;

        setLoading(true);
        try {
            const res = await api.put('/auth/forgot-password', { token: token.trim(), newPassword });
            setSuccess(res.data?.message || 'Password reset successfully!');
            setTimeout(() => router.push('/login'), 1500);
        } catch (err) {
            setError(err.response?.data?.message || 'Failed to reset password');
        } finally {
            setLoading(false);
        }
    };

    return (
        <Card className="p-8 backdrop-blur-xl bg-surface/80 border-white/10 shadow-2xl">
            <div className="mb-6 text-center">
                <h1 className="text-2xl font-bold text-white">Reset Password</h1>
                <p className="text-text-muted mt-2 text-sm">
                    {step === 1
                        ? 'Enter your account email to generate a reset token'
                        : 'Enter your reset token and choose a new password'}
                </p>
            </div>

            {error && (
                <div className="mb-4 p-3 rounded bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                    {error}
                </div>
            )}

            {success && (
                <div className="mb-4 p-3 rounded bg-green-500/10 border border-green-500/20 text-green-400 text-sm">
                    {success}
                </div>
            )}

            {step === 1 ? (
                <form onSubmit={handleRequestReset} className="space-y-4" noValidate>
                    <Input
                        label="Email"
                        type="email"
                        value={email}
                        onChange={(e) => {
                            setEmail(e.target.value);
                            if (fieldErrors.email) setFieldErrors((p) => ({ ...p, email: '' }));
                        }}
                        placeholder="name@company.com"
                        className="bg-background/50"
                        error={fieldErrors.email}
                    />
                    <Button className="w-full" disabled={loading}>
                        {loading ? 'Sending...' : 'Continue'}
                    </Button>
                </form>
            ) : (
                <form onSubmit={handleResetPassword} className="space-y-4" noValidate>
                    <Input
                        label="Reset Token"
                        type="text"
                        value={token}
                        onChange={(e) => {
                            setToken(e.target.value);
                            if (fieldErrors.token) setFieldErrors((p) => ({ ...p, token: '' }));
                        }}
                        placeholder="Paste reset token"
                        className="bg-background/50 font-mono text-xs"
                        error={fieldErrors.token}
                    />
                    <div>
                        <Input
                            label="New Password"
                            type="password"
                            value={newPassword}
                            onChange={(e) => {
                                setNewPassword(e.target.value);
                                if (fieldErrors.newPassword) setFieldErrors((p) => ({ ...p, newPassword: '' }));
                            }}
                            placeholder="••••••••"
                            className="bg-background/50"
                            error={fieldErrors.newPassword}
                            success={newPassword.trim().length >= 8 && !fieldErrors.newPassword}
                        />
                        <PasswordStrengthMeter password={newPassword} />
                    </div>
                    <Input
                        label="Confirm Password"
                        type="password"
                        value={confirmPassword}
                        onChange={(e) => {
                            setConfirmPassword(e.target.value);
                            if (fieldErrors.confirmPassword) setFieldErrors((p) => ({ ...p, confirmPassword: '' }));
                        }}
                        placeholder="••••••••"
                        className="bg-background/50"
                        error={fieldErrors.confirmPassword || (passwordsMismatch ? 'Passwords do not match.' : '')}
                        success={passwordsMatch}
                        successMessage="Passwords match ✓"
                    />
                    <Button className="w-full" disabled={loading}>
                        {loading ? 'Resetting...' : 'Reset Password'}
                    </Button>
                </form>
            )}

            <p className="mt-6 text-center text-sm text-text-muted">
                Remember your password?{' '}
                <Link href="/login" className="font-medium text-primary hover:text-primary-glow transition-colors">
                    Back to Login
                </Link>
            </p>
        </Card>
    );
}
