"use client";

import React, { useState, useEffect, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff } from 'lucide-react';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Card from '@/components/ui/Card';
import Loader from '@/components/ui/Loader';
import useAuthStore from '@/store/useAuthStore';
import { getDashboardBase } from '@/lib/routes';

const emptySubscribe = () => () => {};

export default function LoginPage() {
  const router = useRouter();
  const mounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const { login, isLoading, isError, isSuccess, message, user, activeTenantSlug } = useAuthStore();
  const isRedirecting = mounted && Boolean(user);
  
  // Get safe relative redirect URL and deactivation flag after mount to avoid hydration mismatches
  const [redirectUrl, setRedirectUrl] = useState(null);
  const [deactivatedNotice, setDeactivatedNotice] = useState(false);
  
  const [formData, setFormData] = useState({
      email: '',
      password: ''
  });
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState({});
  const [pendingInfo, setPendingInfo] = useState(null);

  const { email, password } = formData;

  useEffect(() => {
      if (typeof window === 'undefined') return;
      const params = new URLSearchParams(window.location.search);
      const prefillEmail = (params.get('email') || '').trim();
      const redirect = params.get('redirect');
      const safeRedirect = redirect && redirect.startsWith('/') && !redirect.startsWith('//') ? redirect : null;
      const isDeactivated = params.get('deactivated') === '1';

      let active = true;
      Promise.resolve().then(() => {
          if (!active) return;
          if (safeRedirect) setRedirectUrl(safeRedirect);
          if (isDeactivated) setDeactivatedNotice(true);
          if (prefillEmail) {
              setFormData((prev) => ({
                  ...prev,
                  email: prev.email || prefillEmail
              }));
          }
      });
      if (!prefillEmail) {
          return () => { active = false; };
      }
      if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(prefillEmail)) {
          fetch('/api/auth/check-email', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ email: prefillEmail.toLowerCase() })
          })
              .then((res) => (res.ok ? res.json() : null))
              .then((data) => {
                  if (active && data?.pendingRegistrationsCount > 0) {
                      setPendingInfo({ email: prefillEmail.toLowerCase(), ...data });
                  }
              })
              .catch(() => {});
      }
      return () => { active = false; };
  }, []);

  useEffect(() => {
      // If already logged in, redirect to branded slug dashboard URL
      if (user) {
          const target = redirectUrl || getDashboardBase(user, activeTenantSlug);
          router.push(target);
      }
  }, [user, router, redirectUrl, activeTenantSlug]);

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
      const errors = {};
      if (!email.trim()) {
          errors.email = 'Email address is required.';
      } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
          errors.email = 'Please enter a valid email address.';
      }
      if (!password) {
          errors.password = 'Password is required.';
      }
      setFieldErrors(errors);
      if (Object.keys(errors).length > 0) return;

      try {
          await login({ email: email.trim(), password });
      } catch {
          // Error message is already stored in useAuthStore (isError / message)
      }
  };

  return (
    <Card className="p-5 sm:p-8 backdrop-blur-xl bg-surface/80 border-white/10 shadow-2xl">
      <div className="mb-5 sm:mb-6 text-center">
        <h1 className="text-xl sm:text-2xl font-bold text-white">Welcome back</h1>
        <p className="text-xs sm:text-sm text-text-muted mt-1.5 sm:mt-2">Sign in to your dashboard</p>
      </div>
      
      {deactivatedNotice && !isError && (
          <div className="mb-4 p-3 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300 text-sm">
              Your academy tenant or account has been deactivated. Please renew your subscription or contact the super admin.
          </div>
      )}

      {pendingInfo?.pendingRegistrationsCount > 0 && !isError && (
          <div className="mb-4 p-3 rounded-lg bg-primary/10 border border-primary/30 text-xs sm:text-sm text-gray-200 space-y-1">
              <p className="font-semibold text-primary">
                  Tournament Team Linked to {pendingInfo.email}
              </p>
              <p className="text-text-muted">
                  Sign in with this email to view{' '}
                  <strong className="text-white">
                      {pendingInfo.pendingTournaments?.[0]?.tournamentTitle || 'your tournament'}
                  </strong>
                  {pendingInfo.pendingTournaments?.[0]?.teamName
                      ? ` (Team: ${pendingInfo.pendingTournaments[0].teamName})`
                      : ''}
                  .
              </p>
              {!pendingInfo.exists && (
                  <Link
                      href={`/signup?email=${encodeURIComponent(pendingInfo.email)}${redirectUrl ? `&redirect=${encodeURIComponent(redirectUrl)}` : ''}`}
                      className="inline-block font-semibold text-primary hover:underline pt-0.5"
                  >
                      New to Play Nexa? Create account with this email →
                  </Link>
              )}
          </div>
      )}

      {isError && (
          <div className="mb-4 p-3 rounded bg-red-500/10 border border-red-500/20 text-red-500 text-sm">
              {message}
          </div>
      )}

      <form className="space-y-4" onSubmit={onSubmit} noValidate>
        <Input 
            label="Email" 
            name="email"
            type="email" 
            value={email}
            onChange={onChange}
            placeholder="name@company.com" 
            className="bg-background/50"
            error={fieldErrors.email}
        />
        <div>
            <div className="flex items-center justify-between mb-1.5">
                <label className="block text-sm font-medium text-text-muted">Password</label>
                <Link href="/forgot-password" className="text-xs font-medium text-primary hover:text-primary-glow transition-colors">
                    Forgot password?
                </Link>
            </div>
            <Input 
                name="password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={onChange}
                placeholder="••••••••" 
                className="bg-background/50"
                error={fieldErrors.password}
                rightElement={
                    <button 
                        type="button" 
                        onClick={() => setShowPassword(!showPassword)}
                        className="text-text-muted hover:text-white transition-colors"
                    >
                        {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                    </button>
                }
            />
        </div>

        <Button type="submit" className="w-full h-11 mt-2" disabled={isLoading || isRedirecting}>
            {isLoading ? (
                <Loader size="small" text="Signing in..." />
            ) : isRedirecting ? (
                <Loader size="small" text="Redirecting..." />
            ) : (
                'Sign In'
            )}
        </Button>
      </form>

      <p className="mt-8 text-center text-sm text-text-muted">
        Don&apos;t have an account?{' '}
        <Link
            href={redirectUrl ? `/signup?redirect=${encodeURIComponent(redirectUrl)}` : '/signup'}
            className="font-medium text-primary hover:text-primary-glow transition-colors"
        >
            Sign up
        </Link>
      </p>
    </Card>
  );
}
