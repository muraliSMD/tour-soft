"use client";

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Eye, EyeOff } from 'lucide-react';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Card from '@/components/ui/Card';
import Loader from '@/components/ui/Loader';
import useAuthStore from '@/store/useAuthStore';

export default function SignupPage() {
  const router = useRouter();
  const { register, isLoading, isError, isSuccess, message, user } = useAuthStore();

  const [formData, setFormData] = useState({
      name: '',
      email: '',
      password: '',
      confirmPassword: '',
  });

  const { name, email, password, confirmPassword } = formData;
  const [passwordError, setPasswordError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  useEffect(() => {
    if (user || isSuccess) {
        router.push('/dashboard');
    }
  }, [user, isSuccess, router]);

  const onChange = (e) => {
      setFormData((prevState) => ({
          ...prevState,
          [e.target.name]: e.target.value,
      }));
  };

  const onSubmit = async (e) => {
      e.preventDefault();
      setPasswordError('');
      
      if (password !== confirmPassword) {
          setPasswordError('Passwords do not match');
          return;
      }
      
      await register({ name, email, password });
  };

  return (
    <Card className="p-8 backdrop-blur-xl bg-surface/80 border-white/10 shadow-2xl">
      <div className="mb-6 text-center">
        <h1 className="text-2xl font-bold text-white">Create an Player Account</h1>
        <p className="text-text-muted mt-2">Start seeing upcoming tournamnets and players list </p>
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
            <input type="checkbox" className="rounded border-white/10 bg-background/50 text-primary focus:ring-primary" id="terms" required />
            <label htmlFor="terms">
                I agree to the <Link href="#" className="text-primary hover:text-white">Terms of Service</Link> and <Link href="#" className="text-primary hover:text-white">Privacy Policy</Link>
            </label>
        </div>

        <Button className="w-full" disabled={isLoading}>
            {isLoading ? <Loader size="small" /> : 'Create Account'}
        </Button>
      </form>

       <p className="mt-8 text-center text-sm text-text-muted">
        Already have an account?{' '}
        <Link href="/login" className="font-medium text-primary hover:text-primary-glow transition-colors">
            Sign in
        </Link>
      </p>
    </Card>
  );
}
