export const BATCH_OPTIONS = [
    { value: 'morning', label: 'Morning', shortLabel: 'Morning' },
    { value: 'evening_1', label: 'Evening (5:00 – 6:30 PM)', shortLabel: '5:00–6:30 PM' },
    { value: 'evening_2', label: 'Evening (6:30 – 8:00 PM)', shortLabel: '6:30–8:00 PM' },
    { value: 'special_training', label: 'Special Training', shortLabel: 'Special Training' }
];

export const BATCH_VALUES = ['morning', 'evening_1', 'evening_2', 'special_training', 'evening'];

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
