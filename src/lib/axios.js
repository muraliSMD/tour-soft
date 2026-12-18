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

// Automatically sign out internal users if their academy tenant or account was deactivated
api.interceptors.response.use(
    (response) => response,
    (error) => {
        if (typeof window !== 'undefined') {
            const status = error?.response?.status;
            const msg = String(error?.response?.data?.message || '').toLowerCase();
            const code = error?.response?.data?.code;
            const isDeactivated =
                code === 'TENANT_DEACTIVATED' ||
                msg.includes('academy tenant is deactivated') ||
                msg.includes('academy tenant is currently deactivated') ||
                msg.includes('account is disabled');

            if ((status === 401 || status === 403) && isDeactivated) {
                const isLoginPage = window.location.pathname === '/login';
                if (!isLoginPage) {
                    localStorage.removeItem('user');
                    localStorage.removeItem('activeTenantId');
                    localStorage.removeItem('activeTenantSlug');
                    window.location.href = '/login?deactivated=1';
                }
            }
        }
        return Promise.reject(error);
    }
);

export default api;
