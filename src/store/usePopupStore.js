import { create } from 'zustand';

const initialState = {
    isOpen: false,
    mode: 'alert', // 'alert' | 'confirm'
    type: 'info',  // 'success' | 'error' | 'warning' | 'info' | 'danger'
    title: '',
    message: '',
    confirmText: 'OK',
    cancelText: 'Cancel',
    resolve: null
};

const usePopupStore = create((set, get) => ({
    ...initialState,

    open: (options) => {
        return new Promise((resolve) => {
            const prevResolve = get().resolve;
            if (prevResolve) prevResolve(false);

            set({
                isOpen: true,
                mode: options.mode || 'alert',
                type: options.type || 'info',
                title: options.title || '',
                message: options.message || '',
                confirmText: options.confirmText || (options.mode === 'confirm' ? 'Confirm' : 'OK'),
                cancelText: options.cancelText || 'Cancel',
                resolve
            });
        });
    },

    close: (result = false) => {
        const resolver = get().resolve;
        set({ ...initialState });
        if (resolver) resolver(result);
    }
}));

export const popup = {
    success: (message, title = 'Success') =>
        usePopupStore.getState().open({
            mode: 'alert',
            type: 'success',
            title,
            message,
            confirmText: 'OK'
        }),

    error: (message, title = 'Error') =>
        usePopupStore.getState().open({
            mode: 'alert',
            type: 'error',
            title,
            message,
            confirmText: 'OK'
        }),

    warning: (message, title = 'Warning') =>
        usePopupStore.getState().open({
            mode: 'alert',
            type: 'warning',
            title,
            message,
            confirmText: 'OK'
        }),

    info: (message, title = 'Notice') =>
        usePopupStore.getState().open({
            mode: 'alert',
            type: 'info',
            title,
            message,
            confirmText: 'OK'
        }),

    confirm: ({
        title = 'Confirm Action',
        message = 'Are you sure you want to continue?',
        confirmText = 'Confirm',
        cancelText = 'Cancel',
        type = 'danger'
    } = {}) =>
        usePopupStore.getState().open({
            mode: 'confirm',
            type,
            title,
            message,
            confirmText,
            cancelText
        })
};

export default usePopupStore;
