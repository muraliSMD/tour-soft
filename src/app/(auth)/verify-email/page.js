"use client";

import React, { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle2, XCircle, MailCheck } from 'lucide-react';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Loader from '@/components/ui/Loader';
import api from '@/lib/axios';
import useAuthStore from '@/store/useAuthStore';
import { getDashboardBase } from '@/lib/routes';

function VerifyEmailContent() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const { setAuthUser } = useAuthStore();
    const token = searchParams.get('token') || '';

    const [status, setStatus] = useState(token ? 'verifying' : 'error'); // 'verifying' | 'success' | 'error'
    const [message, setMessage] = useState(
        token ? 'Verifying your email and creating your account...' : 'Missing verification token. Please use the link from your email.'
    );
    const [targetPath, setTargetPath] = useState('/dashboard');
    const calledRef = useRef(false);

    useEffect(() => {
        if (!token || calledRef.current) return;
        calledRef.current = true;

        const verify = async () => {
            try {
                const res = await api.post('/auth/verify-email', { token });
                const data = res.data;
                setAuthUser(data);

                const nextTarget =
                    data.redirectUrl && data.redirectUrl.startsWith('/') && !data.redirectUrl.startsWith('//')
                        ? data.redirectUrl
                        : getDashboardBase(data, data.academySlug);

                setTargetPath(nextTarget);
                setStatus('success');
                setMessage(data.message || 'Email verified! Your player account has been created.');

                setTimeout(() => {
                    router.replace(nextTarget);
                }, 1800);
            } catch (err) {
                setStatus('error');
                setMessage(err.response?.data?.message || 'Verification failed. The link may be invalid or expired.');
            }
        };

        verify();
    }, [token, router, setAuthUser]);

    return (
        <Card className="p-8 backdrop-blur-xl bg-surface/80 border-white/10 shadow-2xl text-center">
            {status === 'verifying' && (
                <div className="py-6 space-y-4">
                    <div className="w-14 h-14 rounded-full bg-primary/15 border border-primary/30 text-primary flex items-center justify-center mx-auto">
                        <MailCheck size={28} />
                    </div>
                    <h1 className="text-2xl font-bold text-white">Verifying Your Email</h1>
                    <p className="text-sm text-text-muted">{message}</p>
                    <div className="pt-2 flex justify-center">
                        <Loader size="medium" />
                    </div>
                </div>
            )}

            {status === 'success' && (
                <div className="py-4 space-y-4">
                    <div className="w-14 h-14 rounded-full bg-green-500/15 border border-green-500/30 text-green-400 flex items-center justify-center mx-auto">
                        <CheckCircle2 size={30} />
                    </div>
                    <h1 className="text-2xl font-bold text-white">Email Verified!</h1>
                    <p className="text-sm text-text-muted">{message}</p>
                    <p className="text-xs text-text-muted">Redirecting you to your dashboard...</p>
                    <div className="pt-2">
                        <Link href={targetPath}>
                            <Button className="w-full">Continue to Dashboard</Button>
                        </Link>
                    </div>
                </div>
            )}

            {status === 'error' && (
                <div className="py-4 space-y-4">
                    <div className="w-14 h-14 rounded-full bg-red-500/15 border border-red-500/30 text-red-400 flex items-center justify-center mx-auto">
                        <XCircle size={30} />
                    </div>
                    <h1 className="text-2xl font-bold text-white">Verification Failed</h1>
                    <p className="text-sm text-red-400">{message}</p>
                    <div className="pt-3 flex flex-col sm:flex-row gap-3">
                        <Link href="/signup" className="flex-1">
                            <Button className="w-full">Sign Up Again</Button>
                        </Link>
                        <Link href="/login" className="flex-1">
                            <Button variant="secondary" className="w-full">Sign In</Button>
                        </Link>
                    </div>
                </div>
            )}
        </Card>
    );
}

export default function VerifyEmailPage() {
    return (
        <Suspense
            fallback={
                <Card className="p-8 backdrop-blur-xl bg-surface/80 border-white/10 shadow-2xl text-center">
                    <Loader text="Loading verification..." />
                </Card>
            }
        >
            <VerifyEmailContent />
        </Suspense>
    );
}
