"use client";

import { useState, useEffect, useSyncExternalStore } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Sidebar from "@/components/dashboard/Sidebar";
import Topbar from "@/components/dashboard/Topbar";
import Breadcrumbs from "@/components/ui/Breadcrumbs";
import useAuthStore from '@/store/useAuthStore';

const emptySubscribe = () => () => {};

export default function DashboardLayout({ children }) {
    const isMounted = useSyncExternalStore(emptySubscribe, () => true, () => false);
    const [sidebarOverride, setSidebarOverride] = useState(null);
    const { user } = useAuthStore();
    const router = useRouter();
    const pathname = usePathname();
    const [lastMobilePath, setLastMobilePath] = useState(pathname);

    const isDesktop = isMounted && typeof window !== 'undefined' && window.innerWidth >= 768;
    const isSidebarOpen = sidebarOverride !== null
        ? (isDesktop ? sidebarOverride : (lastMobilePath === pathname ? sidebarOverride : false))
        : isDesktop;

    const toggleSidebar = () => {
        setLastMobilePath(pathname);
        setSidebarOverride(!isSidebarOpen);
    };

    const closeSidebar = () => {
        setLastMobilePath(pathname);
        setSidebarOverride(false);
    };

    useEffect(() => {
        if (isMounted && !user) {
            const target = pathname && pathname !== '/dashboard'
                ? `/login?redirect=${encodeURIComponent(pathname)}`
                : '/login';
            router.replace(target);
        }
    }, [user, router, isMounted, pathname]);

    if (!isMounted) return null;

    if (!user) return null; // Prevent flash of content

    const isLiveTvMonitor = pathname === '/dashboard/live-tv' || pathname?.endsWith('/live-tv');
    if (isLiveTvMonitor) {
        return (
            <div className="min-h-screen bg-[#07090d] text-white">
                {children}
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-background text-text-main flex overflow-x-hidden">
            {/* Sidebar */}
            <Sidebar isOpen={isSidebarOpen} />
            
            {/* Mobile Backdrop */}
            {isSidebarOpen && (
                <div 
                    className="fixed inset-0 bg-black/50 z-30 md:hidden backdrop-blur-sm" 
                    onClick={closeSidebar}
                />
            )}

            {/* Main Content Wrapper */}
            <div className={`flex-1 flex flex-col min-h-screen transition-all duration-300 min-w-0 ${isSidebarOpen ? 'md:pl-64' : 'md:pl-20'}`}>
                
                {/* Topbar */}
                <Topbar 
                    isSidebarOpen={isSidebarOpen} 
                    toggleSidebar={toggleSidebar} 
                />

                {/* Page Content */}
                <main className="flex-1 pt-18 sm:pt-24 pb-6 sm:pb-8 px-3 sm:px-6 lg:px-8 w-full max-w-full overflow-x-hidden">
                    <Breadcrumbs />
                    {children}
                </main>
            </div>
        </div>
    );
}
