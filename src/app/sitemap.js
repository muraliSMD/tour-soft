import connectDB from '@/lib/db';
import Tournament from '@/models/Tournament';
import Academy from '@/models/Academy';
import { getSeoSettings } from '@/lib/seoSettings';

export const dynamic = 'force-dynamic';

export default async function sitemap() {
    const seo = await getSeoSettings();
    const baseUrl = (seo.canonicalBaseUrl || process.env.NEXT_PUBLIC_SITE_URL || 'https://playnexa.com').replace(/\/+$/, '');

    const staticPaths = [
        { path: '', priority: 1.0, changeFrequency: 'daily' },
        { path: '/tournamentdetails', priority: 0.9, changeFrequency: 'hourly' },
        { path: '/academies', priority: 0.85, changeFrequency: 'daily' },
        { path: '/live', priority: 0.85, changeFrequency: 'always' },
        { path: '/badminton', priority: 0.75, changeFrequency: 'weekly' },
        { path: '/news', priority: 0.75, changeFrequency: 'daily' },
        { path: '/features', priority: 0.7, changeFrequency: 'monthly' },
        { path: '/pricing', priority: 0.7, changeFrequency: 'monthly' },
        { path: '/about', priority: 0.6, changeFrequency: 'monthly' },
        { path: '/contact', priority: 0.6, changeFrequency: 'monthly' }
    ];

    const entries = staticPaths.map((item) => ({
        url: `${baseUrl}${item.path}`,
        lastModified: new Date(),
        changeFrequency: item.changeFrequency,
        priority: item.priority
    }));

    if (!process.env.MONGODB_URI) {
        return entries;
    }

    try {
        await connectDB();
        const [tournaments, academies] = await Promise.all([
            Tournament.find({ status: { $in: ['Draft', 'Active', 'Completed'] } })
                .select('slug _id updatedAt')
                .sort({ updatedAt: -1 })
                .limit(200)
                .lean(),
            Academy.find({ isActive: { $ne: false } })
                .select('slug _id updatedAt')
                .sort({ updatedAt: -1 })
                .limit(200)
                .lean()
        ]);

        tournaments.forEach((t) => {
            entries.push({
                url: `${baseUrl}/tournaments/${t.slug || t._id}`,
                lastModified: t.updatedAt || new Date(),
                changeFrequency: 'daily',
                priority: 0.8
            });
        });

        academies.forEach((a) => {
            entries.push({
                url: `${baseUrl}/academies/${a.slug || a._id}`,
                lastModified: a.updatedAt || new Date(),
                changeFrequency: 'weekly',
                priority: 0.75
            });
        });
    } catch (error) {
        console.warn('Sitemap dynamic fetch skipped:', error?.message || error);
    }

    return entries;
}
