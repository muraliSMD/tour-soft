'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Breadcrumbs from '@/components/ui/Breadcrumbs';
import {
    Newspaper,
    RefreshCw,
    ExternalLink,
    Search,
    Calendar,
    AlertCircle,
    BookOpen,
    Sparkles
} from 'lucide-react';

const TOPICS = [
    { id: 'all', label: 'All Badminton' },
    { id: 'bwf', label: 'BWF World Tour' },
    { id: 'india', label: 'India Badminton' },
    { id: 'tips', label: 'Training & Tips' }
];

function formatDate(isoString) {
    if (!isoString) return 'Recent';
    try {
        return new Date(isoString).toLocaleDateString('en-IN', {
            day: 'numeric',
            month: 'short',
            year: 'numeric'
        });
    } catch {
        return 'Recent';
    }
}

export default function BadmintonNewsPage() {
    const [topic, setTopic] = useState('all');
    const [articles, setArticles] = useState([]);
    const [fetchedAt, setFetchedAt] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [searchQuery, setSearchQuery] = useState('');

    const loadNews = useCallback(async (selectedTopic) => {
        setLoading(true);
        setError('');
        try {
            const res = await fetch(`/api/news?topic=${encodeURIComponent(selectedTopic)}`, {
                cache: 'no-store'
            });
            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.message || data.error || 'Unable to load live badminton news.');
            }
            const list = Array.isArray(data.data) ? data.data : (Array.isArray(data.articles) ? data.articles : []);
            setArticles(list);
            setFetchedAt(data.updatedAt || data.fetchedAt || new Date().toISOString());
        } catch (err) {
            setError(err.message || 'Could not reach the live news feed.');
            setArticles([]);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadNews(topic);
    }, [topic, loadNews]);

    const filteredArticles = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) return articles;
        return articles.filter(
            (item) =>
                item.title?.toLowerCase().includes(q) ||
                item.summary?.toLowerCase().includes(q) ||
                item.source?.toLowerCase().includes(q)
        );
    }, [articles, searchQuery]);

    return (
        <div className="min-h-screen bg-background text-white flex flex-col">
            <Navbar />

            <main className="flex-1 pt-24 pb-16">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="mb-6">
                        <Breadcrumbs
                            items={[
                                { label: 'Home', href: '/' },
                                { label: 'Live Badminton News' }
                            ]}
                        />
                    </div>

                    {/* Header Banner */}
                    <div className="rounded-3xl bg-surface border border-white/10 p-6 sm:p-10 mb-8 relative overflow-hidden">
                        <div className="absolute -top-20 -right-20 w-64 h-64 rounded-full bg-secondary/15 blur-3xl pointer-events-none" />
                        <div className="relative z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
                            <div>
                                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/15 border border-primary/35 text-primary text-xs font-semibold uppercase tracking-wider mb-3">
                                    <Sparkles className="w-3.5 h-3.5" />
                                    Live Sports Feed
                                </div>
                                <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight mb-3">
                                    Live <span className="text-primary">Badminton</span> News
                                </h1>
                                <p className="text-gray-400 text-sm sm:text-base max-w-2xl">
                                    Stay updated with the latest BWF World Tour headlines, Indian badminton
                                    champions, tournament results, and coaching insights fetched live.
                                </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-3">
                                <Link href="/badminton">
                                    <Button variant="secondary" size="sm">
                                        <BookOpen className="w-4 h-4 mr-1.5" />
                                        Rules &amp; Guide
                                    </Button>
                                </Link>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => loadNews(topic)}
                                    disabled={loading}
                                >
                                    <RefreshCw className={`w-4 h-4 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
                                    Refresh
                                </Button>
                            </div>
                        </div>
                    </div>

                    {/* Topic Tabs + Search */}
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
                        <div className="flex flex-wrap gap-2">
                            {TOPICS.map((t) => {
                                const active = topic === t.id;
                                return (
                                    <button
                                        key={t.id}
                                        type="button"
                                        onClick={() => setTopic(t.id)}
                                        className={`px-4 py-2 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                                            active
                                                ? 'bg-primary text-[#171717] shadow-lg shadow-primary/20'
                                                : 'bg-surface text-gray-300 border border-white/10 hover:border-secondary/50 hover:text-white'
                                        }`}
                                    >
                                        {t.label}
                                    </button>
                                );
                            })}
                        </div>

                        <div className="relative w-full md:w-72">
                            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Filter headlines..."
                                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-surface border border-white/10 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-primary/60"
                            />
                        </div>
                    </div>

                    {fetchedAt && !loading && !error && (
                        <div className="text-xs text-gray-500 mb-5 flex items-center gap-2">
                            <Newspaper className="w-3.5 h-3.5 text-secondary" />
                            <span>
                                Showing {filteredArticles.length} stories &bull; Updated{' '}
                                {new Date(fetchedAt).toLocaleTimeString('en-IN', {
                                    hour: '2-digit',
                                    minute: '2-digit'
                                })}
                            </span>
                        </div>
                    )}

                    {/* Loading State */}
                    {loading && (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {Array.from({ length: 6 }).map((_, idx) => (
                                <div
                                    key={idx}
                                    className="rounded-2xl bg-surface border border-white/10 p-6 animate-pulse space-y-4"
                                >
                                    <div className="flex justify-between">
                                        <div className="h-5 w-24 bg-white/10 rounded-full" />
                                        <div className="h-4 w-20 bg-white/10 rounded" />
                                    </div>
                                    <div className="h-5 w-full bg-white/10 rounded" />
                                    <div className="h-5 w-4/5 bg-white/10 rounded" />
                                    <div className="h-12 w-full bg-white/5 rounded" />
                                    <div className="h-4 w-32 bg-white/10 rounded" />
                                </div>
                            ))}
                        </div>
                    )}

                    {/* Error State */}
                    {!loading && error && (
                        <Card className="p-8 text-center max-w-xl mx-auto">
                            <AlertCircle className="w-10 h-10 text-primary mx-auto mb-3" />
                            <h2 className="text-lg font-bold text-white mb-2">
                                Live Feed Temporarily Unavailable
                            </h2>
                            <p className="text-sm text-gray-400 mb-5">{error}</p>
                            <Button onClick={() => loadNews(topic)}>
                                <RefreshCw className="w-4 h-4 mr-2" />
                                Try Again
                            </Button>
                        </Card>
                    )}

                    {/* Empty State */}
                    {!loading && !error && filteredArticles.length === 0 && (
                        <Card className="p-10 text-center max-w-xl mx-auto">
                            <Newspaper className="w-10 h-10 text-secondary mx-auto mb-3" />
                            <h2 className="text-lg font-bold text-white mb-2">No matching stories</h2>
                            <p className="text-sm text-gray-400">
                                Try clearing your search filter or switching to another badminton topic.
                            </p>
                        </Card>
                    )}

                    {/* News Articles Grid */}
                    {!loading && !error && filteredArticles.length > 0 && (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {filteredArticles.map((article) => (
                                <Card
                                    key={article.id}
                                    className="p-6 flex flex-col justify-between hover:border-primary/40 transition-colors"
                                >
                                    <div>
                                        <div className="flex items-center justify-between gap-2 mb-3">
                                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-secondary/15 text-secondary border border-secondary/30 truncate max-w-[60%]">
                                                {article.source || 'Badminton News'}
                                            </span>
                                            <span className="inline-flex items-center gap-1 text-xs text-gray-400 shrink-0">
                                                <Calendar className="w-3.5 h-3.5" />
                                                {formatDate(article.publishedAt)}
                                            </span>
                                        </div>

                                        <h2 className="text-base sm:text-lg font-bold text-white leading-snug mb-3 line-clamp-3">
                                            {article.title}
                                        </h2>

                                        {article.summary && (
                                            <p className="text-sm text-gray-400 leading-relaxed line-clamp-3 mb-5">
                                                {article.summary}
                                            </p>
                                        )}
                                    </div>

                                    <a
                                        href={article.link}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline pt-3 border-t border-white/10"
                                    >
                                        Read Full Article
                                        <ExternalLink className="w-3.5 h-3.5" />
                                    </a>
                                </Card>
                            ))}
                        </div>
                    )}
                </div>
            </main>

            <Footer />
        </div>
    );
}
