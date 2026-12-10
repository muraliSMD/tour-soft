import { create } from 'zustand';
import api from '@/lib/axios';

const CACHE_TTL_MS = 30_000;

const useMemberStore = create((set, get) => ({
    members: [],
    loading: false,
    error: null,
    lastFetched: 0,
    lastUserId: null,

    fetchMembers: async (userId = null, { force = false } = {}) => {
        const state = get();
        if (
            !force &&
            state.members.length > 0 &&
            state.lastUserId === userId &&
            Date.now() - state.lastFetched < CACHE_TTL_MS
        ) {
            return state.members;
        }
        set({ loading: state.members.length === 0 });
        try {
            const url = userId ? `/members?user=${userId}` : '/members';
            const res = await api.get(url);
            const list = Array.isArray(res.data) ? res.data : [];
            set({ members: list, loading: false, lastFetched: Date.now(), lastUserId: userId, error: null });
            return list;
        } catch (err) {
            set({ error: err.message, loading: false });
            return [];
        }
    },

    addMember: async (data) => {
        try {
            const res = await api.post('/members', data);
            set((state) => ({ members: [...state.members, res.data] }));
            return res.data;
        } catch (err) {
            throw err;
        }
    },

    deleteMember: async (id) => {
        try {
            await api.delete(`/members/${id}`);
            set((state) => ({ members: state.members.filter(m => m._id !== id) }));
        } catch (err) {
            throw err;
        }
    }
}));

export default useMemberStore;
