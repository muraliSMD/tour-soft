import { create } from 'zustand';
import api from '@/lib/axios';

const CACHE_TTL_MS = 30_000;

const getActiveTenantKey = () =>
    typeof window !== 'undefined' ? (localStorage.getItem('activeTenantId') || '') : '';

const useAttendanceStore = create((set, get) => ({
    dailyCache: {},   // { 'tenantId::YYYY-MM-DD::batch': { recordsMap, fetchedAt } }
    monthlyCache: {}, // { 'YYYY-MM::batch::tenantId': { data, fetchedAt } }

    fetchDailyAttendance: async (date, batch, { force = false } = {}) => {
        const tenantKey = getActiveTenantKey();
        const key = `${tenantKey}::${date}::${batch}`;
        const cached = get().dailyCache[key];
        if (!force && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
            return cached.recordsMap;
        }

        const res = await api.get(`/attendance?date=${date}&batch=${batch}`);
        const recordsMap = {};
        if (res.data?.records) {
            res.data.records.forEach((r) => {
                const memberId = r.member?._id || r.member;
                if (memberId) recordsMap[memberId] = r.status;
            });
        }

        set((state) => ({
            dailyCache: {
                ...state.dailyCache,
                [key]: { recordsMap, fetchedAt: Date.now() }
            }
        }));

        return recordsMap;
    },

    saveDailyAttendance: async (date, batch, records) => {
        await api.post('/attendance', { date, batch, records });
        const tenantKey = getActiveTenantKey();
        const key = `${tenantKey}::${date}::${batch}`;
        const recordsMap = {};
        records.forEach((r) => {
            recordsMap[r.member] = r.status;
        });

        // Update daily cache immediately and clear monthly cache so reports stay fresh
        set((state) => ({
            dailyCache: {
                ...state.dailyCache,
                [key]: { recordsMap, fetchedAt: Date.now() }
            },
            monthlyCache: {}
        }));
    },

    fetchMonthlyAttendance: async (month, batch, tenantId = '', { force = false } = {}) => {
        const key = `${month}::${batch}::${tenantId}`;
        const cached = get().monthlyCache[key];
        if (!force && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
            return cached.data;
        }

        const tenantQuery = tenantId ? `&tenantId=${tenantId}` : '';
        const res = await api.get(`/attendance?month=${month}&batch=${batch}${tenantQuery}`);
        const data = Array.isArray(res.data) ? res.data : [];

        set((state) => ({
            monthlyCache: {
                ...state.monthlyCache,
                [key]: { data, fetchedAt: Date.now() }
            }
        }));

        return data;
    },

    clearCache: () => set({ dailyCache: {}, monthlyCache: {} })
}));

export default useAttendanceStore;
