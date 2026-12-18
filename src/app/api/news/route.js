import { NextResponse } from 'next/server';

const TOPIC_QUERIES = {
    all: 'badminton BWF tournament',
    bwf: 'BWF World Tour badminton',
    india: 'India badminton PV Sindhu Lakshya Sen Satwik Chirag',
    tips: 'badminton training tips technique'
};

function decodeEntities(str = '') {
    return str
        .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/<[^>]*>/g, '')
        .trim();
}

function parseRssItems(xml = '') {
    const items = [];
    const itemRegex = /<item>([\s\S]*?)<\/item>/g;
    let match;

    while ((match = itemRegex.exec(xml)) !== null) {
        const block = match[1];
        const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/);
        const linkMatch = block.match(/<link>([\s\S]*?)<\/link>/);
        const pubDateMatch = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/);
        const sourceMatch = block.match(/<source[^>]*>([\s\S]*?)<\/source>/);
        const descMatch = block.match(/<description>([\s\S]*?)<\/description>/);

        const rawTitle = decodeEntities(titleMatch?.[1] || '');
        const source = decodeEntities(sourceMatch?.[1] || 'Sports News');
        // Google News titles often end with " - Source Name"
        const cleanTitle = rawTitle.endsWith(` - ${source}`)
            ? rawTitle.slice(0, -(` - ${source}`).length).trim()
            : rawTitle;

        const link = decodeEntities(linkMatch?.[1] || '');
        const pubDate = pubDateMatch?.[1]?.trim() || '';
        const summary = decodeEntities(descMatch?.[1] || '');

        if (cleanTitle && link) {
            const parsedDate = pubDate ? new Date(pubDate) : null;
            const publishedAt = parsedDate && !Number.isNaN(parsedDate.getTime())
                ? parsedDate.toISOString()
                : new Date().toISOString();
            items.push({
                id: Buffer.from(link).toString('base64').slice(0, 24),
                title: cleanTitle,
                link,
                source,
                publishedAt,
                summary: summary && summary !== rawTitle ? summary.slice(0, 220) : ''
            });
        }

        if (items.length >= 18) break;
    }

    return items;
}

// GET /api/news?topic=all|bwf|india|tips
export async function GET(req) {
    try {
        const { searchParams } = new URL(req.url);
        const topic = searchParams.get('topic') || 'all';
        const query = TOPIC_QUERIES[topic] || TOPIC_QUERIES.all;

        const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-IN&gl=IN&ceid=IN:en`;

        const response = await fetch(rssUrl, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (compatible; PlayNexaNewsBot/1.0)'
            },
            next: { revalidate: 900 } // Cache for 15 minutes
        });

        if (!response.ok) {
            throw new Error(`Upstream news feed returned ${response.status}`);
        }

        const xml = await response.text();
        const articles = parseRssItems(xml);

        return NextResponse.json({
            success: true,
            topic,
            count: articles.length,
            updatedAt: new Date().toISOString(),
            data: articles
        });
    } catch (error) {
        console.error('Live badminton news fetch error:', error);
        return NextResponse.json(
            {
                success: false,
                message: 'Live news feed is temporarily unavailable. Please try again shortly.',
                data: []
            },
            { status: 502 }
        );
    }
}
