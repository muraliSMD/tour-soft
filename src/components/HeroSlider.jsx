"use client";

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import Button from '@/components/ui/Button';

const SLIDES = [
    {
        image: '/images/badminton-slide-1.jpg',
        badge: 'Badminton Tournaments',
        title: 'Smash Your Way to the',
        highlight: 'Championship',
        description:
            'Join academy tournaments, track live scores, and climb the all-academy badminton player rankings with ease.',
        ctaText: 'Player Registration',
        ctaHref: '/signup'
    },
    {
        image: '/images/badminton-slide-2.jpg',
        badge: 'Smart Academy Management',
        title: 'Built for Modern',
        highlight: 'Badminton Academies',
        description:
            'Manage morning, evening, and special training batches, daily court-side attendance, and monthly reports in one place.',
        ctaText: 'Player Registration',
        ctaHref: '/signup'
    },
    {
        image: '/images/badminton-slide-3.jpg',
        badge: 'Live Brackets & Doubles',
        title: 'Real-Time Brackets &',
        highlight: 'Live Match Scoring',
        description:
            'Seamless Singles, Doubles, League, and Knockout brackets with instant referee scoring and shareable registration links.',
        ctaText: 'Player Registration',
        ctaHref: '/signup'
    }
];

export default function HeroSlider() {
    const [current, setCurrent] = useState(0);
    const [isPaused, setIsPaused] = useState(false);
    const touchStartX = useRef(0);

    useEffect(() => {
        if (isPaused) return;
        const timer = setInterval(() => {
            setCurrent((prev) => (prev + 1) % SLIDES.length);
        }, 5000);
        return () => clearInterval(timer);
    }, [isPaused]);

    const goPrev = () => setCurrent((prev) => (prev - 1 + SLIDES.length) % SLIDES.length);
    const goNext = () => setCurrent((prev) => (prev + 1) % SLIDES.length);

    const handleTouchStart = (e) => {
        touchStartX.current = e.touches[0].clientX;
    };

    const handleTouchEnd = (e) => {
        const diff = touchStartX.current - e.changedTouches[0].clientX;
        if (Math.abs(diff) > 45) {
            if (diff > 0) goNext();
            else goPrev();
        }
    };

    const activeSlide = SLIDES[current];

    return (
        <section
            className="relative pt-16 overflow-hidden bg-background"
            onMouseEnter={() => setIsPaused(true)}
            onMouseLeave={() => setIsPaused(false)}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
        >
            <div className="relative w-full h-[520px] sm:h-[580px] lg:h-[660px] overflow-hidden">
                {/* Slides */}
                {SLIDES.map((slide, idx) => (
                    <div
                        key={slide.image}
                        className={`absolute inset-0 transition-opacity duration-700 ease-in-out ${
                            idx === current ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
                        }`}
                    >
                        <img
                            src={slide.image}
                            alt={`${slide.title} ${slide.highlight}`}
                            className="w-full h-full object-cover object-center scale-[1.01]"
                        />
                        {/* Charcoal + subtle lavender scrim for crisp text legibility */}
                        <div className="absolute inset-0 bg-gradient-to-r from-[#171717]/95 via-[#171717]/70 to-[#171717]/30" />
                        <div className="absolute inset-0 bg-gradient-to-t from-[#171717] via-transparent to-[#171717]/40" />
                    </div>
                ))}

                {/* Hero Content Overlay */}
                <div className="relative z-20 h-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center">
                    <div className="max-w-2xl space-y-5 sm:space-y-6">
                        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#171717]/70 border border-secondary/40 text-xs sm:text-sm font-medium text-primary backdrop-blur-md">
                            <span className="relative flex h-2 w-2">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
                                <span className="relative inline-flex rounded-full h-2 w-2 bg-primary" />
                            </span>
                            {activeSlide.badge}
                        </div>

                        <h1 className="text-3xl sm:text-5xl md:text-6xl font-extrabold tracking-tight text-white leading-tight">
                            {activeSlide.title}{' '}
                            <span className="text-transparent bg-clip-text bg-gradient-to-r from-primary via-[#fff77a] to-secondary">
                                {activeSlide.highlight}
                            </span>
                        </h1>

                        <p className="text-sm sm:text-lg text-text-muted max-w-xl leading-relaxed">
                            {activeSlide.description}
                        </p>

                        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                            <Link href={activeSlide.ctaHref} className="w-full sm:w-auto">
                                <Button size="lg" className="w-full sm:w-auto">
                                    {activeSlide.ctaText}
                                </Button>
                            </Link>
                        </div>
                    </div>
                </div>

                {/* Prev / Next Arrows */}
                <button
                    type="button"
                    onClick={goPrev}
                    aria-label="Previous slide"
                    className="hidden sm:flex absolute left-4 lg:left-6 top-1/2 -translate-y-1/2 z-30 w-11 h-11 rounded-full bg-[#171717]/70 hover:bg-[#171717]/90 border border-white/15 hover:border-primary/60 text-white hover:text-primary items-center justify-center backdrop-blur-md transition-all"
                >
                    <ChevronLeft size={22} />
                </button>
                <button
                    type="button"
                    onClick={goNext}
                    aria-label="Next slide"
                    className="hidden sm:flex absolute right-4 lg:right-6 top-1/2 -translate-y-1/2 z-30 w-11 h-11 rounded-full bg-[#171717]/70 hover:bg-[#171717]/90 border border-white/15 hover:border-primary/60 text-white hover:text-primary items-center justify-center backdrop-blur-md transition-all"
                >
                    <ChevronRight size={22} />
                </button>

                {/* Slide Indicators */}
                <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2.5">
                    {SLIDES.map((slide, idx) => (
                        <button
                            key={slide.image}
                            type="button"
                            onClick={() => setCurrent(idx)}
                            aria-label={`Go to slide ${idx + 1}`}
                            className={`h-2.5 rounded-full transition-all duration-300 ${
                                idx === current
                                    ? 'w-9 bg-primary shadow-[0_0_12px_rgba(255,242,26,0.7)]'
                                    : 'w-2.5 bg-white/30 hover:bg-secondary'
                            }`}
                        />
                    ))}
                </div>
            </div>
        </section>
    );
}
