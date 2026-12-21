import connectDB from '@/lib/db';
import SeoSettings from '@/models/SeoSettings';

export const DEFAULT_SEO_SETTINGS = {
    googleAnalyticsId: '',
    googleTagManagerId: '',
    googleSearchConsoleCode: '',
    bingVerificationCode: '',
    metaPixelId: '',
    microsoftClarityId: '',
    siteTitle: 'Play Nexa | Premium Tournament Management',
    siteDescription:
        'The ultimate platform for organizing and managing multi-sport tournaments with ease and style.',
    siteKeywords:
        'badminton tournaments, tournament management, badminton academy, live scores, Play Nexa',
    canonicalBaseUrl: '',
    ogImageUrl: '',
    robotsAllowIndexing: true,
    customHeadCode: '',
    customBodyCode: ''
};

/**
 * If an admin pastes a full <meta name="google-site-verification" content="XYZ" /> tag,
 * extract just the content token ("XYZ"). Otherwise return the trimmed value.
 */
export function extractVerificationToken(raw = '') {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return '';
    const match = trimmed.match(/content\s*=\s*["']([^"']+)["']/i);
    return match ? match[1].trim() : trimmed;
}

/**
 * Safely fetch global SEO settings from MongoDB with fallback to defaults.
 */
export async function getSeoSettings() {
    if (!process.env.MONGODB_URI) {
        return { ...DEFAULT_SEO_SETTINGS };
    }
    try {
        await connectDB();
        const doc = await SeoSettings.findOne({ key: 'global' }).lean();
        if (!doc) {
            return { ...DEFAULT_SEO_SETTINGS };
        }
        return {
            ...DEFAULT_SEO_SETTINGS,
            ...doc,
            _id: doc._id ? String(doc._id) : undefined,
            updatedBy: doc.updatedBy ? String(doc.updatedBy) : null
        };
    } catch (error) {
        console.warn('Could not load SEO settings, using defaults:', error?.message || error);
        return { ...DEFAULT_SEO_SETTINGS };
    }
}
