import { getSeoSettings } from '@/lib/seoSettings';

export const dynamic = 'force-dynamic';

export default async function robots() {
    const seo = await getSeoSettings();
    const baseUrl = (seo.canonicalBaseUrl || process.env.NEXT_PUBLIC_SITE_URL || '').replace(/\/+$/, '');

    if (seo.robotsAllowIndexing === false) {
        return {
            rules: {
                userAgent: '*',
                disallow: '/'
            }
        };
    }

    return {
        rules: [
            {
                userAgent: '*',
                allow: '/',
                disallow: ['/dashboard/', '/api/', '/login', '/signup', '/forgot-password', '/verify-email']
            }
        ],
        ...(baseUrl ? { sitemap: `${baseUrl}/sitemap.xml` } : {})
    };
}
