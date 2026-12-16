"use client";

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Loader from '@/components/ui/Loader';
import api from '@/lib/axios';
import useAuthStore from '@/store/useAuthStore';
import { getDashboardBase } from '@/lib/routes';

function VerifyOtpContent() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const { setAuthUser } = useAuthStore();

    const [email, setEmail] = useState(searchParams.get('email') || '');
    const [otp, setOtp] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!email.trim() || otp.length !== 6 || submitting) return;
        setSubmitting(true);
        setError('');
        try {
            const otpToken = typeof window !== 'undefined' ? (sessionStorage.getItem('pendingOtpToken') || '') : '';
            const res = await api.post('/auth/verify-email', {
                otpToken,
                otp: otp.trim()
            });
            if (typeof window !== 'undefined') {
                sessionStorage.removeItem('pendingOtpToken');
            }
            const data = res.data;
            setAuthUser(data);
            const nextTarget =
                data.redirectUrl && data.redirectUrl.startsWith('/') && !data.redirectUrl.startsWith('//')
                    ? data.redirectUrl
                    : getDashboardBase(data, data.academySlug);
            router.replace(nextTarget);
        } catch (err) {
            setError(err.response?.data?.message || 'Invalid or expired 6-digit OTP');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <Card className="p-8 backdrop-blur-xl bg-surface/80 border-white/10 shadow-2xl space-y-5">
            <div className="text-center">
                <div className="w-14 h-14 rounded-full bg-primary/15 border border-primary/35 text-primary flex items-center justify-center mx-auto mb-3">
                    <ShieldCheck size={28} />
                </div>
                <h1 className="text-2xl font-bold text-white">Verify Email OTP</h1>
                <p className="text-sm text-text-muted mt-1">
                    Enter your email and the 6-digit OTP sent to your inbox.
                </p>
            </div>

            {error && (
                <div className="p-3 rounded bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                    {error}
                </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
                <Input
                    label="Email Address"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@example.com"
                    className="bg-background/50"
                    required
                />
                <div>
                    <label className="block text-sm font-medium text-text-muted mb-1.5">6-Digit OTP</label>
                    <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        value={otp}
                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                        placeholder="000000"
                        className="w-full text-center font-mono text-2xl font-bold tracking-[0.5em] bg-background/60 border border-white/15 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-primary"
                        required
                    />
                </div>
                <Button type="submit" className="w-full" disabled={submitting || !email.trim() || otp.length !== 6}>
                    {submitting ? <Loader size="small" /> : 'Verify OTP & Continue'}
                </Button>
            </form>

            <p className="text-center text-sm text-text-muted">
                Need a new code?{' '}
                <Link href="/signup" className="text-primary hover:underline font-medium">
                    Back to Sign Up
                </Link>
            </p>
        </Card>
    );
}

export default function VerifyEmailPage() {
    return (
        <Suspense
            fallback={
                <Card className="p-8 backdrop-blur-xl bg-surface/80 border-white/10 shadow-2xl text-center">
                    <Loader text="Loading..." />
                </Card>
            }
        >
            <VerifyOtpContent />
        </Suspense>
    );
}
