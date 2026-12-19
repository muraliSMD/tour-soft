"use client";

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff, Mail, RefreshCw, ShieldCheck } from 'lucide-react';
import api from '@/lib/axios';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Card from '@/components/ui/Card';
import Loader from '@/components/ui/Loader';
import PasswordStrengthMeter from '@/components/ui/PasswordStrengthMeter';
import useAuthStore from '@/store/useAuthStore';
import { getDashboardBase } from '@/lib/routes';

export default function SignupPage() {
  const router = useRouter();
  const { register, setAuthUser, isLoading, isError, message, user, activeTenantSlug } = useAuthStore();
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
  const [fieldErrors, setFieldErrors] = useState({});
  const [emailStatus, setEmailStatus] = useState(null); // { email, exists, pendingRegistrationsCount, pendingTournaments }
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [verificationState, setVerificationState] = useState(null); // { email, otpToken, message, emailSent, devOtp }
  const [otpInput, setOtpInput] = useState('');
  const [otpError, setOtpError] = useState('');
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [resending, setResending] = useState(false);

  const passwordsMatch =
      password.trim().length >= 6 &&
      confirmPassword.length > 0 &&
      password === confirmPassword;
  const passwordsMismatch =
      confirmPassword.length > 0 && password !== confirmPassword;

  useEffect(() => {
      if (typeof window === 'undefined') return;
      const params = new URLSearchParams(window.location.search);
      const prefillEmail = (params.get('email') || '').trim();
      const prefillName = (params.get('name') || '').trim();
      if (!prefillEmail && !prefillName) return;

      let active = true;
      Promise.resolve().then(() => {
          if (!active) return;
          setFormData((prev) => ({
              ...prev,
              email: prev.email || prefillEmail,
              name: prev.name || prefillName
          }));
      });
      return () => { active = false; };
  }, []);

  useEffect(() => {
      const cleanEmail = email.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
          return;
      }

      let active = true;
      const timer = setTimeout(async () => {
          try {
              const res = await fetch('/api/auth/check-email', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ email: cleanEmail })
              });
              if (!res.ok) return;
              const data = await res.json();
              if (active) {
                  setEmailStatus({ email: cleanEmail, ...data });
              }
          } catch {
              // Non-blocking check
          }
      }, 450);

      return () => {
          active = false;
          clearTimeout(timer);
      };
  }, [email]);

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

  const onChange = (e) => {
      const { name: fieldName, value } = e.target;
      setFormData((prevState) => ({
          ...prevState,
          [fieldName]: value,
      }));
      if (fieldErrors[fieldName]) {
          setFieldErrors((prev) => ({ ...prev, [fieldName]: '' }));
      }
  };

  const buildRegisterPayload = () => ({
      name: name.trim(),
      email: email.trim(),
      password,
      redirectUrl: redirectUrl || '',
      academyId: academyChoice && academyChoice !== '__other__' ? academyChoice : undefined,
      academyName: academyChoice === '__other__' ? customAcademyName.trim() : undefined
  });

  const validateForm = () => {
      const errors = {};
      if (!name.trim()) {
          errors.name = 'Full name is required.';
      }
      if (!email.trim()) {
          errors.email = 'Email address is required.';
      } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
          errors.email = 'Please enter a valid email address.';
      }
      if (!password) {
          errors.password = 'Password is required.';
      } else if (password.trim().length < 6) {
          errors.password = 'Password must be at least 6 characters.';
      }
      if (!confirmPassword) {
          errors.confirmPassword = 'Please confirm your password.';
      } else if (password !== confirmPassword) {
          errors.confirmPassword = 'Passwords do not match.';
      }
      if (!acceptedTerms) {
          errors.terms = 'You must agree to the Terms of Service and Privacy Policy.';
      }
      return errors;
  };

  const onSubmit = async (e) => {
      e.preventDefault();
      const errors = validateForm();
      setFieldErrors(errors);
      if (Object.keys(errors).length > 0) return;
      
      try {
          const result = await register(buildRegisterPayload());
          if (result?.requiresVerification) {
              setOtpInput('');
              setOtpError('');
              setVerificationState({
                  email: result.email || email.trim().toLowerCase(),
                  otpToken: result.otpToken || '',
                  message: result.message,
                  emailSent: result.emailSent,
                  devOtp: result.devOtp
              });
          }
      } catch {
          // Error message is already stored in useAuthStore
      }
  };

  const handleVerifyOtp = async (e) => {
      e.preventDefault();
      const cleanOtp = otpInput.trim();
      if (!/^\d{6}$/.test(cleanOtp) || verifyingOtp) return;
      setVerifyingOtp(true);
      setOtpError('');
      try {
          const res = await api.post('/auth/verify-email', {
              otpToken: verificationState.otpToken,
              otp: cleanOtp
          });
          const data = res.data;
          setAuthUser(data);
          const nextTarget =
              data.redirectUrl && data.redirectUrl.startsWith('/') && !data.redirectUrl.startsWith('//')
                  ? data.redirectUrl
                  : getDashboardBase(data, data.academySlug);
          router.replace(nextTarget);
      } catch (err) {
          setOtpError(err.response?.data?.message || 'Invalid or expired OTP code');
      } finally {
          setVerifyingOtp(false);
      }
  };

  const handleResend = async () => {
      if (resending) return;
      setResending(true);
      setOtpError('');
      try {
          const result = await register(buildRegisterPayload());
          if (result?.requiresVerification) {
              setOtpInput('');
              setVerificationState({
                  email: result.email || email.trim().toLowerCase(),
                  otpToken: result.otpToken || '',
                  message: result.message,
                  emailSent: result.emailSent,
                  devOtp: result.devOtp
              });
          }
      } catch (err) {
          setOtpError(err.response?.data?.message || 'Failed to resend OTP');
      } finally {
          setResending(false);
      }
  };

  if (verificationState) {
      return (
          <Card className="p-8 backdrop-blur-xl bg-surface/80 border-white/10 shadow-2xl text-center space-y-5">
              <div className="w-14 h-14 rounded-full bg-primary/15 border border-primary/35 text-primary flex items-center justify-center mx-auto">
                  <ShieldCheck size={28} />
              </div>
              <div>
                  <h1 className="text-2xl font-bold text-white">Enter 6-Digit OTP</h1>
                  <p className="text-sm text-text-muted mt-2 leading-relaxed">
                      {verificationState.emailSent ? (
                          <>
                              We sent a 6-digit verification code to{' '}
                              <span className="text-white font-semibold">{verificationState.email}</span>.
                              Enter it below to create your account.
                          </>
                      ) : (
                          verificationState.message
                      )}
                  </p>
              </div>

              {verificationState.devOtp && (
                  <div className="p-3 rounded-xl bg-primary/10 border border-primary/30 text-xs text-primary">
                      Dev Preview OTP: <span className="font-mono font-bold text-base tracking-widest text-white ml-1">{verificationState.devOtp}</span>
                  </div>
              )}

              {otpError && (
                  <div className="p-3 rounded bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                      {otpError}
                  </div>
              )}

              <form onSubmit={handleVerifyOtp} className="space-y-4">
                  <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={otpInput}
                      onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="000000"
                      className="w-full text-center font-mono text-2xl font-bold tracking-[0.5em] bg-background/60 border border-white/15 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-primary"
                      autoFocus
                      required
                  />
                  <Button
                      type="submit"
                      className="w-full"
                      disabled={verifyingOtp || otpInput.length !== 6}
                  >
                      {verifyingOtp ? <Loader size="small" /> : 'Verify OTP & Create Account'}
                  </Button>
              </form>

              <div className="pt-1 flex flex-col gap-2">
                  <Button
                      type="button"
                      variant="secondary"
                      className="w-full justify-center"
                      onClick={handleResend}
                      disabled={resending}
                  >
                      <RefreshCw size={15} className={`mr-1.5 ${resending ? 'animate-spin' : ''}`} />
                      {resending ? 'Resending OTP...' : 'Resend 6-Digit OTP'}
                  </Button>
                  <button
                      type="button"
                      onClick={() => {
                          setVerificationState(null);
                          setOtpInput('');
                          setOtpError('');
                      }}
                      className="text-xs text-text-muted hover:text-white transition-colors py-1 cursor-pointer inline-flex items-center justify-center gap-1"
                  >
                      <Mail size={12} />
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

      {isError && (
          <div className="mb-4 p-3 rounded bg-red-500/10 border border-red-500/20 text-red-500 text-sm">
              {message}
          </div>
      )}

      {emailStatus?.email === email.trim().toLowerCase() && emailStatus?.exists && (
          <div className="mb-4 p-3.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs sm:text-sm space-y-2">
              <p>
                  An account for <strong>{emailStatus.email}</strong> already exists.
                  {emailStatus.pendingRegistrationsCount > 0 && (
                      <> We also found <strong>{emailStatus.pendingRegistrationsCount}</strong> tournament team registration(s) linked to this email.</>
                  )}
              </p>
              <Link
                  href={`/login?email=${encodeURIComponent(emailStatus.email)}${redirectUrl ? `&redirect=${encodeURIComponent(redirectUrl)}` : ''}`}
                  className="inline-flex items-center font-semibold text-primary hover:underline"
              >
                  Log in with this email instead →
              </Link>
          </div>
      )}

      {emailStatus?.email === email.trim().toLowerCase() && !emailStatus?.exists && emailStatus?.pendingRegistrationsCount > 0 && (
          <div className="mb-4 p-3.5 rounded-lg bg-green-500/10 border border-green-500/30 text-green-200 text-xs sm:text-sm space-y-1">
              <p className="font-semibold text-green-300">
                  Tournament Registration Found!
              </p>
              <p>
                  <strong>{emailStatus.email}</strong> is already registered for{' '}
                  <strong>
                      {emailStatus.pendingTournaments?.[0]?.tournamentTitle || 'an upcoming tournament'}
                  </strong>
                  {emailStatus.pendingTournaments?.[0]?.teamName
                      ? ` (Team: ${emailStatus.pendingTournaments[0].teamName})`
                      : ''}
                  . Complete signup &amp; OTP verification with this email to automatically sync your matches and ranking points.
              </p>
          </div>
      )}

      <form className="space-y-4" onSubmit={onSubmit} noValidate>
        <Input 
            label="Full Name" 
            name="name"
            value={name}
            onChange={onChange}
            placeholder="John Doe" 
            className="bg-background/50"
            error={fieldErrors.name}
            success={name.trim().length > 1 && !fieldErrors.name}
        />
        
        <Input 
            label="Email" 
            name="email"
            type="email" 
            value={email}
            onChange={onChange}
            placeholder="name@company.com" 
            className="bg-background/50"
            error={fieldErrors.email}
            success={/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && !fieldErrors.email}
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
        
        <div>
            <Input 
                label="Password" 
                name="password"
                type={showPassword ? "text" : "password"} 
                value={password}
                onChange={onChange}
                placeholder="••••••••" 
                className="bg-background/50"
                error={fieldErrors.password}
                success={password.trim().length >= 8 && !fieldErrors.password}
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
            <PasswordStrengthMeter password={password} />
        </div>

        <Input 
            label="Confirm Password" 
            name="confirmPassword"
            type={showConfirmPassword ? "text" : "password"} 
            value={confirmPassword}
            onChange={onChange}
            placeholder="••••••••" 
            className="bg-background/50"
            error={fieldErrors.confirmPassword || (passwordsMismatch ? 'Passwords do not match.' : '')}
            success={passwordsMatch}
            successMessage="Passwords match ✓"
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

        <div className="py-1">
            <div className="flex items-center gap-2 text-sm text-text-muted">
                <input
                    type="checkbox"
                    checked={acceptedTerms}
                    onChange={(e) => {
                        setAcceptedTerms(e.target.checked);
                        if (fieldErrors.terms) {
                            setFieldErrors((prev) => ({ ...prev, terms: '' }));
                        }
                    }}
                    className="rounded border-white/10 bg-background/50 text-primary focus:ring-primary"
                    id="terms"
                />
                <label htmlFor="terms">
                    I agree to the <Link href="#" className="text-primary hover:text-white">Terms of Service</Link> and <Link href="#" className="text-primary hover:text-white">Privacy Policy</Link>
                </label>
            </div>
            {fieldErrors.terms && (
                <p className="mt-1 text-xs text-red-400">{fieldErrors.terms}</p>
            )}
        </div>

        <Button className="w-full" disabled={isLoading}>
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
