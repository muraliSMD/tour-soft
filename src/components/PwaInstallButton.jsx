"use client";

import React, { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Download, X, Share } from 'lucide-react';

export default function PwaInstallButton() {
    const pathname = usePathname();
    const [deferredPrompt, setDeferredPrompt] = useState(null);
    const [isInstalled, setIsInstalled] = useState(false);
    const [isIos, setIsIos] = useState(false);
    const [showHelp, setShowHelp] = useState(false);
    const [mounted, setMounted] = useState(false);

    useEffect(() => {
        if (typeof window === 'undefined') return;

        // Register Service Worker for PWA support
        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.register('/sw.js').catch((err) => {
                console.warn('Service Worker registration failed:', err);
            });
        }

        const standalone =
            window.matchMedia?.('(display-mode: standalone)')?.matches ||
            window.navigator.standalone === true;
        const ua = window.navigator.userAgent || '';
        const iosDevice = /iphone|ipad|ipod/i.test(ua) && !window.MSStream;

        const initTimer = setTimeout(() => {
            setIsInstalled(standalone);
            setIsIos(iosDevice);
            setMounted(true);
        }, 0);

        const handleBeforeInstallPrompt = (e) => {
            e.preventDefault();
            setDeferredPrompt(e);
        };

        const handleAppInstalled = () => {
            setIsInstalled(true);
            setDeferredPrompt(null);
            setShowHelp(false);
        };

        window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
        window.addEventListener('appinstalled', handleAppInstalled);

        return () => {
            clearTimeout(initTimer);
            window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
            window.removeEventListener('appinstalled', handleAppInstalled);
        };
    }, []);

    // Hide when already installed, not yet mounted, or on Live TV broadcast screen
    const isLiveTv = pathname === '/dashboard/live-tv' || pathname?.endsWith('/live-tv');
    if (!mounted || isInstalled || isLiveTv) {
        return null;
    }

    const handleInstallClick = async () => {
        if (deferredPrompt) {
            try {
                deferredPrompt.prompt();
                const { outcome } = await deferredPrompt.userChoice;
                if (outcome === 'accepted') {
                    setIsInstalled(true);
                }
            } catch {
                // Ignore prompt cancellation errors
            } finally {
                setDeferredPrompt(null);
                setShowHelp(false);
            }
            return;
        }
        setShowHelp((prev) => !prev);
    };

    return (
        <div className="fixed bottom-4 right-4 sm:bottom-5 sm:right-5 z-50 flex flex-col items-end gap-2">
            {/* Compact Help Popover when native prompt isn't directly available (e.g. iOS Safari) */}
            {showHelp && (
                <div className="w-64 p-3.5 rounded-2xl bg-surface/95 backdrop-blur-xl border border-primary/35 shadow-2xl text-xs text-text-muted animate-fade-in">
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                        <span className="font-bold text-white text-xs">Install Play Nexa App</span>
                        <button
                            type="button"
                            onClick={() => setShowHelp(false)}
                            className="p-0.5 text-text-muted hover:text-white rounded cursor-pointer"
                            aria-label="Close install instructions"
                        >
                            <X className="w-3.5 h-3.5" />
                        </button>
                    </div>
                    {isIos ? (
                        <p className="leading-relaxed">
                            Tap the <Share className="w-3.5 h-3.5 inline text-primary mx-0.5 -mt-0.5" />{' '}
                            <strong className="text-white">Share</strong> button in Safari, then choose{' '}
                            <strong className="text-white">Add to Home Screen</strong>.
                        </p>
                    ) : (
                        <p className="leading-relaxed">
                            Open your browser menu or address bar and select{' '}
                            <strong className="text-white">Install Play Nexa</strong> /{' '}
                            <strong className="text-white">Add to Home Screen</strong>.
                        </p>
                    )}
                </div>
            )}

            {/* Scrolling / Floating Small Rounded Install Icon */}
            <button
                type="button"
                onClick={handleInstallClick}
                title="Install Play Nexa App"
                aria-label="Install Play Nexa App"
                className="group relative w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-primary hover:bg-[#f0e300] text-[#171717] shadow-[0_4px_20px_rgba(255,242,26,0.4)] hover:shadow-[0_6px_26px_rgba(255,242,26,0.55)] flex items-center justify-center transition-all duration-200 hover:scale-105 active:scale-95 cursor-pointer border-2 border-[#171717]/20"
            >
                <Download className="w-5 h-5 stroke-[2.4]" />
                {deferredPrompt && (
                    <span className="absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full bg-green-400 border-2 border-[#171717] animate-pulse" />
                )}
            </button>
        </div>
    );
}
