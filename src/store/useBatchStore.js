import { create } from 'zustand';
import api from '@/lib/axios';

const CACHE_TTL_MS = 30_000;

const getActiveTenantKey = () =>
    typeof window !== 'undefined' ? (localStorage.getItem('activeTenantId') || '') : '';

const useBatchStore = create((set, get) => ({
    customBatches: [],
    loading: false,
    lastFetched: 0,
    lastTenantId: '',

    fetchBatches: async ({ force = false } = {}) => {
        const state = get();
        const tenantId = getActiveTenantKey();
        if (
            !force &&
            state.lastTenantId === tenantId &&
            state.lastFetched > 0 &&
            Date.now() - state.lastFetched < CACHE_TTL_MS
        ) {
            return state.customBatches;
        }
        set({ loading: true });
        try {
            const res = await api.get('/batches');
            const list = Array.isArray(res.data) ? res.data : [];
            set({ customBatches: list, loading: false, lastFetched: Date.now(), lastTenantId: tenantId });
            return list;
        } catch {
            set({ loading: false });
            return [];
        }
    },

    addBatch: async ({ name, startTime, endTime }) => {
        const res = await api.post('/batches', { name, startTime, endTime });
        const created = res.data;
        set((state) => ({
            customBatches: [...state.customBatches, created],
            lastFetched: Date.now()
        }));
        return created;
    },

    deleteBatch: async (id) => {
        await api.delete(`/batches/${id}`);
        set((state) => ({
            customBatches: state.customBatches.filter((b) => b._id !== id)
        }));
    }
}));

export default useBatchStore;
