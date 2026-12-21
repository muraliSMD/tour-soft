import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import connectDB from '@/lib/db';
import SeoSettings from '@/models/SeoSettings';
import { protect } from '@/lib/auth';
import { DEFAULT_SEO_SETTINGS, extractVerificationToken } from '@/lib/seoSettings';

function requireOwner(user) {
    if (!user || user.role !== 'owner') {
        const err = new Error('Forbidden: Super Admin (Owner) access required');
        err.status = 403;
        throw err;
    }
}

// GET /api/seo (Owner only)
export async function GET(req) {
    try {
        const user = await protect(req);
        requireOwner(user);
        await connectDB();

        const doc = await SeoSettings.findOne({ key: 'global' }).lean();
        if (!doc) {
            return NextResponse.json({
                success: true,
                data: { ...DEFAULT_SEO_SETTINGS }
            });
        }

        return NextResponse.json({
            success: true,
            data: {
                ...DEFAULT_SEO_SETTINGS,
                ...doc
            }
        });
    } catch (error) {
        const status =
            error.status ||
            (error.message?.includes('Not authorized') ? 401 : 500);
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}

// PUT /api/seo (Owner only)
export async function PUT(req) {
    try {
        const user = await protect(req);
        requireOwner(user);
        await connectDB();

        const body = await req.json();

        const googleAnalyticsId = String(body.googleAnalyticsId || '').trim();
        const googleTagManagerId = String(body.googleTagManagerId || '').trim();
        const googleSearchConsoleCode = extractVerificationToken(body.googleSearchConsoleCode);
        const bingVerificationCode = extractVerificationToken(body.bingVerificationCode);
        const metaPixelId = String(body.metaPixelId || '').trim();
        const microsoftClarityId = String(body.microsoftClarityId || '').trim();
        const siteTitle = String(body.siteTitle || '').trim() || DEFAULT_SEO_SETTINGS.siteTitle;
        const siteDescription = String(body.siteDescription || '').trim() || DEFAULT_SEO_SETTINGS.siteDescription;
        const siteKeywords = String(body.siteKeywords || '').trim();
        const canonicalBaseUrl = String(body.canonicalBaseUrl || '').trim().replace(/\/+$/, '');
        const ogImageUrl = String(body.ogImageUrl || '').trim();
        const robotsAllowIndexing =
            typeof body.robotsAllowIndexing === 'boolean' ? body.robotsAllowIndexing : true;
        const customHeadCode = typeof body.customHeadCode === 'string' ? body.customHeadCode.trim() : '';
        const customBodyCode = typeof body.customBodyCode === 'string' ? body.customBodyCode.trim() : '';

        if (googleAnalyticsId && !/^(G-[A-Z0-9]+|UA-\d+-\d+|AW-[A-Z0-9]+)$/i.test(googleAnalyticsId)) {
            return NextResponse.json(
                { message: 'Invalid Google Analytics ID format (expected e.g. G-XXXXXXXXXX)' },
                { status: 400 }
            );
        }

        if (googleTagManagerId && !/^GTM-[A-Z0-9]+$/i.test(googleTagManagerId)) {
            return NextResponse.json(
                { message: 'Invalid Google Tag Manager ID format (expected e.g. GTM-XXXXXXX)' },
                { status: 400 }
            );
        }

        if (metaPixelId && !/^\d{5,20}$/.test(metaPixelId)) {
            return NextResponse.json(
                { message: 'Invalid Meta Pixel ID (expected numeric ID)' },
                { status: 400 }
            );
        }

        if (canonicalBaseUrl && !/^https?:\/\/.+/i.test(canonicalBaseUrl)) {
            return NextResponse.json(
                { message: 'Canonical Base URL must start with http:// or https://' },
                { status: 400 }
            );
        }

        const updated = await SeoSettings.findOneAndUpdate(
            { key: 'global' },
            {
                $set: {
                    key: 'global',
                    googleAnalyticsId,
                    googleTagManagerId,
                    googleSearchConsoleCode,
                    bingVerificationCode,
                    metaPixelId,
                    microsoftClarityId,
                    siteTitle,
                    siteDescription,
                    siteKeywords,
                    canonicalBaseUrl,
                    ogImageUrl,
                    robotsAllowIndexing,
                    customHeadCode,
                    customBodyCode,
                    updatedBy: user._id
                }
            },
            { upsert: true, new: true, runValidators: true }
        ).lean();

        try {
            revalidatePath('/', 'layout');
            revalidatePath('/robots.txt');
            revalidatePath('/sitemap.xml');
        } catch {
            // Ignore revalidation errors in non-request contexts
        }

        return NextResponse.json({
            success: true,
            message: 'SEO & tracking settings saved successfully.',
            data: {
                ...DEFAULT_SEO_SETTINGS,
                ...updated
            }
        });
    } catch (error) {
        console.error('Error saving SEO settings:', error);
        const status =
            error.status ||
            (error.message?.includes('Not authorized') ? 401 : 500);
        return NextResponse.json({ message: error.message || 'Server error' }, { status });
    }
}
