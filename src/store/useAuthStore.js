import { create } from 'zustand';
import api from '@/lib/axios';
import { getPlayerSlug } from '@/lib/routes';

const getStoredUser = () => {
    if (typeof window === 'undefined') return null;
    try {
        return JSON.parse(localStorage.getItem('user'));
    } catch {
        return null;
    }
};

const getInitialTenantId = () => {
    if (typeof window === 'undefined') return null;
    const storedUser = getStoredUser();
    if (storedUser && storedUser.role !== 'owner' && storedUser.tenantId) {
        return storedUser.tenantId;
    }
    return localStorage.getItem('activeTenantId') || storedUser?.tenantId || null;
};

const getInitialTenantSlug = () => {
    if (typeof window === 'undefined') return null;
    const storedUser = getStoredUser();
    if (storedUser?.role === 'player' || storedUser?.role === 'user') {
        return storedUser.academySlug || getPlayerSlug(storedUser.name);
    }
    if (storedUser && storedUser.role !== 'owner' && storedUser.academySlug) {
        return storedUser.academySlug;
    }
    return localStorage.getItem('activeTenantSlug') || storedUser?.academySlug || null;
};

const useAuthStore = create((set) => ({
    user: getStoredUser(),
    activeTenantId: getInitialTenantId(),
    activeTenantSlug: getInitialTenantSlug(),
    isError: false,
    isSuccess: false,
    isLoading: false,
    message: '',

    setActiveTenant: (tenantId, slug = null) => {
        if (typeof window !== 'undefined') {
            if (tenantId) {
                localStorage.setItem('activeTenantId', tenantId);
            } else {
                localStorage.removeItem('activeTenantId');
            }
            if (slug) {
                localStorage.setItem('activeTenantSlug', slug);
            } else {
                localStorage.removeItem('activeTenantSlug');
            }
        }
        set({ activeTenantId: tenantId || null, activeTenantSlug: slug || null });
    },

    register: async (userData) => {
        set({ isLoading: true, isError: false, message: '' });
        try {
            const response = await api.post('/auth/register', userData);
            if (response.data) {
                localStorage.setItem('user', JSON.stringify(response.data));
                if (response.data.tenantId) {
                    localStorage.setItem('activeTenantId', response.data.tenantId);
                }
                const nextSlug = response.data.role === 'player'
                    ? (response.data.academySlug || getPlayerSlug(response.data.name))
                    : (response.data.academySlug || null);
                if (nextSlug) {
                    localStorage.setItem('activeTenantSlug', nextSlug);
                }

                set({
                    user: response.data,
                    activeTenantId: response.data.tenantId || null,
                    activeTenantSlug: nextSlug,
                    isSuccess: true,
                    isLoading: false
                });
            }
            return response.data;
        } catch (error) {
            const message = error.response?.data?.message || error.message;
            set({ isError: true, message, isLoading: false });
            throw error;
        }
    },

    login: async (userData) => {
        set({ isLoading: true, isError: false, message: '' });
        try {
            const response = await api.post('/auth/login', userData);
            if (response.data) {
                localStorage.setItem('user', JSON.stringify(response.data));
                const nextTenantId = response.data.role === 'owner'
                    ? (localStorage.getItem('activeTenantId') || null)
                    : (response.data.tenantId || null);

                if (nextTenantId) {
                    localStorage.setItem('activeTenantId', nextTenantId);
                } else {
                    localStorage.removeItem('activeTenantId');
                }

                const nextSlug = response.data.role === 'owner'
                    ? (localStorage.getItem('activeTenantSlug') || response.data.academySlug || 'platform')
                    : (response.data.academySlug || (response.data.role === 'player' ? getPlayerSlug(response.data.name) : null));

                if (nextSlug) {
                    localStorage.setItem('activeTenantSlug', nextSlug);
                } else {
                    localStorage.removeItem('activeTenantSlug');
                }

                set({
                    user: response.data,
                    activeTenantId: nextTenantId,
                    activeTenantSlug: nextSlug,
                    isSuccess: true,
                    isLoading: false
                });
            }
            return response.data;
        } catch (error) {
            const message = error.response?.data?.message || error.message;
            set({ isError: true, message, isLoading: false });
            throw error;
        }
    },

    logout: () => {
        localStorage.removeItem('user');
        localStorage.removeItem('activeTenantId');
        localStorage.removeItem('activeTenantSlug');
        set({ user: null, activeTenantId: null, activeTenantSlug: null });
    }
}));

export default useAuthStore;
