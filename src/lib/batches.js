export const BATCH_OPTIONS = [
    { value: 'morning', label: 'Morning', shortLabel: 'Morning' },
    { value: 'evening_1', label: 'Evening (5:00 – 6:30 PM)', shortLabel: '5:00–6:30 PM' },
    { value: 'evening_2', label: 'Evening (6:30 – 8:00 PM)', shortLabel: '6:30–8:00 PM' },
    { value: 'special_training', label: 'Special Training', shortLabel: 'Special Training' }
];

export const BATCH_VALUES = ['morning', 'evening_1', 'evening_2', 'special_training', 'evening'];

export function formatTime12h(timeStr) {
    if (!timeStr || typeof timeStr !== 'string') return '';
    const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!match) return timeStr.trim();
    let hours = parseInt(match[1], 10);
    const minutes = match[2];
    const period = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    return `${hours}:${minutes} ${period}`;
}

export function formatBatchLabel(name, startTime, endTime) {
    const cleanName = String(name || '').trim();
    const start = formatTime12h(startTime);
    const end = formatTime12h(endTime);
    if (start && end) {
        return `${cleanName} (${start} – ${end})`;
    }
    if (start) {
        return `${cleanName} (${start})`;
    }
    return cleanName;
}

export function mergeBatchOptions(customBatches = [], members = []) {
    const options = [...BATCH_OPTIONS];
    const seen = new Set(options.map((o) => o.value));

    for (const b of customBatches || []) {
        const val = b.label || formatBatchLabel(b.name, b.startTime, b.endTime);
        if (val && !seen.has(val)) {
            seen.add(val);
            options.push({
                value: val,
                label: val,
                shortLabel: b.name || val,
                _id: b._id,
                isCustom: true,
                name: b.name,
                startTime: b.startTime,
                endTime: b.endTime
            });
        }
    }

    // Also include any custom batch string already saved on existing members
    for (const m of members || []) {
        const val = m?.batch;
        if (val && val !== 'evening' && !seen.has(val)) {
            seen.add(val);
            options.push({
                value: val,
                label: val,
                shortLabel: val,
                isCustom: true
            });
        }
    }

    return options;
}

export function getBatchLabel(value) {
    if (value === 'evening') return 'Evening (5:00 – 6:30 PM)';
    const found = BATCH_OPTIONS.find((b) => b.value === value);
    return found ? found.label : value || '—';
}

/**
 * Match a member's batch against the selected batch filter
 * (treats legacy 'evening' members as part of 'evening_1' so existing data remains visible).
 */
export function matchesBatch(memberBatch, selectedBatch) {
    if (selectedBatch === 'all') return true;
    if (selectedBatch === 'evening_1' && memberBatch === 'evening') return true;
    return memberBatch === selectedBatch;
}
