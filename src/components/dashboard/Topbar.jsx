"use client";

import React, { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import Button from '@/components/ui/Button';
import useAuthStore from '@/store/useAuthStore';
import useAcademyStore from '@/store/useAcademyStore';

const Topbar = ({ isSidebarOpen, toggleSidebar }) => {
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);
    const [isNotifOpen, setIsNotifOpen] = useState(false);
    const [copiedNotifId, setCopiedNotifId] = useState(null);
    const dropdownRef = useRef(null);
    const notifRef = useRef(null);
    const router = useRouter();
    const { user, logout, activeTenantId, setActiveTenant } = useAuthStore();
    const {
        academies,
        notifications,
        fetchAcademies,
        fetchNotifications,
        markNotificationRead,
        markAllNotificationsRead,
        clearNotification,
        clearAllNotifications
    } = useAcademyStore();
    const unreadCount = notifications.filter((n) => !n.isRead).length;

    // Fetch academies & notifications via cached Zustand store + real-time SSE updates
    useEffect(() => {
        if (!user) return;
        if (user.role === 'owner') {
            fetchAcademies().catch((err) => console.error('Failed to load academies', err));
        }
        fetchNotifications({ force: true });

        let eventSource = null;
        if (typeof window !== 'undefined' && typeof EventSource !== 'undefined') {
            eventSource = new EventSource('/api/public/live/stream');
            eventSource.onmessage = (event) => {
                try {
                    const data = JSON.parse(event.data);
                    if (data.type && data.type !== 'connected') {
                        fetchNotifications({ force: true });
                    }
                } catch {
                    fetchNotifications({ force: true });
                }
            };
        }

        const handleVisibility = () => {
            if (document.visibilityState === 'visible') {
                fetchNotifications({ force: true });
            }
        };
        document.addEventListener('visibilitychange', handleVisibility);

        const poll = setInterval(() => fetchNotifications({ force: true }), 25000);

        return () => {
            if (eventSource) eventSource.close();
            document.removeEventListener('visibilitychange', handleVisibility);
            clearInterval(poll);
        };
    }, [user, activeTenantId, fetchAcademies, fetchNotifications]);

    const handleMarkNotificationRead = (n) => {
        markNotificationRead(n);
    };

    const handleMarkAllRead = () => {
        markAllNotificationsRead();
    };

    const handleClearNotification = (n) => {
        clearNotification(n);
    };

    const handleClearAll = () => {
        clearAllNotifications();
    };

    const handleTenantSwitch = (e) => {
        const nextTenantId = e.target.value || null;
        const selectedAcademy = academies.find(a => a.tenantId === nextTenantId);
        const nextSlug = selectedAcademy?.slug || 'platform';
        setActiveTenant(nextTenantId, nextSlug);
        window.location.href = `/${nextSlug}/dashboard`;
    };

    // Close dropdowns when clicking outside
    useEffect(() => {
        const handleClickOutside = (event) => {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
                setIsDropdownOpen(false);
            }
            if (notifRef.current && !notifRef.current.contains(event.target)) {
                setIsNotifOpen(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const handleLogout = () => {
        logout();
    };

    // Get user initials from name
    const getUserInitials = () => {
        if (!user?.name) return 'U';
        const names = user.name.split(' ');
        if (names.length >= 2) {
            return `${names[0][0]}${names[1][0]}`.toUpperCase();
        }
        return user.name.substring(0, 2).toUpperCase();
    };

    return (
        <header className={`fixed top-0 right-0 h-16 bg-background/80 backdrop-blur-md border-b border-white/5 z-30 flex items-center justify-between px-4 sm:px-6 lg:px-8 transition-all duration-300 left-0 ${isSidebarOpen ? 'md:left-64' : 'md:left-20'}`}>
            <div className="flex items-center gap-2 sm:gap-4 min-w-0">
                 <Button size="sm" variant="ghost" className="md:hidden" onClick={toggleSidebar}>
                     <span className="sr-only">Toggle Sidebar</span>
                     <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                         <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
                     </svg>
                 </Button>

                 <Button size="sm" variant="ghost" className="hidden md:flex" onClick={toggleSidebar}>
                     <svg className={`w-5 h-5 transition-transform duration-300 ${!isSidebarOpen && 'rotate-180'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 19l-7-7 7-7m8 14l-7-7 7-7" />
                     </svg>
                 </Button>

                <span className="hidden sm:inline text-text-muted text-sm font-medium truncate">Dashboard</span>
            </div>
            
            <div className="flex items-center gap-2 sm:gap-4">
                {/* Tenant Switcher for Platform Owner (accessible on all screen sizes) */}
                {user?.role === 'owner' && (
                    <div className="flex items-center gap-1.5 sm:gap-2">
                        <span className="hidden md:inline text-xs text-text-muted uppercase tracking-wider">Tenant:</span>
                        <select
                            value={activeTenantId || ''}
                            onChange={handleTenantSwitch}
                            aria-label="Switch active academy tenant"
                            className="bg-surface border border-white/10 text-white text-xs rounded-lg px-2 py-1.5 focus:outline-none focus:border-primary max-w-[140px] sm:max-w-[210px] truncate"
                        >
                            <option value="">All Academies</option>
                            {academies.filter(a => a.tenantId).map((academy) => (
                                <option key={academy._id} value={academy.tenantId}>
                                    {academy.name} ({academy.tenantId})
                                </option>
                            ))}
                        </select>
                    </div>
                )}

                {/* Locked Tenant Badge for Academy Admin / Referee */}
                {(user?.role === 'admin' || user?.role === 'referee') && user?.tenantId && (
                    <span
                        title="Active Academy Tenant ID"
                        className="inline-flex items-center px-2 py-1 rounded-md bg-white/5 border border-white/10 text-[10px] sm:text-xs font-mono text-text-muted max-w-[110px] sm:max-w-none truncate"
                    >
                        {user.tenantId}
                    </span>
                )}

                {/* Notifications Bell & Dropdown */}
                <div className="relative" ref={notifRef}>
                    <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setIsNotifOpen(!isNotifOpen)}
                        className="relative"
                    >
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                        </svg>
                        {unreadCount > 0 && (
                            <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-primary text-[#171717] text-[10px] font-bold flex items-center justify-center">
                                {unreadCount > 9 ? '9+' : unreadCount}
                            </span>
                        )}
                    </Button>

                    {isNotifOpen && (
                        <div className="absolute right-0 mt-2 w-80 sm:w-96 max-w-[calc(100vw-2rem)] bg-surface/95 backdrop-blur-lg border border-white/10 rounded-lg shadow-xl overflow-hidden z-50">
                            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <span className="text-sm font-semibold text-white">Notifications</span>
                                    <span className="text-[11px] text-text-muted">
                                        {unreadCount > 0 ? `${unreadCount} unread` : `${notifications.length} total`}
                                    </span>
                                </div>
                                {notifications.length > 0 && (
                                    <div className="flex items-center gap-2.5">
                                        {unreadCount > 0 && (
                                            <button
                                                type="button"
                                                onClick={handleMarkAllRead}
                                                className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                                            >
                                                Read all
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            onClick={handleClearAll}
                                            className="text-[11px] font-semibold text-red-400 hover:underline cursor-pointer"
                                        >
                                            Clear all
                                        </button>
                                    </div>
                                )}
                            </div>
                            <div className="max-h-80 overflow-y-auto divide-y divide-white/5">
                                {notifications.length > 0 ? (
                                    notifications.map((n) => {
                                        const shareUrl = n.sharePath && typeof window !== 'undefined'
                                            ? `${window.location.origin}${n.sharePath}`
                                            : '';
                                        const shareText = n.type === 'community_tournament'
                                            ? `Register for ${n.tournamentTitle} hosted by ${n.academyName}! Sign up here: ${shareUrl}`
                                            : '';

                                        return (
                                            <div
                                                key={n.id}
                                                className={`px-4 py-3 hover:bg-white/5 transition-colors ${
                                                    n.isRead ? 'opacity-65' : 'bg-primary/[0.03]'
                                                }`}
                                            >
                                                <div className="flex items-start justify-between gap-2">
                                                    <Link
                                                        href={n.href}
                                                        onClick={() => {
                                                            handleMarkNotificationRead(n);
                                                            setIsNotifOpen(false);
                                                        }}
                                                        className="block flex-1 min-w-0"
                                                    >
                                                        <div className="flex items-center gap-1.5">
                                                            {!n.isRead && (
                                                                <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
                                                            )}
                                                            <p className={`text-xs font-semibold truncate ${n.isRead ? 'text-gray-300' : 'text-primary'}`}>
                                                                {n.title}
                                                            </p>
                                                        </div>
                                                        <p className="text-xs text-white/90 mt-0.5 line-clamp-2">{n.message}</p>
                                                    </Link>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleClearNotification(n)}
                                                        title="Clear notification"
                                                        className="text-xs text-text-muted hover:text-red-400 px-1.5 py-0.5 rounded hover:bg-white/10 cursor-pointer shrink-0"
                                                    >
                                                        ×
                                                    </button>
                                                </div>
                                                {n.type === 'community_tournament' && shareUrl && (
                                                    <div className="flex items-center gap-2 mt-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                navigator.clipboard?.writeText(shareUrl);
                                                                setCopiedNotifId(n.id);
                                                                setTimeout(() => setCopiedNotifId(null), 2000);
                                                            }}
                                                            className="px-2 py-1 rounded text-[11px] font-medium bg-white/10 hover:bg-white/15 text-white transition-colors"
                                                        >
                                                            {copiedNotifId === n.id ? 'Copied ✓' : 'Copy Link'}
                                                        </button>
                                                        <a
                                                            href={`https://wa.me/?text=${encodeURIComponent(shareText)}`}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="px-2 py-1 rounded text-[11px] font-medium bg-green-500/15 hover:bg-green-500/25 text-green-400 transition-colors"
                                                        >
                                                            Share on WhatsApp
                                                        </a>
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })
                                ) : (
                                    <div className="px-4 py-8 text-center text-xs text-text-muted">
                                        All caught up! No pending notifications.
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>
                
                {/* User Profile Dropdown */}
                <div className="relative" ref={dropdownRef}>
                    <button 
                        onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                        className="h-8 w-8 rounded-full bg-gradient-to-r from-primary to-secondary p-[2px] hover:scale-105 transition-transform"
                    >
                        <div className="h-full w-full rounded-full bg-surface flex items-center justify-center">
                            <span className="text-xs font-bold text-white">{getUserInitials()}</span>
                        </div>
                    </button>

                    {/* Dropdown Menu */}
                    {isDropdownOpen && (
                        <div className="absolute right-0 mt-2 w-64 bg-surface/95 backdrop-blur-lg border border-white/10 rounded-lg shadow-xl overflow-hidden animate-fadeIn">
                            {/* User Info */}
                            <div className="px-4 py-3 border-b border-white/10">
                                <p className="text-sm font-medium text-white truncate">{user?.name || 'User'}</p>
                                <p className="text-xs text-text-muted truncate">{user?.email || ''}</p>
                                {user?.role && (
                                    <span className="inline-block mt-2 px-2 py-1 text-xs font-medium rounded-md bg-primary/20 text-primary">
                                        {user.role}
                                    </span>
                                )}
                            </div>

                            {/* Logout Button */}
                            <div className="p-2">
                                <button
                                    onClick={handleLogout}
                                    className="w-full flex items-center gap-3 px-3 py-2 text-sm text-text-muted hover:text-white hover:bg-white/5 rounded-lg transition-all group"
                                >
                                    <svg 
                                        className="w-4 h-4 group-hover:text-red-400 transition-colors" 
                                        fill="none" 
                                        viewBox="0 0 24 24" 
                                        stroke="currentColor"
                                    >
                                        <path 
                                            strokeLinecap="round" 
                                            strokeLinejoin="round" 
                                            strokeWidth={2} 
                                            d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" 
                                        />
                                    </svg>
                                    <span>Logout</span>
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </header>
    );
};

export default Topbar;
