const mongoose = require('mongoose');

const seoSettingsSchema = new mongoose.Schema(
    {
        key: {
            type: String,
            default: 'global',
            unique: true,
            index: true
        },
        // Google & Analytics Integrations
        googleAnalyticsId: {
            type: String,
            trim: true,
            default: ''
        },
        googleTagManagerId: {
            type: String,
            trim: true,
            default: ''
        },
        googleSearchConsoleCode: {
            type: String,
            trim: true,
            default: ''
        },
        // Additional Webmaster & Tracking
        bingVerificationCode: {
            type: String,
            trim: true,
            default: ''
        },
        metaPixelId: {
            type: String,
            trim: true,
            default: ''
        },
        microsoftClarityId: {
            type: String,
            trim: true,
            default: ''
        },
        // Global Site SEO Metadata
        siteTitle: {
            type: String,
            trim: true,
            default: 'Play Nexa | Premium Tournament Management'
        },
        siteDescription: {
            type: String,
            trim: true,
            default: 'The ultimate platform for organizing and managing multi-sport tournaments with ease and style.'
        },
        siteKeywords: {
            type: String,
            trim: true,
            default: 'badminton tournaments, tournament management, badminton academy, live scores, Play Nexa'
        },
        canonicalBaseUrl: {
            type: String,
            trim: true,
            default: ''
        },
        ogImageUrl: {
            type: String,
            trim: true,
            default: ''
        },
        robotsAllowIndexing: {
            type: Boolean,
            default: true
        },
        // Custom Code Injection (Advanced)
        customHeadCode: {
            type: String,
            default: ''
        },
        customBodyCode: {
            type: String,
            default: ''
        },
        updatedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            default: null
        }
    },
    { timestamps: true }
);

if (process.env.NODE_ENV === 'development' && mongoose.models.SeoSettings) {
    delete mongoose.models.SeoSettings;
}

module.exports = mongoose.models.SeoSettings || mongoose.model('SeoSettings', seoSettingsSchema);
