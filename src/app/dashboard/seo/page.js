"use client";

import React, { useEffect, useState } from 'react';
import {
    Search,
    BarChart3,
    Code2,
    Globe,
    CheckCircle2,
    AlertCircle,
    ExternalLink,
    Save,
    ShieldCheck
} from 'lucide-react';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Input from '@/components/ui/Input';
import Loader from '@/components/ui/Loader';
import useAuthStore from '@/store/useAuthStore';
import api from '@/lib/axios';
import { popup } from '@/store/usePopupStore';

const INITIAL_FORM = {
    googleAnalyticsId: '',
    googleTagManagerId: '',
    googleSearchConsoleCode: '',
    bingVerificationCode: '',
    metaPixelId: '',
    microsoftClarityId: '',
    siteTitle: 'Play Nexa | Premium Tournament Management',
    siteDescription:
        'The ultimate platform for organizing and managing multi-sport tournaments with ease and style.',
    siteKeywords:
        'badminton tournaments, tournament management, badminton academy, live scores, Play Nexa',
    canonicalBaseUrl: '',
    ogImageUrl: '',
    robotsAllowIndexing: true,
    customHeadCode: '',
    customBodyCode: ''
};

export default function SuperAdminSeoPage() {
    const { user } = useAuthStore();
    const [formData, setFormData] = useState(INITIAL_FORM);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [activeTab, setActiveTab] = useState('tracking'); // 'tracking' | 'metadata' | 'custom'
    const [lastUpdated, setLastUpdated] = useState(null);
    const [statusBanner, setStatusBanner] = useState({ type: '', text: '' });

    useEffect(() => {
        if (!user || user.role !== 'owner') {
            setLoading(false);
            return;
        }

        let cancelled = false;
        const fetchSeo = async () => {
            try {
                const res = await api.get('/seo');
                const data = res.data?.data;
                if (!cancelled && data) {
                    setFormData({
                        ...INITIAL_FORM,
                        ...data
                    });
                    if (data.updatedAt) setLastUpdated(data.updatedAt);
                }
            } catch (err) {
                if (!cancelled) {
                    setStatusBanner({
                        type: 'error',
                        text: err.response?.data?.message || 'Failed to load SEO settings.'
                    });
                }
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        fetchSeo();
        return () => {
            cancelled = true;
        };
    }, [user]);

    if (loading) {
        return <Loader text="Loading SEO & Analytics Settings..." />;
    }

    if (user?.role !== 'owner') {
        return (
            <Card className="p-10 text-center max-w-lg mx-auto">
                <AlertCircle className="w-10 h-10 text-red-400 mx-auto mb-3" />
                <h2 className="text-xl font-bold text-white mb-2">Super Admin Access Only</h2>
                <p className="text-sm text-text-muted">
                    Only the Platform Owner (Super Admin) can configure global SEO, Google Analytics, Search Console, and Tag Manager codes.
                </p>
            </Card>
        );
    }

    const handleChange = (e) => {
        const { name, value, type, checked } = e.target;
        setFormData((prev) => ({
            ...prev,
            [name]: type === 'checkbox' ? checked : value
        }));
        if (statusBanner.text) setStatusBanner({ type: '', text: '' });
    };

    const handleSave = async (e) => {
        e.preventDefault();
        if (saving) return;
        setSaving(true);
        setStatusBanner({ type: '', text: '' });

        try {
            const res = await api.put('/seo', formData);
            const saved = res.data?.data;
            if (saved) {
                setFormData({ ...INITIAL_FORM, ...saved });
                if (saved.updatedAt) setLastUpdated(saved.updatedAt);
            }
            setStatusBanner({
                type: 'success',
                text: 'SEO & tracking codes saved and applied globally.'
            });
            popup.success('SEO & Analytics settings saved successfully!', 'SEO Updated');
        } catch (err) {
            const msg = err.response?.data?.message || 'Failed to save SEO settings.';
            setStatusBanner({ type: 'error', text: msg });
            popup.error(msg, 'Save Failed');
        } finally {
            setSaving(false);
        }
    };

    const configuredIntegrations = [
        { label: 'Google Analytics', active: Boolean(formData.googleAnalyticsId?.trim()) },
        { label: 'Tag Manager', active: Boolean(formData.googleTagManagerId?.trim()) },
        { label: 'Search Console', active: Boolean(formData.googleSearchConsoleCode?.trim()) },
        { label: 'Bing Webmaster', active: Boolean(formData.bingVerificationCode?.trim()) },
        { label: 'Meta Pixel', active: Boolean(formData.metaPixelId?.trim()) },
        { label: 'Clarity', active: Boolean(formData.microsoftClarityId?.trim()) }
    ];

    return (
        <div className="max-w-5xl mx-auto space-y-6">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <div className="inline-flex items-center gap-2 px-2.5 py-0.5 rounded-full bg-primary/15 border border-primary/30 text-primary text-xs font-semibold mb-2">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Super Admin Portal
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-bold text-white">SEO &amp; Analytics Configuration</h1>
                    <p className="text-sm text-text-muted mt-1">
                        Configure Google Analytics, Google Search Console, Google Tag Manager, site metadata, and custom tracking codes.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <a
                        href="/robots.txt"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-text-muted hover:text-white transition-colors"
                    >
                        robots.txt
                        <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                    <a
                        href="/sitemap.xml"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-text-muted hover:text-white transition-colors"
                    >
                        sitemap.xml
                        <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                </div>
            </div>

            {/* Active Status Pills */}
            <Card className="p-4 border-white/10">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                        {configuredIntegrations.map((item) => (
                            <span
                                key={item.label}
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
                                    item.active
                                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                        : 'bg-white/5 text-text-muted border-white/10'
                                }`}
                            >
                                <span
                                    className={`w-1.5 h-1.5 rounded-full ${
                                        item.active ? 'bg-emerald-400' : 'bg-white/25'
                                    }`}
                                />
                                {item.label}
                            </span>
                        ))}
                    </div>
                    {lastUpdated && (
                        <span className="text-xs text-text-muted">
                            Last saved: {new Date(lastUpdated).toLocaleString('en-IN')}
                        </span>
                    )}
                </div>
            </Card>

            {/* Section Tabs */}
            <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
                <button
                    type="button"
                    onClick={() => setActiveTab('tracking')}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                        activeTab === 'tracking'
                            ? 'bg-primary text-[#171717]'
                            : 'bg-surface text-text-muted hover:text-white border border-white/10'
                    }`}
                >
                    <BarChart3 className="w-4 h-4" />
                    Google &amp; Tracking Codes
                </button>
                <button
                    type="button"
                    onClick={() => setActiveTab('metadata')}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                        activeTab === 'metadata'
                            ? 'bg-primary text-[#171717]'
                            : 'bg-surface text-text-muted hover:text-white border border-white/10'
                    }`}
                >
                    <Globe className="w-4 h-4" />
                    Site Metadata &amp; Indexing
                </button>
                <button
                    type="button"
                    onClick={() => setActiveTab('custom')}
                    className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-colors cursor-pointer ${
                        activeTab === 'custom'
                            ? 'bg-primary text-[#171717]'
                            : 'bg-surface text-text-muted hover:text-white border border-white/10'
                    }`}
                >
                    <Code2 className="w-4 h-4" />
                    Custom Head &amp; Body Code
                </button>
            </div>

            {statusBanner.text && (
                <div
                    className={`p-3.5 rounded-xl border text-sm flex items-center gap-2.5 ${
                        statusBanner.type === 'error'
                            ? 'bg-red-500/10 border-red-500/30 text-red-300'
                            : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                    }`}
                >
                    {statusBanner.type === 'error' ? (
                        <AlertCircle className="w-4 h-4 shrink-0" />
                    ) : (
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                    )}
                    <span>{statusBanner.text}</span>
                </div>
            )}

            <form onSubmit={handleSave} className="space-y-6">
                {/* TAB 1: GOOGLE & TRACKING CODES */}
                {activeTab === 'tracking' && (
                    <div className="space-y-6">
                        <Card className="p-6 space-y-5 border-white/10">
                            <div className="flex items-center gap-2 border-b border-white/5 pb-3">
                                <Search className="w-5 h-5 text-primary" />
                                <div>
                                    <h2 className="text-lg font-bold text-white">Google Integrations</h2>
                                    <p className="text-xs text-text-muted">
                                        Codes entered here are automatically injected into the site&apos;s HTML on every page.
                                    </p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                <div>
                                    <Input
                                        label="Google Analytics (GA4 Measurement ID)"
                                        name="googleAnalyticsId"
                                        value={formData.googleAnalyticsId}
                                        onChange={handleChange}
                                        placeholder="e.g. G-XXXXXXXXXX"
                                    />
                                    <p className="mt-1.5 text-xs text-text-muted">
                                        Loads `gtag.js` automatically across all public and dashboard pages.
                                    </p>
                                </div>

                                <div>
                                    <Input
                                        label="Google Tag Manager (GTM Container ID)"
                                        name="googleTagManagerId"
                                        value={formData.googleTagManagerId}
                                        onChange={handleChange}
                                        placeholder="e.g. GTM-XXXXXXX"
                                    />
                                    <p className="mt-1.5 text-xs text-text-muted">
                                        Injects both the GTM script and the fallback `&lt;noscript&gt;` iframe.
                                    </p>
                                </div>
                            </div>

                            <div>
                                <Input
                                    label="Google Search Console Verification Code"
                                    name="googleSearchConsoleCode"
                                    value={formData.googleSearchConsoleCode}
                                    onChange={handleChange}
                                    placeholder='Paste token or full <meta name="google-site-verification" content="..." /> tag'
                                />
                                <p className="mt-1.5 text-xs text-text-muted">
                                    You can paste either the raw verification token or the full HTML meta tag from Google Search Console — we extract the token automatically.
                                </p>
                            </div>
                        </Card>

                        <Card className="p-6 space-y-5 border-white/10">
                            <div className="border-b border-white/5 pb-3">
                                <h2 className="text-lg font-bold text-white">Additional Webmaster &amp; Analytics Tools</h2>
                                <p className="text-xs text-text-muted">
                                    Optional integrations for Bing, Meta Ads, and heatmaps/session recordings.
                                </p>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                                <div>
                                    <Input
                                        label="Bing Webmaster Verification"
                                        name="bingVerificationCode"
                                        value={formData.bingVerificationCode}
                                        onChange={handleChange}
                                        placeholder="msvalidate.01 token"
                                    />
                                </div>

                                <div>
                                    <Input
                                        label="Meta (Facebook) Pixel ID"
                                        name="metaPixelId"
                                        value={formData.metaPixelId}
                                        onChange={handleChange}
                                        placeholder="e.g. 123456789012345"
                                    />
                                </div>

                                <div>
                                    <Input
                                        label="Microsoft Clarity Project ID"
                                        name="microsoftClarityId"
                                        value={formData.microsoftClarityId}
                                        onChange={handleChange}
                                        placeholder="e.g. abc123xyz"
                                    />
                                </div>
                            </div>
                        </Card>
                    </div>
                )}

                {/* TAB 2: SITE METADATA & INDEXING */}
                {activeTab === 'metadata' && (
                    <Card className="p-6 space-y-5 border-white/10">
                        <div className="border-b border-white/5 pb-3">
                            <h2 className="text-lg font-bold text-white">Global Site Metadata &amp; Search Indexing</h2>
                            <p className="text-xs text-text-muted">
                                Controls default title, meta description, Open Graph preview, canonical base URL, and `robots.txt`.
                            </p>
                        </div>

                        <Input
                            label="Default Site Title"
                            name="siteTitle"
                            value={formData.siteTitle}
                            onChange={handleChange}
                            placeholder="Play Nexa | Premium Tournament Management"
                        />

                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1.5">
                                Meta Description
                            </label>
                            <textarea
                                name="siteDescription"
                                rows={3}
                                value={formData.siteDescription}
                                onChange={handleChange}
                                placeholder="Concise description shown in Google search results (140-160 chars recommended)..."
                                className="w-full bg-surface-highlight border border-white/10 rounded-lg px-4 py-2.5 text-sm text-white focus:ring-2 focus:ring-primary focus:border-transparent outline-none resize-y"
                            />
                            <p className="mt-1 text-xs text-text-muted">
                                {formData.siteDescription?.length || 0} characters (ideal: 120–160 characters).
                            </p>
                        </div>

                        <Input
                            label="Meta Keywords (comma-separated)"
                            name="siteKeywords"
                            value={formData.siteKeywords}
                            onChange={handleChange}
                            placeholder="badminton tournaments, tournament management, live scores"
                        />

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                            <div>
                                <Input
                                    label="Canonical Base URL"
                                    name="canonicalBaseUrl"
                                    value={formData.canonicalBaseUrl}
                                    onChange={handleChange}
                                    placeholder="https://yourdomain.com"
                                />
                                <p className="mt-1 text-xs text-text-muted">
                                    Used for canonical links, Open Graph URLs, `robots.txt`, and `sitemap.xml`.
                                </p>
                            </div>

                            <div>
                                <Input
                                    label="Default Social Share (OG) Image URL"
                                    name="ogImageUrl"
                                    value={formData.ogImageUrl}
                                    onChange={handleChange}
                                    placeholder="https://yourdomain.com/og-image.png"
                                />
                                <p className="mt-1 text-xs text-text-muted">
                                    Displayed when links are shared on WhatsApp, LinkedIn, or Twitter/X.
                                </p>
                            </div>
                        </div>

                        <label className="flex items-start gap-3 p-4 rounded-xl bg-white/[0.03] border border-white/10 cursor-pointer select-none">
                            <input
                                type="checkbox"
                                name="robotsAllowIndexing"
                                checked={Boolean(formData.robotsAllowIndexing)}
                                onChange={handleChange}
                                className="mt-0.5 h-4 w-4 rounded border-white/20 bg-surface-highlight text-primary focus:ring-primary cursor-pointer"
                            />
                            <div>
                                <div className="text-sm font-semibold text-white">
                                    Allow Search Engines to Index Public Pages
                                </div>
                                <div className="text-xs text-text-muted mt-0.5">
                                    When enabled, `robots.txt` allows crawling public pages (tournaments, academies, news) while blocking `/dashboard/` and `/api/`. Uncheck for staging environments.
                                </div>
                            </div>
                        </label>
                    </Card>
                )}

                {/* TAB 3: CUSTOM HEAD & BODY CODE */}
                {activeTab === 'custom' && (
                    <Card className="p-6 space-y-5 border-white/10">
                        <div className="border-b border-white/5 pb-3">
                            <h2 className="text-lg font-bold text-white">Custom Code Injection</h2>
                            <p className="text-xs text-text-muted">
                                Paste any additional verification meta tags, JSON-LD structured data (`&lt;script type=&quot;application/ld+json&quot;&gt;`), or third-party scripts.
                            </p>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1.5">
                                Custom `&lt;head&gt;` Code
                            </label>
                            <textarea
                                name="customHeadCode"
                                rows={7}
                                value={formData.customHeadCode}
                                onChange={handleChange}
                                spellCheck={false}
                                placeholder={'<!-- Example: JSON-LD Schema or extra meta verification tags -->\n<script type="application/ld+json">\n{\n  "@context": "https://schema.org",\n  "@type": "SportsOrganization",\n  "name": "Play Nexa"\n}\n</script>'}
                                className="w-full bg-background border border-white/10 rounded-lg px-4 py-3 text-xs sm:text-sm font-mono text-emerald-300 focus:ring-2 focus:ring-primary focus:border-transparent outline-none resize-y leading-relaxed"
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-text-muted mb-1.5">
                                Custom `&lt;body&gt;` Code
                            </label>
                            <textarea
                                name="customBodyCode"
                                rows={6}
                                value={formData.customBodyCode}
                                onChange={handleChange}
                                spellCheck={false}
                                placeholder={'<!-- Example: Chat widget or custom analytics snippet -->'}
                                className="w-full bg-background border border-white/10 rounded-lg px-4 py-3 text-xs sm:text-sm font-mono text-emerald-300 focus:ring-2 focus:ring-primary focus:border-transparent outline-none resize-y leading-relaxed"
                            />
                        </div>
                    </Card>
                )}

                {/* Save Footer */}
                <div className="flex items-center justify-end gap-3 pt-2">
                    <Button type="submit" disabled={saving}>
                        <Save className="w-4 h-4 mr-1.5" />
                        {saving ? 'Saving SEO Settings...' : 'Save SEO & Analytics Settings'}
                    </Button>
                </div>
            </form>
        </div>
    );
}
