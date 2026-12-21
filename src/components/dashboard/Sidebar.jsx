"use client";

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import useAuthStore from '@/store/useAuthStore';
import useAcademyStore from '@/store/useAcademyStore';
import { dashboardPath } from '@/lib/routes';

const GridIcon = () => (
    <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
    </svg>
);

const TrophyIcon = () => (
    <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
         <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
);

const UsersIcon = () => (
    <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
    </svg>
);

const SettingsIcon = () => (
    <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
    </svg>
);

const LogoutIcon = () => (
    <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
    </svg>
);

const Sidebar = ({ isOpen }) => {
    const { logout, user, activeTenantSlug } = useAuthStore();
    const { notifications } = useAcademyStore();
    const to = (subpath = '') => dashboardPath(subpath, user, activeTenantSlug);
    const unreadSupportCount = (notifications || []).filter(
        (n) => !n.isRead && (n.type === 'support_ticket' || n.type === 'support_reply')
    ).length;

    const handleLogout = () => {
        logout();
    };

    return (
        <aside 
            className={`
                fixed inset-y-0 left-0 bg-surface border-r border-white/5 z-40 flex flex-col transition-transform duration-300 ease-in-out
                ${isOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
                ${isOpen ? 'w-64' : 'w-64 md:w-20'}
            `}
        >
            <div className={`flex items-center h-20 px-4 border-b border-white/5 ${isOpen ? 'justify-start' : 'justify-center'}`}>
                <Link href="/" className="flex items-center">
                    {isOpen ? (
                        <Image
                            src="/images/logo/play-nexa-logo.png"
                            alt="PlayNexa"
                            width={210}
                            height={70}
                            className="h-12 w-auto max-w-[210px] rounded-lg object-contain animate-fade-in"
                            priority
                        />
                    ) : (
                        <Image
                            src="/images/logo/play-nexa-favicon.png"
                            alt="PlayNexa"
                            width={44}
                            height={44}
                            className="w-11 h-11 rounded-xl object-contain flex-shrink-0"
                            priority
                        />
                    )}
                </Link>
            </div>

            <div className="flex-1 flex flex-col pt-6 px-3 gap-2 overflow-y-auto">
                
                {/* Dashboard / Overview - Visible to Admin/Owner/Referee */}
                {user && user.role !== 'player' && user.role !== 'user' && (
                    <Link href={to('')} className={`flex items-center gap-3 px-3 py-2 text-text-muted hover:text-white hover:bg-white/5 rounded-lg transition-colors ${!isOpen && 'justify-center'}`}>
                        <GridIcon />
                        {isOpen && <span className="font-medium whitespace-nowrap">Overview</span>}
                    </Link>
                )}

                {/* Platform Owner Links (Focused: Academies, Academy Admins, Upcoming Tournaments, Demo Requests) */}
                {user && user.role === 'owner' && (
                    <>
                        <Link href={to('/academies')} className={`flex items-center gap-3 px-3 py-2 text-text-muted hover:text-white hover:bg-white/5 rounded-lg transition-colors ${!isOpen && 'justify-center'}`}>
                            <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                            </svg>
                            {isOpen && <span className="font-medium whitespace-nowrap">Academies</span>}
                        </Link>

                        <Link href={to('/users')} className={`flex items-center gap-3 px-3 py-2 text-text-muted hover:text-white hover:bg-white/5 rounded-lg transition-colors ${!isOpen && 'justify-center'}`}>
                            <UsersIcon />
                            {isOpen && <span className="font-medium whitespace-nowrap">Academy Admins</span>}
                        </Link>

                        <Link href={to('/tournaments')} className={`flex items-center gap-3 px-3 py-2 text-text-muted hover:text-white hover:bg-white/5 rounded-lg transition-colors ${!isOpen && 'justify-center'}`}>
                            <TrophyIcon />
                            {isOpen && <span className="font-medium whitespace-nowrap">Upcoming Tournaments</span>}
                        </Link>

                        <Link href={to('/player/directory')} className={`flex items-center gap-3 px-3 py-2 text-text-muted hover:text-white hover:bg-white/5 rounded-lg transition-colors ${!isOpen && 'justify-center'}`}>
                            <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                            </svg>
                            {isOpen && <span className="font-medium whitespace-nowrap">Players Directory</span>}
                        </Link>

                        <Link href={to('/demo-requests')} className={`flex items-center gap-3 px-3 py-2 text-text-muted hover:text-white hover:bg-white/5 rounded-lg transition-colors ${!isOpen && 'justify-center'}`}>
                            <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                            </svg>
                            {isOpen && <span className="font-medium whitespace-nowrap">Demo Requests</span>}
                        </Link>

                        <Link href={to('/support')} className={`relative flex items-center gap-3 px-3 py-2 text-text-muted hover:text-white hover:bg-white/5 rounded-lg transition-colors ${!isOpen && 'justify-center'}`}>
                            <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 5.636l-3.536 3.536m0 5.656l3.536 3.536M9.172 9.172L5.636 5.636m3.536 9.192l-3.536 3.536M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-5 0a4 4 0 11-8 0 4 4 0 018 0z" />
                            </svg>
                            {isOpen && (
                                <span className="font-medium whitespace-nowrap flex-1 flex items-center justify-between gap-2">
                                    <span>Support Tickets</span>
                                    {unreadSupportCount > 0 && (
                                        <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-red-500 text-white text-[11px] font-bold inline-flex items-center justify-center">
                                            {unreadSupportCount}
                                        </span>
                                    )}
                                </span>
                            )}
                            {!isOpen && unreadSupportCount > 0 && (
                                <span className="absolute top-1 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[10px] font-bold inline-flex items-center justify-center">
                                    {unreadSupportCount}
                                </span>
                            )}
                        </Link>

                        <Link href={to('/seo')} className={`flex items-center gap-3 px-3 py-2 text-text-muted hover:text-white hover:bg-white/5 rounded-lg transition-colors ${!isOpen && 'justify-center'}`}>
                            <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                            </svg>
                            {isOpen && <span className="font-medium whitespace-nowrap">SEO &amp; Analytics</span>}
                        </Link>
                    </>
                )}

                {/* Academy Admin Management Links */}
                {user && user.role === 'admin' && (
                    <>
                        <Link href={to('/tournaments')} className={`flex items-center gap-3 px-3 py-2 text-text-muted hover:text-white hover:bg-white/5 rounded-lg transition-colors ${!isOpen && 'justify-center'}`}>
                            <TrophyIcon />
                            {isOpen && <span className="font-medium whitespace-nowrap">Tournaments</span>}
                        </Link>

                        <Link
                            href={to('/live-tv')}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`flex items-center gap-3 px-3 py-2 text-red-400 hover:text-red-300 hover:bg-white/5 rounded-lg transition-colors ${!isOpen && 'justify-center'}`}
                        >
                            <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                            </svg>
                            {isOpen && (
                                <span className="font-medium whitespace-nowrap flex items-center gap-2">
                                    Live TV
                                    <span className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                                </span>
                            )}
                        </Link>

                        <Link href={to('/community-tournaments')} className={`flex items-center gap-3 px-3 py-2 text-text-muted hover:text-white hover:bg-white/5 rounded-lg transition-colors ${!isOpen && 'justify-center'}`}>
                            <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
                            </svg>
                            {isOpen && <span className="font-medium whitespace-nowrap">Partner Tournaments</span>}
                        </Link>

                        <Link href={to('/teams')} className={`flex items-center gap-3 px-3 py-2 text-text-muted hover:text-white hover:bg-white/5 rounded-lg transition-colors ${!isOpen && 'justify-center'}`}>
                            <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
                            </svg>
                            {isOpen && <span className="font-medium whitespace-nowrap">Teams</span>}
                        </Link>

                        <Link href={to('/indoor-players')} className={`flex items-center gap-3 px-3 py-2 text-text-muted hover:text-white hover:bg-white/5 rounded-lg transition-colors ${!isOpen && 'justify-center'}`}>
                            <UsersIcon />
                            {isOpen && <span className="font-medium whitespace-nowrap">Indoor Players</span>}
                        </Link>

                        <Link href={to('/fees')} className={`flex items-center gap-3 px-3 py-2 text-text-muted hover:text-white hover:bg-white/5 rounded-lg transition-colors ${!isOpen && 'justify-center'}`}>
                            <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
                            </svg>
                            {isOpen && <span className="font-medium whitespace-nowrap">Fees Management</span>}
                        </Link>

                        <Link href={to('/player/directory')} className={`flex items-center gap-3 px-3 py-2 text-text-muted hover:text-white hover:bg-white/5 rounded-lg transition-colors ${!isOpen && 'justify-center'}`}>
                            <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                            </svg>
                            {isOpen && <span className="font-medium whitespace-nowrap">Players Directory</span>}
                        </Link>
                        
                        <Link href={to('/attendance/reports')} className={`flex items-center gap-3 px-3 py-2 text-text-muted hover:text-white hover:bg-white/5 rounded-lg transition-colors ${!isOpen && 'justify-center'}`}>
                            <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                            </svg>
                            {isOpen && <span className="font-medium whitespace-nowrap">Attendance Reports</span>}
                        </Link>
                        
                        <Link href={to('/users')} className={`flex items-center gap-3 px-3 py-2 text-text-muted hover:text-white hover:bg-white/5 rounded-lg transition-colors ${!isOpen && 'justify-center'}`}>
                            <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                            </svg>
                            {isOpen && <span className="font-medium whitespace-nowrap">All Users</span>}
                        </Link>

                        <Link href={to('/support')} className={`relative flex items-center gap-3 px-3 py-2 text-text-muted hover:text-white hover:bg-white/5 rounded-lg transition-colors ${!isOpen && 'justify-center'}`}>
                            <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 5.636l-3.536 3.536m0 5.656l3.536 3.536M9.172 9.172L5.636 5.636m3.536 9.192l-3.536 3.536M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-5 0a4 4 0 11-8 0 4 4 0 018 0z" />
                            </svg>
                            {isOpen && (
                                <span className="font-medium whitespace-nowrap flex-1 flex items-center justify-between gap-2">
                                    <span>Support &amp; Help</span>
                                    {unreadSupportCount > 0 && (
                                        <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-red-500 text-white text-[11px] font-bold inline-flex items-center justify-center">
                                            {unreadSupportCount}
                                        </span>
                                    )}
                                </span>
                            )}
                            {!isOpen && unreadSupportCount > 0 && (
                                <span className="absolute top-1 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-red-500 text-white text-[10px] font-bold inline-flex items-center justify-center">
                                    {unreadSupportCount}
                                </span>
                            )}
                        </Link>
                    </>
                )}

                {/* Referee Specific Links */}
                {user?.role === 'referee' && (
                    <>
                        <Link
                            href={to('/referee/matches')}
                            className={`flex items-center gap-3 px-3 py-2 text-text-muted hover:text-white hover:bg-white/5 rounded-lg transition-colors ${!isOpen && 'justify-center'}`}
                        >
                            <TrophyIcon />
                            {isOpen && <span className="font-medium whitespace-nowrap">My Matches</span>}
                        </Link>
                        <Link
                            href={to('/live-tv')}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`flex items-center gap-3 px-3 py-2 text-red-400 hover:text-red-300 hover:bg-white/5 rounded-lg transition-colors ${!isOpen && 'justify-center'}`}
                        >
                            <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                            </svg>
                            {isOpen && <span className="font-medium whitespace-nowrap">Live TV</span>}
                        </Link>
                        <Link
                            href={to('/support')}
                            className={`flex items-center gap-3 px-3 py-2 text-text-muted hover:text-white hover:bg-white/5 rounded-lg transition-colors ${!isOpen && 'justify-center'}`}
                        >
                            <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 5.636l-3.536 3.536m0 5.656l3.536 3.536M9.172 9.172L5.636 5.636m3.536 9.192l-3.536 3.536M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-5 0a4 4 0 11-8 0 4 4 0 018 0z" />
                            </svg>
                            {isOpen && <span className="font-medium whitespace-nowrap">Support &amp; Help</span>}
                        </Link>
                    </>
                )}

                {/* Player Specific Links */}
                {(user?.role === 'user' || user?.role === 'player') && (
                    <>
                        <Link
                            href={to('')}
                            className={`flex items-center gap-3 px-3 py-2 text-text-muted hover:text-white hover:bg-white/5 rounded-lg transition-colors ${!isOpen && 'justify-center'}`}
                        >
                            <GridIcon />
                            {isOpen && <span className="font-medium whitespace-nowrap">Player Dashboard</span>}
                        </Link>

                        <Link
                            href={to('/player/tournaments')}
                            className={`flex items-center gap-3 px-3 py-2 text-text-muted hover:text-white hover:bg-white/5 rounded-lg transition-colors ${!isOpen && 'justify-center'}`}
                        >
                            <TrophyIcon />
                            {isOpen && <span className="font-medium whitespace-nowrap">Explore Tournaments</span>}
                        </Link>

                        <Link
                            href={to('/directory')}
                            className={`flex items-center gap-3 px-3 py-2 text-text-muted hover:text-white hover:bg-white/5 rounded-lg transition-colors ${!isOpen && 'justify-center'}`}
                        >
                            <UsersIcon />
                            {isOpen && <span className="font-medium whitespace-nowrap">Players Directory</span>}
                        </Link>

                        <Link
                            href={to('/profile')}
                            className={`flex items-center gap-3 px-3 py-2 text-text-muted hover:text-white hover:bg-white/5 rounded-lg transition-colors ${!isOpen && 'justify-center'}`}
                        >
                            <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                            </svg>
                            {isOpen && <span className="font-medium whitespace-nowrap">My Profile</span>}
                        </Link>

                        <Link
                            href={to('/support')}
                            className={`flex items-center gap-3 px-3 py-2 text-text-muted hover:text-white hover:bg-white/5 rounded-lg transition-colors ${!isOpen && 'justify-center'}`}
                        >
                            <svg className="w-5 h-5 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 5.636l-3.536 3.536m0 5.656l3.536 3.536M9.172 9.172L5.636 5.636m3.536 9.192l-3.536 3.536M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-5 0a4 4 0 11-8 0 4 4 0 018 0z" />
                            </svg>
                            {isOpen && <span className="font-medium whitespace-nowrap">Support &amp; Help</span>}
                        </Link>
                    </>
                )}
            </div>

            <div className="p-4 border-t border-white/5">
                <button 
                    onClick={handleLogout}
                    className={`flex items-center gap-3 px-3 py-2 mb-2 text-text-muted hover:text-red-400 hover:bg-white/5 rounded-lg transition-colors w-full ${!isOpen && 'justify-center'}`}
                >
                    <LogoutIcon />
                    {isOpen && <span className="font-medium whitespace-nowrap">Logout</span>}
                </button>
                <Link href={to('/settings')} className={`flex items-center gap-3 px-3 py-2 text-text-muted hover:text-white hover:bg-white/5 rounded-lg transition-colors ${!isOpen && 'justify-center'}`}>
                    <SettingsIcon />
                    {isOpen && <span className="font-medium whitespace-nowrap">Settings</span>}
                </Link>
            </div>
        </aside>
    );
};

export default Sidebar;
