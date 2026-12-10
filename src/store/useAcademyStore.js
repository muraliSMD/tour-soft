import { create } from 'zustand';
import api from '@/lib/axios';

const CACHE_TTL_MS = 30_000; // 30 seconds

const useAcademyStore = create((set, get) => ({
    academies: [],
    notifications: [],
    isLoading: false,
    lastFetchedAcademies: 0,
    lastFetchedNotifications: 0,
    _academiesPromise: null,
    _notificationsPromise: null,

    fetchAcademies: async ({ force = false, isPublic = false } = {}) => {
        const state = get();
        const now = Date.now();

        if (!force && !isPublic && state.academies.length > 0 && now - state.lastFetchedAcademies < CACHE_TTL_MS) {
            return state.academies;
        }
        if (!force && !isPublic && state._academiesPromise) {
            return state._academiesPromise;
        }

        const reqPromise = api
            .get(isPublic ? '/academies?public=true' : '/academies')
            .then((res) => {
                const list = res.data?.data || [];
                set({
                    academies: list,
                    isLoading: false,
                    lastFetchedAcademies: Date.now(),
                    _academiesPromise: null
                });
                return list;
            })
            .catch((err) => {
                set({ isLoading: false, _academiesPromise: null });
                throw err;
            });

        set({ isLoading: state.academies.length === 0, _academiesPromise: reqPromise });
        return reqPromise;
    },

    fetchNotifications: async ({ force = false } = {}) => {
        const state = get();
        const now = Date.now();

        if (!force && state.lastFetchedNotifications > 0 && now - state.lastFetchedNotifications < CACHE_TTL_MS) {
            return state.notifications;
        }
        if (!force && state._notificationsPromise) {
            return state._notificationsPromise;
        }

        const reqPromise = api
            .get('/notifications')
            .then((res) => {
                const list = res.data?.data || [];
                set({
                    notifications: list,
                    lastFetchedNotifications: Date.now(),
                    _notificationsPromise: null
                });
                return list;
            })
            .catch(() => {
                set({ _notificationsPromise: null });
                return [];
            });

        set({ _notificationsPromise: reqPromise });
        return reqPromise;
    },

    invalidate: () => set({ lastFetchedAcademies: 0, lastFetchedNotifications: 0 })
}));

export default useAcademyStore;
