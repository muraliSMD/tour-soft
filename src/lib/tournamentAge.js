export const BADMINTON_AGE_CATEGORIES = [
    { value: 'Open Age', label: 'Open Age (All Ages)', description: 'No age restriction' },
    { value: 'U-9', label: 'U-9 (Under 9)', description: 'Players below 9 years' },
    { value: 'U-11', label: 'U-11 (Under 11)', description: 'Players below 11 years' },
    { value: 'U-13', label: 'U-13 (Under 13)', description: 'Players below 13 years' },
    { value: 'U-15', label: 'U-15 (Under 15)', description: 'Players below 15 years' },
    { value: 'U-17', label: 'U-17 (Under 17)', description: 'Players below 17 years' },
    { value: 'U-19', label: 'U-19 (Under 19)', description: 'Players below 19 years' },
    { value: 'Seniors (19+)', label: 'Seniors (19+)', description: 'Players aged 19 years and above' },
    { value: 'Veterans (35+)', label: 'Veterans (35+)', description: 'Players aged 35 years and above' },
    { value: 'Veterans (45+)', label: 'Veterans (45+)', description: 'Players aged 45 years and above' }
];

/**
 * Parse an age category string into a concrete numeric rule.
 * Returns null if unrestricted (e.g. "Open Age").
 */
export function parseAgeRule(ageCategory) {
    if (!ageCategory || typeof ageCategory !== 'string') return null;
    const trimmed = ageCategory.trim();
    if (!trimmed || trimmed.toLowerCase() === 'open age' || trimmed.toLowerCase() === 'open') {
        return null;
    }

    // Match "U-17", "U17", "Under 17", "Under-15"
    const underMatch = trimmed.match(/^(?:u|under)[-\s]*(\d{1,2})$/i);
    if (underMatch) {
        return { type: 'under', limit: Number(underMatch[1]), label: trimmed };
    }

    // Match "Seniors (19+)", "Veterans (35+)", "35+"
    const minMatch = trimmed.match(/(\d{1,2})\s*\+/);
    if (minMatch) {
        return { type: 'min', limit: Number(minMatch[1]), label: trimmed };
    }

    return null;
}

export function isAgeRestrictedCategory(ageCategory) {
    return parseAgeRule(ageCategory) !== null;
}

/**
 * Calculate exact completed age in years on a reference date (defaults to today).
 */
export function calculateAgeOnDate(dobInput, referenceDate = new Date()) {
    if (!dobInput) return null;
    const dob = dobInput instanceof Date ? dobInput : new Date(dobInput);
    if (Number.isNaN(dob.getTime())) return null;

    const ref = referenceDate instanceof Date ? referenceDate : new Date(referenceDate);
    const refDate = Number.isNaN(ref.getTime()) ? new Date() : ref;

    let age = refDate.getUTCFullYear() - dob.getUTCFullYear();
    const monthDiff = refDate.getUTCMonth() - dob.getUTCMonth();
    if (monthDiff < 0 || (monthDiff === 0 && refDate.getUTCDate() < dob.getUTCDate())) {
        age -= 1;
    }
    return age;
}

/**
 * Validate whether a player's DOB (or numeric age) satisfies a tournament's age category.
 */
export function validatePlayerAgeForCategory({ dob, age, ageCategory, referenceDate }) {
    const rule = parseAgeRule(ageCategory);
    if (!rule) {
        return { valid: true, age: null };
    }

    let computedAge = null;
    if (dob) {
        computedAge = calculateAgeOnDate(dob, referenceDate || new Date());
        if (computedAge === null || computedAge < 3 || computedAge > 110) {
            return {
                valid: false,
                age: computedAge,
                message: 'Please enter a valid date of birth.'
            };
        }
    } else if (age !== undefined && age !== null && age !== '') {
        const parsed = Number(age);
        if (!Number.isFinite(parsed) || parsed < 3 || parsed > 110) {
            return { valid: false, age: null, message: 'Please enter a valid age.' };
        }
        computedAge = Math.floor(parsed);
    } else {
        return {
            valid: false,
            age: null,
            message: `Date of birth is required for the ${ageCategory} age category.`
        };
    }

    if (rule.type === 'under' && computedAge >= rule.limit) {
        return {
            valid: false,
            age: computedAge,
            message: `Player age (${computedAge}) is not eligible for ${ageCategory} (must be under ${rule.limit}).`
        };
    }

    if (rule.type === 'min' && computedAge < rule.limit) {
        return {
            valid: false,
            age: computedAge,
            message: `Player age (${computedAge}) is not eligible for ${ageCategory} (must be ${rule.limit} or older).`
        };
    }

    return { valid: true, age: computedAge };
}
