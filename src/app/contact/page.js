"use client";

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle, Calendar, Building2, Phone, Mail, User, MapPin, MessageSquare } from 'lucide-react';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import api from '@/lib/axios';

function ContactFormContent() {
    const searchParams = useSearchParams();
    const initialPlan = searchParams.get('plan') === 'Basic' ? 'Basic' : 'Pro';

    const [form, setForm] = useState({
        name: '',
        email: '',
        phone: '',
        academyName: '',
        city: '',
        plan: initialPlan,
        preferredDate: '',
        message: ''
    });

    const [submitting, setSubmitting] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    const [error, setError] = useState('');
    const [fieldErrors, setFieldErrors] = useState({});

    useEffect(() => {
        const paramPlan = searchParams.get('plan');
        if (paramPlan === 'Basic' || paramPlan === 'Pro') {
            setForm(prev => ({ ...prev, plan: paramPlan }));
        }
    }, [searchParams]);

    const handleChange = (e) => {
        const { name, value } = e.target;
        setForm(prev => ({ ...prev, [name]: value }));
        if (fieldErrors[name]) {
            setFieldErrors(prev => ({ ...prev, [name]: '' }));
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');

        const errs = {};
        if (!form.name.trim()) errs.name = 'Full name is required.';
        if (!form.phone.trim()) errs.phone = 'Phone number is required.';
        if (!form.email.trim()) {
            errs.email = 'Email address is required.';
        } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
            errs.email = 'Please enter a valid email address.';
        }
        if (!form.academyName.trim()) errs.academyName = 'Academy / club name is required.';
        if (!form.city.trim()) errs.city = 'City is required.';
        if (!form.plan) errs.plan = 'Please select a plan.';
        setFieldErrors(errs);
        if (Object.keys(errs).length > 0) return;

        setSubmitting(true);

        try {
            await api.post('/demo-requests', form);
            setSubmitted(true);
        } catch (err) {
            setError(err.response?.data?.message || 'Failed to submit request. Please try again.');
        } finally {
            setSubmitting(false);
        }
    };

    if (submitted) {
        return (
            <Card className="p-8 sm:p-10 text-center max-w-xl mx-auto border-green-500/30">
                <div className="w-16 h-16 mx-auto rounded-full bg-green-500/15 flex items-center justify-center text-green-400 mb-5">
                    <CheckCircle size={36} />
                </div>
                <h2 className="text-2xl font-bold text-white mb-2">Demo Request Received!</h2>
                <p className="text-text-muted text-sm sm:text-base mb-6">
                    Thank you, <strong className="text-white">{form.name}</strong>. Your request for the{' '}
                    <strong className="text-primary">{form.plan}</strong> plan for{' '}
                    <strong className="text-white">{form.academyName}</strong> has been sent to our owner team.
                    We will reach out to you on <strong className="text-white">{form.phone}</strong> shortly to schedule your live demo.
                </p>
                <div className="flex flex-col sm:flex-row justify-center gap-3">
                    <Link href="/">
                        <Button variant="secondary" className="w-full sm:w-auto">Back to Home</Button>
                    </Link>
                    <Link href="/pricing">
                        <Button className="w-full sm:w-auto">View Pricing</Button>
                    </Link>
                </div>
            </Card>
        );
    }

    return (
        <Card className="p-5 sm:p-8 max-w-2xl mx-auto border-white/10">
            <div className="mb-6">
                <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-primary/15 text-primary mb-3">
                    Request a Live Demo
                </span>
                <h1 className="text-2xl sm:text-3xl font-bold text-white">Contact Owner for Setup & Demo</h1>
                <p className="text-sm text-text-muted mt-2">
                    Fill in your academy details below. Our owner team will give you a personalized walkthrough and set up your academy tenant.
                </p>
            </div>

            {error && (
                <div className="mb-5 p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                    {error}
                </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                        <label className="flex items-center gap-1.5 text-sm font-medium text-text-muted mb-1">
                            <User size={14} /> Full Name <span className="text-red-400">*</span>
                        </label>
                        <input
                            type="text"
                            name="name"
                            value={form.name}
                            onChange={handleChange}
                            placeholder="Your full name"
                            className={`w-full bg-background border rounded-lg px-3.5 py-2.5 text-white focus:outline-none ${
                                fieldErrors.name
                                    ? 'border-red-500 focus:border-red-500'
                                    : 'border-white/10 focus:border-primary/60'
                            }`}
                            required
                        />
                        {fieldErrors.name && (
                            <p className="mt-1 text-xs text-red-400">{fieldErrors.name}</p>
                        )}
                    </div>
                    <div>
                        <label className="flex items-center gap-1.5 text-sm font-medium text-text-muted mb-1">
                            <Phone size={14} /> Phone Number <span className="text-red-400">*</span>
                        </label>
                        <input
                            type="tel"
                            name="phone"
                            value={form.phone}
                            onChange={handleChange}
                            placeholder="+91 98765 43210"
                            className={`w-full bg-background border rounded-lg px-3.5 py-2.5 text-white focus:outline-none ${
                                fieldErrors.phone
                                    ? 'border-red-500 focus:border-red-500'
                                    : 'border-white/10 focus:border-primary/60'
                            }`}
                            required
                        />
                        {fieldErrors.phone && (
                            <p className="mt-1 text-xs text-red-400">{fieldErrors.phone}</p>
                        )}
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                        <label className="flex items-center gap-1.5 text-sm font-medium text-text-muted mb-1">
                            <Mail size={14} /> Email Address <span className="text-red-400">*</span>
                        </label>
                        <input
                            type="email"
                            name="email"
                            value={form.email}
                            onChange={handleChange}
                            placeholder="owner@academy.com"
                            className={`w-full bg-background border rounded-lg px-3.5 py-2.5 text-white focus:outline-none ${
                                fieldErrors.email
                                    ? 'border-red-500 focus:border-red-500'
                                    : 'border-white/10 focus:border-primary/60'
                            }`}
                            required
                        />
                        {fieldErrors.email && (
                            <p className="mt-1 text-xs text-red-400">{fieldErrors.email}</p>
                        )}
                    </div>
                    <div>
                        <label className="flex items-center gap-1.5 text-sm font-medium text-text-muted mb-1">
                            <Building2 size={14} /> Academy / Club Name <span className="text-red-400">*</span>
                        </label>
                        <input
                            type="text"
                            name="academyName"
                            value={form.academyName}
                            onChange={handleChange}
                            placeholder="e.g. Ace Badminton Academy"
                            className={`w-full bg-background border rounded-lg px-3.5 py-2.5 text-white focus:outline-none ${
                                fieldErrors.academyName
                                    ? 'border-red-500 focus:border-red-500'
                                    : 'border-white/10 focus:border-primary/60'
                            }`}
                            required
                        />
                        {fieldErrors.academyName && (
                            <p className="mt-1 text-xs text-red-400">{fieldErrors.academyName}</p>
                        )}
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                        <label className="flex items-center gap-1.5 text-sm font-medium text-text-muted mb-1">
                            <MapPin size={14} /> City <span className="text-red-400">*</span>
                        </label>
                        <input
                            type="text"
                            name="city"
                            value={form.city}
                            onChange={handleChange}
                            placeholder="Bangalore"
                            className={`w-full bg-background border rounded-lg px-3.5 py-2.5 text-white focus:outline-none ${
                                fieldErrors.city
                                    ? 'border-red-500 focus:border-red-500'
                                    : 'border-white/10 focus:border-primary/60'
                            }`}
                            required
                        />
                        {fieldErrors.city && (
                            <p className="mt-1 text-xs text-red-400">{fieldErrors.city}</p>
                        )}
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-text-muted mb-1">
                            Interested Plan <span className="text-red-400">*</span>
                        </label>
                        <select
                            name="plan"
                            value={form.plan}
                            onChange={handleChange}
                            className="w-full bg-background border border-white/10 rounded-lg px-3.5 py-2.5 text-white focus:outline-none focus:border-primary/60"
                            required
                        >
                            <option value="Basic">Basic (Free)</option>
                            <option value="Pro">Pro (₹3,999/month)</option>
                        </select>
                    </div>
                    <div>
                        <label className="flex items-center gap-1.5 text-sm font-medium text-text-muted mb-1">
                            <Calendar size={14} /> Preferred Demo Date
                        </label>
                        <input
                            type="date"
                            name="preferredDate"
                            value={form.preferredDate}
                            onChange={handleChange}
                            className="w-full bg-background border border-white/10 rounded-lg px-3.5 py-2.5 text-white focus:outline-none focus:border-primary/60"
                        />
                    </div>
                </div>

                <div>
                    <label className="flex items-center gap-1.5 text-sm font-medium text-text-muted mb-1">
                        <MessageSquare size={14} /> Additional Notes (Optional)
                    </label>
                    <textarea
                        name="message"
                        rows={3}
                        value={form.message}
                        onChange={handleChange}
                        placeholder="Tell us about your academy size, number of courts, or tournament needs..."
                        className="w-full bg-background border border-white/10 rounded-lg px-3.5 py-2.5 text-white focus:outline-none focus:border-primary/60"
                    />
                </div>

                <Button
                    type="submit"
                    size="lg"
                    disabled={submitting}
                    className="w-full justify-center mt-2"
                >
                    {submitting ? 'Submitting Request...' : 'Request Demo with Owner'}
                </Button>
            </form>
        </Card>
    );
}

export default function ContactPage() {
    return (
        <div className="min-h-screen bg-background flex flex-col">
            <Navbar />
            <main className="flex-1 pt-24 pb-16 px-4 sm:px-6 lg:px-8">
                <Suspense fallback={<div className="text-center text-text-muted py-12">Loading form...</div>}>
                    <ContactFormContent />
                </Suspense>
            </main>
            <Footer />
        </div>
    );
}
