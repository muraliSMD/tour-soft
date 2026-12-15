"use client";

import React, { useEffect } from 'react';
import { CheckCircle2, XCircle, AlertTriangle, Info, Trash2, X } from 'lucide-react';
import usePopupStore from '@/store/usePopupStore';
import Button from '@/components/ui/Button';

const TYPE_STYLES = {
    success: {
        Icon: CheckCircle2,
        iconBg: 'bg-green-500/15 text-green-400 border-green-500/25',
        cardBorder: 'border-green-500/25',
        confirmVariant: 'primary'
    },
    error: {
        Icon: XCircle,
        iconBg: 'bg-red-500/15 text-red-400 border-red-500/25',
        cardBorder: 'border-red-500/25',
        confirmVariant: 'danger'
    },
    danger: {
        Icon: Trash2,
        iconBg: 'bg-red-500/15 text-red-400 border-red-500/25',
        cardBorder: 'border-red-500/25',
        confirmVariant: 'danger'
    },
    warning: {
        Icon: AlertTriangle,
        iconBg: 'bg-yellow-500/15 text-yellow-400 border-yellow-500/25',
        cardBorder: 'border-yellow-500/25',
        confirmVariant: 'primary'
    },
    info: {
        Icon: Info,
        iconBg: 'bg-blue-500/15 text-blue-400 border-blue-500/25',
        cardBorder: 'border-blue-500/25',
        confirmVariant: 'primary'
    }
};

export default function GlobalPopup() {
    const { isOpen, mode, type, title, message, confirmText, cancelText, close } = usePopupStore();

    useEffect(() => {
        if (!isOpen) return;
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                close(false);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, close]);

    if (!isOpen) return null;

    const style = TYPE_STYLES[type] || TYPE_STYLES.info;
    const Icon = style.Icon;

    return (
        <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="global-popup-title"
            onClick={(e) => {
                if (e.target === e.currentTarget) close(false);
            }}
        >
            <div
                className={`relative w-full max-w-md rounded-2xl bg-surface border ${style.cardBorder} p-6 shadow-2xl`}
            >
                <button
                    type="button"
                    onClick={() => close(false)}
                    aria-label="Close popup"
                    className="absolute top-4 right-4 p-1 text-text-muted hover:text-white rounded-lg hover:bg-white/5 transition-colors cursor-pointer"
                >
                    <X size={18} />
                </button>

                <div className="flex flex-col items-center text-center">
                    <div className={`w-13 h-13 rounded-full border flex items-center justify-center mb-4 ${style.iconBg}`}>
                        <Icon size={26} />
                    </div>

                    {title && (
                        <h3 id="global-popup-title" className="text-lg sm:text-xl font-bold text-white mb-2">
                            {title}
                        </h3>
                    )}

                    {message && (
                        <p className="text-sm text-text-muted leading-relaxed mb-6 whitespace-pre-line">
                            {message}
                        </p>
                    )}

                    <div className="flex items-center justify-center gap-3 w-full">
                        {mode === 'confirm' && (
                            <Button
                                type="button"
                                variant="secondary"
                                className="flex-1"
                                onClick={() => close(false)}
                            >
                                {cancelText}
                            </Button>
                        )}
                        <Button
                            type="button"
                            variant={style.confirmVariant}
                            className={mode === 'confirm' ? 'flex-1' : 'min-w-[120px]'}
                            onClick={() => close(true)}
                            autoFocus
                        >
                            {confirmText}
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
}
