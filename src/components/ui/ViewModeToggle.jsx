"use client";

import React from 'react';
import { LayoutGrid, List } from 'lucide-react';

export default function ViewModeToggle({ value = 'grid', onChange }) {
    return (
        <div
            className="inline-flex items-center rounded-lg bg-surface-highlight border border-white/10 p-0.5"
            role="group"
            aria-label="View mode"
        >
            <button
                type="button"
                onClick={() => onChange('grid')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    value === 'grid'
                        ? 'bg-primary text-[#171717] shadow-sm'
                        : 'text-text-muted hover:text-white'
                }`}
                title="Grid view"
            >
                <LayoutGrid className="w-3.5 h-3.5" />
                <span>Grid</span>
            </button>
            <button
                type="button"
                onClick={() => onChange('list')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                    value === 'list'
                        ? 'bg-primary text-[#171717] shadow-sm'
                        : 'text-text-muted hover:text-white'
                }`}
                title="List view"
            >
                <List className="w-3.5 h-3.5" />
                <span>List</span>
            </button>
        </div>
    );
}
