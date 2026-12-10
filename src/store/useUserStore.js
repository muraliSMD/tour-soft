import { create } from 'zustand';
import api from '@/lib/axios';

const CACHE_TTL_MS = 30_000;

const useUserStore = create((set, get) => ({
    users: [],
    isLoading: false,
    error: '',
    lastFetched: 0,

    fetchUsers: async ({ force = false } = {}) => {
        const state = get();
        if (!force && state.users.length > 0 && Date.now() - state.lastFetched < CACHE_TTL_MS) {
            return state.users;
        }
        set({ isLoading: state.users.length === 0, error: '' });
        try {
            const res = await api.get('/users');
            const list = Array.isArray(res.data) ? res.data : [];
            set({ users: list, isLoading: false, lastFetched: Date.now(), error: '' });
            return list;
        } catch (err) {
            const msg = err.response?.data?.message || 'Failed to load users';
            set({ error: msg, isLoading: false });
            throw err;
        }
    },

    createUser: async (userData) => {
        const res = await api.post('/users', userData);
        set((state) => ({ users: [res.data, ...state.users] }));
        return res.data;
    },

    updateUser: async (id, userData) => {
        const res = await api.put(`/users/${id}`, userData);
        set((state) => ({
            users: state.users.map((u) => (u._id === id ? res.data : u))
        }));
        return res.data;
    },

    toggleUserStatus: async (user) => {
        const nextStatus = user.isActive === false ? true : false;
        // Optimistic update
        set((state) => ({
            users: state.users.map((u) => (u._id === user._id ? { ...u, isActive: nextStatus } : u))
        }));
        try {
            await api.put(`/users/${user._id}`, { isActive: nextStatus });
        } catch (err) {
            // Rollback on error
            set((state) => ({
                users: state.users.map((u) => (u._id === user._id ? { ...u, isActive: !nextStatus } : u))
            }));
            throw err;
        }
    },

    deleteUser: async (id) => {
        await api.delete(`/users/${id}`);
        set((state) => ({
            users: state.users.filter((u) => u._id !== id)
        }));
    },

    invalidate: () => set({ lastFetched: 0 })
}));

export default useUserStore;
