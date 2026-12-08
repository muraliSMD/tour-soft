import { create } from 'zustand';
import api from '@/lib/axios';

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

const useAuthStore = create((set) => ({
    user: getStoredUser(),
    activeTenantId: getInitialTenantId(),
    isError: false,
    isSuccess: false,
    isLoading: false,
    message: '',

    setActiveTenant: (tenantId) => {
        if (typeof window !== 'undefined') {
            if (tenantId) {
                localStorage.setItem('activeTenantId', tenantId);
            } else {
                localStorage.removeItem('activeTenantId');
            }
        }
        set({ activeTenantId: tenantId || null });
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
                set({
                    user: response.data,
                    activeTenantId: response.data.tenantId || null,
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

                set({
                    user: response.data,
                    activeTenantId: nextTenantId,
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
        set({ user: null, activeTenantId: null });
    }
}));

export default useAuthStore;
