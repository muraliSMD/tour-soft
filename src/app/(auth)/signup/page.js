"use client";

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Mail, ExternalLink, RefreshCw } from 'lucide-react';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Card from '@/components/ui/Card';
import Loader from '@/components/ui/Loader';
import useAuthStore from '@/store/useAuthStore';
import { getDashboardBase } from '@/lib/routes';

export default function SignupPage() {
  const router = useRouter();
  const { register, isLoading, isError, isSuccess, message, user, activeTenantSlug } = useAuthStore();
  const [redirectUrl] = useState(() => {
      if (typeof window !== 'undefined') {
          const params = new URLSearchParams(window.location.search);
          const redirect = params.get('redirect');
          if (redirect && redirect.startsWith('/') && !redirect.startsWith('//')) {
              return redirect;
          }
      }
      return null;
  });

  const [formData, setFormData] = useState({
      name: '',
      email: '',
      password: '',
      confirmPassword: '',
      academyChoice: '', // '', '<academyId>', or '__other__'
      customAcademyName: ''
  });

  const { name, email, password, confirmPassword, academyChoice, customAcademyName } = formData;
  const [academies, setAcademies] = useState([]);
  const [passwordError, setPasswordError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [verificationState, setVerificationState] = useState(null); // { email, message, emailSent, devVerificationUrl }
  const [resending, setResending] = useState(false);

  useEffect(() => {
      let active = true;
      fetch('/api/academies?public=true')
          .then((res) => (res.ok ? res.json() : null))
          .then((json) => {
              if (active && json?.data && Array.isArray(json.data)) {
                  setAcademies(json.data);
              }
          })
          .catch(() => {});
      return () => { active = false; };
  }, []);

  const isSignupValid =
      name.trim().length > 0 &&
      /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) &&
      password.trim().length >= 6 &&
      password === confirmPassword &&
      acceptedTerms;

  useEffect(() => {
    if (user) {
        const target = redirectUrl || getDashboardBase(user, activeTenantSlug);
        router.push(target);
    }
  }, [user, router, redirectUrl, activeTenantSlug]);

  const onChange = (e) => {
      setFormData((prevState) => ({
          ...prevState,
          [e.target.name]: e.target.value,
      }));
  };

  const buildRegisterPayload = () => ({
      name: name.trim(),
      email: email.trim(),
      password,
      redirectUrl: redirectUrl || '',
      academyId: academyChoice && academyChoice !== '__other__' ? academyChoice : undefined,
      academyName: academyChoice === '__other__' ? customAcademyName.trim() : undefined
  });

  const onSubmit = async (e) => {
      e.preventDefault();
      setPasswordError('');
      
      if (password !== confirmPassword) {
          setPasswordError('Passwords do not match');
          return;
      }
      
      try {
          const result = await register(buildRegisterPayload());
          if (result?.requiresVerification) {
              setVerificationState({
                  email: result.email || email.trim().toLowerCase(),
                  message: result.message,
                  emailSent: result.emailSent,
                  devVerificationUrl: result.devVerificationUrl
              });
          }
      } catch {
          // Error message is already stored in useAuthStore
      }
  };

  const handleResend = async () => {
      if (resending) return;
      setResending(true);
      try {
          const result = await register(buildRegisterPayload());
          if (result?.requiresVerification) {
              setVerificationState({
                  email: result.email || email.trim().toLowerCase(),
                  message: result.message,
                  emailSent: result.emailSent,
                  devVerificationUrl: result.devVerificationUrl
              });
          }
      } catch {
          // Error stored in useAuthStore
      } finally {
          setResending(false);
      }
  };

  if (verificationState) {
      return (
          <Card className="p-8 backdrop-blur-xl bg-surface/80 border-white/10 shadow-2xl text-center space-y-5">
              <div className="w-14 h-14 rounded-full bg-primary/15 border border-primary/35 text-primary flex items-center justify-center mx-auto">
                  <Mail size={28} />
              </div>
              <div>
                  <h1 className="text-2xl font-bold text-white">Verify Your Email</h1>
                  <p className="text-sm text-text-muted mt-2 leading-relaxed">
                      {verificationState.emailSent ? (
                          <>
                              We&apos;ve sent a verification link to{' '}
                              <span className="text-white font-semibold">{verificationState.email}</span>.
                              Click the link in your email to verify and complete creating your player account.
                          </>
                      ) : (
                          verificationState.message
                      )}
                  </p>
              </div>

              {verificationState.devVerificationUrl && (
                  <div className="p-3.5 rounded-xl bg-primary/10 border border-primary/30 text-left space-y-2">
                      <p className="text-xs font-semibold text-primary">
                          Development Preview (Email provider not configured in .env yet)
                      </p>
                      <a
                          href={verificationState.devVerificationUrl}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-primary/20 hover:bg-primary/30 border border-primary/40 px-3 py-2 rounded-lg transition-colors"
                      >
                          <ExternalLink size={14} />
                          Click Here to Verify Email &amp; Create Account
                      </a>
                  </div>
              )}

              <div className="pt-2 flex flex-col gap-2.5">
                  <Button
                      type="button"
                      variant="secondary"
                      className="w-full justify-center"
                      onClick={handleResend}
                      disabled={resending}
                  >
                      <RefreshCw size={15} className={`mr-1.5 ${resending ? 'animate-spin' : ''}`} />
                      {resending ? 'Resending Link...' : 'Resend Verification Link'}
                  </Button>
                  <button
                      type="button"
                      onClick={() => setVerificationState(null)}
                      className="text-xs text-text-muted hover:text-white transition-colors py-1 cursor-pointer"
                  >
                      Use a different email address
                  </button>
              </div>
          </Card>
      );
  }

  return (
    <Card className="p-8 backdrop-blur-xl bg-surface/80 border-white/10 shadow-2xl">
      <div className="mb-6 text-center">
        <h1 className="text-2xl font-bold text-white">Create a Player Account</h1>
        <p className="text-text-muted mt-2">Start exploring upcoming tournaments and players list</p>
      </div>

      {(isError || passwordError) && (
          <div className="mb-4 p-3 rounded bg-red-500/10 border border-red-500/20 text-red-500 text-sm">
              {passwordError || message}
          </div>
      )}

      <form className="space-y-4" onSubmit={onSubmit}>
        <Input 
            label="Full Name" 
            name="name"
            value={name}
            onChange={onChange}
            placeholder="John Doe" 
            className="bg-background/50"
            required
        />
        
        <Input 
            label="Email" 
            name="email"
            type="email" 
            value={email}
            onChange={onChange}
            placeholder="name@company.com" 
            className="bg-background/50"
            required
        />

        {/* Optional Academy / Club Selection */}
        <div>
            <label className="block text-sm font-medium text-text-muted mb-1.5">
                Academy / Club <span className="text-xs opacity-70">(Optional)</span>
            </label>
            <select
                name="academyChoice"
                value={academyChoice}
                onChange={onChange}
                className="w-full bg-background/50 border border-white/10 rounded-lg px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-primary/60 transition-colors"
            >
                <option value="">-- None / Independent Player --</option>
                {academies.map((a) => (
                    <option key={a._id} value={a._id}>
                        {a.name}{a.location?.city ? ` (${a.location.city})` : ''}
                    </option>
                ))}
                <option value="__other__">Other (Enter my academy name)</option>
            </select>
            {academyChoice === '__other__' && (
                <div className="mt-2.5">
                    <Input
                        name="customAcademyName"
                        value={customAcademyName}
                        onChange={onChange}
                        placeholder="Enter your academy or club name"
                        className="bg-background/50"
                    />
                </div>
            )}
        </div>
        
        <Input 
            label="Password" 
            name="password"
            type={showPassword ? "text" : "password"} 
            value={password}
            onChange={onChange}
            placeholder="••••••••" 
            className="bg-background/50"
            required
            minLength={6}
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

         <Input 
            label="Confirm Password" 
            name="confirmPassword"
            type={showConfirmPassword ? "text" : "password"} 
            value={confirmPassword}
            onChange={onChange}
            placeholder="••••••••" 
            className="bg-background/50"
            required
            minLength={6}
            rightElement={
                <button 
                    type="button" 
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="text-text-muted hover:text-white transition-colors"
                >
                    {showConfirmPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
            }
        />

        <div className="flex items-center gap-2 text-sm text-text-muted py-2">
            <input
                type="checkbox"
                checked={acceptedTerms}
                onChange={(e) => setAcceptedTerms(e.target.checked)}
                className="rounded border-white/10 bg-background/50 text-primary focus:ring-primary"
                id="terms"
                required
            />
            <label htmlFor="terms">
                I agree to the <Link href="#" className="text-primary hover:text-white">Terms of Service</Link> and <Link href="#" className="text-primary hover:text-white">Privacy Policy</Link>
            </label>
        </div>

        <Button className="w-full" disabled={isLoading || !isSignupValid}>
            {isLoading ? <Loader size="small" /> : 'Create Account'}
        </Button>
      </form>

       <p className="mt-8 text-center text-sm text-text-muted">
        Already have an account?{' '}
        <Link
            href={redirectUrl ? `/login?redirect=${encodeURIComponent(redirectUrl)}` : '/login'}
            className="font-medium text-primary hover:text-primary-glow transition-colors"
        >
            Sign in
        </Link>
      </p>
    </Card>
  );
}
