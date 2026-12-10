import axios from 'axios';

const api = axios.create({
    baseURL: '/api', // Relative path for Next.js API Routes
});

// Add Authorization and X-Tenant-Id headers if present
api.interceptors.request.use((config) => {
    if (typeof window !== 'undefined') {
        let user = null;
        try {
            user = JSON.parse(localStorage.getItem('user'));
        } catch {
            user = null;
        }

        if (user && user.token) {
            config.headers.Authorization = `Bearer ${user.token}`;
        }

        // Attach active tenant header for multi-tenant isolation
        const rawTenantId =
            user?.role === 'owner'
                ? localStorage.getItem('activeTenantId')
                : (user?.tenantId || localStorage.getItem('activeTenantId'));
        const activeTenantId =
            rawTenantId && rawTenantId !== 'undefined' && rawTenantId !== 'null'
                ? rawTenantId
                : null;

        if (activeTenantId && !config.headers['X-Tenant-Id']) {
            config.headers['X-Tenant-Id'] = activeTenantId;
        }
    }

    return config;
});

export default api;
