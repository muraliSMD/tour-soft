export default function manifest() {
    return {
        name: 'Play Nexa — Tournament & Academy Management',
        short_name: 'Play Nexa',
        description: 'The ultimate platform for organizing and managing badminton academies, tournaments, and live match scores.',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait-primary',
        background_color: '#171717',
        theme_color: '#171717',
        icons: [
            {
                src: '/icons/icon-192x192.png',
                sizes: '192x192',
                type: 'image/png',
                purpose: 'any maskable'
            },
            {
                src: '/icons/icon-512x512.png',
                sizes: '512x512',
                type: 'image/png',
                purpose: 'any maskable'
            }
        ]
    };
}
