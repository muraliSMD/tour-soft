"use client";

import React, { useState } from 'react';
import { Copy, Check, Share2, ExternalLink, MessageCircle, X } from 'lucide-react';
import Button from '@/components/ui/Button';

function buildShareData(tournamentId, tournament) {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const slugOrId = tournament?.slug || tournamentId;
    const url = `${origin}/register/${slugOrId}`;
    const title = tournament?.title || 'Tournament Registration';
    const academyName = tournament?.academy?.name ? ` hosted by ${tournament.academy.name}` : '';
    const dateStr = tournament?.startDate
        ? ` on ${new Date(tournament.startDate).toLocaleDateString()}`
        : '';
    const eventStr = tournament?.event ? ` (${tournament.event})` : '';
    const text = `Register for ${title}${eventStr}${academyName}${dateStr}! Sign up here: ${url}`;
    return { url, title, text };
}

async function copyTextSafe(text) {
    if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
    }
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
    return true;
}

export function ShareRegistrationCard({ tournamentId, tournament }) {
    const [copied, setCopied] = useState(false);
    const { url, title, text } = buildShareData(tournamentId, tournament);

    const handleCopy = async () => {
        try {
            await copyTextSafe(url);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch (err) {
            console.error('Copy failed', err);
        }
    };

    const handleNativeShare = async () => {
        if (typeof navigator !== 'undefined' && navigator.share) {
            try {
                await navigator.share({ title, text, url });
            } catch {
                // User cancelled native share
            }
        } else {
            handleCopy();
        }
    };

    const whatsappHref = `https://wa.me/?text=${encodeURIComponent(text)}`;

    return (
        <div className="space-y-3">
            <div className="flex gap-2">
                <input
                    readOnly
                    value={url}
                    onClick={(e) => e.target.select()}
                    className="bg-surface-highlight border border-white/10 rounded-lg px-3 py-2 text-xs sm:text-sm text-text-muted w-full focus:outline-none focus:border-primary/50 truncate"
                />
                <button
                    type="button"
                    onClick={handleCopy}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium border transition-colors flex-shrink-0 ${
                        copied
                            ? 'bg-green-500/15 border-green-500/30 text-green-400'
                            : 'bg-white/5 hover:bg-white/10 border-white/10 text-white'
                    }`}
                    title="Copy registration link"
                >
                    {copied ? <Check size={15} /> : <Copy size={15} />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
            </div>

            <div className="flex flex-wrap gap-2">
                <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex-1 min-w-[110px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-green-500/10 hover:bg-green-500/20 text-green-400 border border-green-500/20 transition-colors"
                >
                    <MessageCircle size={14} />
                    WhatsApp
                </a>

                <button
                    type="button"
                    onClick={handleNativeShare}
                    className="flex-1 min-w-[100px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-primary/15 hover:bg-primary/25 text-primary border border-primary/25 transition-colors"
                >
                    <Share2 size={14} />
                    Share
                </button>

                <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-white/5 hover:bg-white/10 text-text-muted hover:text-white border border-white/10 transition-colors"
                    title="Preview public registration page"
                >
                    <ExternalLink size={14} />
                    Preview
                </a>
            </div>
        </div>
    );
}

export function ShareRegistrationButton({ tournamentId, tournament }) {
    const [open, setOpen] = useState(false);

    return (
        <>
            <Button
                variant="secondary"
                size="sm"
                onClick={() => setOpen(true)}
                className="inline-flex items-center gap-1.5"
            >
                <Share2 size={15} />
                Share Link
            </Button>

            {open && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm"
                    onClick={(e) => {
                        if (e.target === e.currentTarget) setOpen(false);
                    }}
                >
                    <div className="bg-surface border border-white/10 rounded-xl w-full max-w-md p-5 sm:p-6 shadow-2xl space-y-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <h3 className="text-lg font-bold text-white">Share Registration Link</h3>
                                <p className="text-xs text-text-muted mt-0.5">
                                    {tournament?.title || 'Public player registration link'}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setOpen(false)}
                                className="p-1 text-text-muted hover:text-white rounded-lg hover:bg-white/5"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        <ShareRegistrationCard tournamentId={tournamentId} tournament={tournament} />
                    </div>
                </div>
            )}
        </>
    );
}
