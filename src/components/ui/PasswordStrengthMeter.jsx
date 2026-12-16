"use client";

import React from 'react';
import { Check, Circle } from 'lucide-react';

export function evaluatePasswordStrength(password = '') {
    const val = String(password || '');
    const checks = {
        length: val.length >= 6,
        goodLength: val.length >= 8,
        upper: /[A-Z]/.test(val),
        lower: /[a-z]/.test(val),
        number: /\d/.test(val),
        symbol: /[^A-Za-z0-9]/.test(val)
    };

    if (!val) {
        return { score: 0, label: '', color: '', textColor: '', checks };
    }

    let score = 0;
    if (checks.length) score += 1;
    if (checks.goodLength && (checks.upper || checks.lower)) score += 1;
    if (checks.number && checks.upper && checks.lower) score += 1;
    if (checks.symbol && checks.goodLength) score += 1;

    if (score <= 1) {
        return { score: 1, label: 'Weak', color: 'bg-red-500', textColor: 'text-red-400', checks };
    }
    if (score === 2) {
        return { score: 2, label: 'Fair', color: 'bg-yellow-500', textColor: 'text-yellow-400', checks };
    }
    if (score === 3) {
        return { score: 3, label: 'Good', color: 'bg-blue-500', textColor: 'text-blue-400', checks };
    }
    return { score: 4, label: 'Strong', color: 'bg-green-500', textColor: 'text-green-400', checks };
}

export default function PasswordStrengthMeter({ password = '' }) {
    if (!password) return null;

    const { score, label, color, textColor, checks } = evaluatePasswordStrength(password);

    const items = [
        { key: 'length', ok: checks.length, text: '6+ chars' },
        { key: 'upper', ok: checks.upper, text: 'Uppercase' },
        { key: 'number', ok: checks.number, text: 'Number' },
        { key: 'symbol', ok: checks.symbol, text: 'Symbol' }
    ];

    return (
        <div className="mt-2 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
                <span className="text-text-muted">Password strength</span>
                <span className={`font-semibold ${textColor}`}>{label}</span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
                {[1, 2, 3, 4].map((level) => (
                    <div
                        key={level}
                        className={`h-1.5 rounded-full transition-colors ${
                            score >= level ? color : 'bg-white/10'
                        }`}
                    />
                ))}
            </div>
            <div className="flex flex-wrap gap-x-3 gap-y-1 pt-0.5">
                {items.map((item) => (
                    <span
                        key={item.key}
                        className={`inline-flex items-center gap-1 text-[11px] ${
                            item.ok ? 'text-green-400' : 'text-text-muted'
                        }`}
                    >
                        {item.ok ? <Check className="w-3 h-3" /> : <Circle className="w-2.5 h-2.5 opacity-50" />}
                        {item.text}
                    </span>
                ))}
            </div>
        </div>
    );
}
