import api from './axios';

/**
 * Fetch notifications from the backend without stale browser caching.
 */
export const fetchNotificationsRequest = async () => {
    const { data } = await api.get('/notifications', {
        params: { _t: Date.now() },
        headers: { 'Cache-Control': 'no-cache' }
    });
    if (data?.status === false) {
        throw new Error(data.message || 'Failed to load notifications');
    }
    return Array.isArray(data?.data?.notifications) ? data.data.notifications : [];
};

/**
 * Mark a single notification as read (with POST fallback if PUT is blocked by a proxy)
 * and notify the header badge listener.
 */
export const markNotificationReadRequest = async (id) => {
    let response;
    try {
        response = await api.put(`/notifications/${id}/read`, {});
    } catch (err) {
        if (err?.response?.status === 405 || !err?.response) {
            response = await api.post(`/notifications/${id}/read`, {});
        } else {
            throw err;
        }
    }
    if (response?.data?.status === false) {
        throw new Error(response.data.message || 'Failed to mark notification as read');
    }
    window.dispatchEvent(new CustomEvent('notifications:updated', {
        detail: {
            readId: id,
            unreadCount: response?.data?.data?.unreadCount
        }
    }));
    return response?.data;
};

/**
 * Mark all notifications as read (with POST fallback if PUT is blocked by a proxy)
 * and notify the header badge listener.
 */
export const markAllNotificationsReadRequest = async () => {
    let response;
    try {
        response = await api.put('/notifications/read-all', {});
    } catch (err) {
        if (err?.response?.status === 405 || !err?.response) {
            response = await api.post('/notifications/read-all', {});
        } else {
            throw err;
        }
    }
    if (response?.data?.status === false) {
        throw new Error(response.data.message || 'Failed to mark all notifications as read');
    }
    window.dispatchEvent(new CustomEvent('notifications:updated', {
        detail: {
            readAll: true,
            unreadCount: response?.data?.data?.unreadCount ?? 0
        }
    }));
    return response?.data;
};
