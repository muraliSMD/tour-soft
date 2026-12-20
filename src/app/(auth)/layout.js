import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowLeft } from 'lucide-react';

export default function AuthLayout({ children }) {
    return (
        <div className="min-h-screen bg-background flex flex-col items-center justify-center px-3 py-5 sm:p-4 relative overflow-hidden">
            {/* Background Decorations */}
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[800px] bg-primary/10 rounded-full blur-[100px] -z-10 opacity-40" />
            <div className="absolute bottom-0 right-0 w-[600px] h-[600px] bg-secondary/5 rounded-full blur-[120px] -z-10 opacity-30" />

            <div className="w-full max-w-md">
                <div className="text-center mb-4 sm:mb-6">
                    <Link href="/" className="inline-flex items-center justify-center">
                        <Image
                            src="/images/logo/play-nexa-logo.png"
                            alt="PlayNexa"
                            width={260}
                            height={86}
                            className="h-12 sm:h-20 w-auto rounded-xl object-contain"
                            priority
                        />
                    </Link>
                    <div className="mt-2 sm:mt-3">
                        <Link
                            href="/"
                            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium text-text-muted hover:text-primary transition-colors"
                        >
                            <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                            Back to Home
                        </Link>
                    </div>
                </div>
                
                {children}

                <div className="mt-8 text-center text-sm text-text-muted space-y-1">
                    <p>&copy; {new Date().getFullYear()} Play Nexa. All rights reserved.</p>
                    <p>
                        Designed and developed by{' '}
                        <a
                            href="https://nexaifi.com"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-primary hover:underline font-medium"
                        >
                            Nex AI Future Innovation
                        </a>
                    </p>
                </div>
            </div>
        </div>
    );
}
