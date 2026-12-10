'use client';

import { useState } from 'react';
import { ChevronDown, HelpCircle } from 'lucide-react';
import Link from 'next/link';

const DEFAULT_FAQS = [
    {
        category: 'Badminton Rules',
        question: 'How does the official 21-point badminton scoring system work?',
        answer: 'Every match is played as the best of 3 games to 21 points using rally-point scoring, meaning a point is awarded on every rally regardless of who served. At 20-all, a player or pair must lead by 2 clear points to win. If the score reaches 29-all, the side that wins the 30th point wins the game.'
    },
    {
        category: 'Badminton Rules',
        question: 'What is the difference between Singles and Doubles court boundaries?',
        answer: 'In Singles, the court is narrower (inner sidelines: 5.18 m wide) and uses the full back boundary line (13.4 m long) for both service and rallies. In Doubles, the court uses the wider outer sidelines (6.1 m wide), but the service must land short of the inner back service line; once returned, the full back line is in play.'
    },
    {
        category: 'Badminton Rules',
        question: 'Which side do I serve from during a match?',
        answer: 'When the server has an even score (0, 2, 4, ...), they serve from the right service court into the diagonally opposite right service court. When the server has an odd score (1, 3, 5, ...), they serve from the left service court diagonally to the left service court. Under BWF rules, the entire shuttle must be below 1.15 m from the court surface at the moment of impact.'
    },
    {
        category: 'Players & Registration',
        question: 'How can players register for tournaments on TourSoft?',
        answer: 'Players can create a free player account via the Player Registration button, explore upcoming tournaments from their dashboard, and register for Singles, Doubles, or Mixed Doubles categories. Academies can also share direct tournament registration links with their players.'
    },
    {
        category: 'Academies & Batches',
        question: 'What training batches and attendance tracking options are supported?',
        answer: 'Academies can organize trainees across Morning, Evening (5:00 - 6:30 PM), Evening (6:30 - 8:00 PM), and Special Training batches. Coaches mark daily Present/Absent attendance with date-aware history and monthly attendance reports.'
    },
    {
        category: 'Tournaments',
        question: 'How are tournament brackets and match schedules managed?',
        answer: 'Organizers can generate knockout brackets automatically from approved registrations, schedule courts and times, record live set scores, and automatically advance winners to the next round.'
    },
    {
        category: 'Getting Started',
        question: 'How can my badminton academy get started or book a demo?',
        answer: 'Academy owners can submit a demo request on our Contact page. Our team will walk you through multi-tenant academy setup, custom academy URLs, attendance tracking, and tournament management.'
    }
];

export default function FaqSection({
    title = 'Frequently Asked Questions',
    subtitle = 'Everything players, parents, and academy coaches need to know about badminton rules and TourSoft.',
    faqs = DEFAULT_FAQS,
    showMoreLink = false
}) {
    const [openIndex, setOpenIndex] = useState(0);

    const toggle = (index) => {
        setOpenIndex((prev) => (prev === index ? -1 : index));
    };

    return (
        <section className="py-16 md:py-24 px-4 sm:px-6 lg:px-8 border-t border-white/10">
            <div className="max-w-4xl mx-auto">
                <div className="text-center mb-10 md:mb-14">
                    <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-secondary/15 border border-secondary/35 text-secondary text-xs font-semibold uppercase tracking-wider mb-4">
                        <HelpCircle className="w-3.5 h-3.5" />
                        Standard FAQ
                    </div>
                    <h2 className="text-3xl sm:text-4xl font-bold text-white tracking-tight mb-3">
                        {title}
                    </h2>
                    <p className="text-gray-400 text-sm sm:text-base max-w-2xl mx-auto">
                        {subtitle}
                    </p>
                </div>

                <div className="space-y-3">
                    {faqs.map((item, idx) => {
                        const isOpen = openIndex === idx;
                        return (
                            <div
                                key={item.question}
                                className={`rounded-2xl border transition-all duration-200 overflow-hidden ${
                                    isOpen
                                        ? 'bg-surface border-primary/50 shadow-lg shadow-primary/5'
                                        : 'bg-surface/70 border-white/10 hover:border-secondary/40'
                                }`}
                            >
                                <button
                                    type="button"
                                    onClick={() => toggle(idx)}
                                    aria-expanded={isOpen}
                                    className="w-full flex items-center justify-between gap-4 text-left px-5 sm:px-6 py-4 sm:py-5 cursor-pointer"
                                >
                                    <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3 min-w-0">
                                        {item.category && (
                                            <span className="inline-flex w-fit shrink-0 text-[11px] font-semibold uppercase tracking-wide px-2.5 py-0.5 rounded-full bg-secondary/15 text-secondary border border-secondary/30">
                                                {item.category}
                                            </span>
                                        )}
                                        <span className="text-sm sm:text-base font-semibold text-white leading-snug">
                                            {item.question}
                                        </span>
                                    </div>
                                    <ChevronDown
                                        className={`w-5 h-5 shrink-0 transition-transform duration-200 ${
                                            isOpen ? 'rotate-180 text-primary' : 'text-gray-400'
                                        }`}
                                    />
                                </button>

                                {isOpen && (
                                    <div className="px-5 sm:px-6 pb-5 pt-0 text-sm sm:text-base text-gray-300 leading-relaxed border-t border-white/5">
                                        <p className="pt-4">{item.answer}</p>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>

                {showMoreLink && (
                    <div className="mt-8 text-center">
                        <p className="text-sm text-gray-400">
                            Want to learn more official court rules and gear tips?{' '}
                            <Link
                                href="/badminton"
                                className="text-primary font-semibold hover:underline"
                            >
                                Read the Complete Badminton Guide &rarr;
                            </Link>
                        </p>
                    </div>
                )}
            </div>
        </section>
    );
}
