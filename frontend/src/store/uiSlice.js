import { createSlice } from '@reduxjs/toolkit';

let nextToastId = 1;

const uiSlice = createSlice({
  name: 'ui',
  initialState: {
    toasts: [],
    notifications: [],
    unreadCount: 0,
    lastRealtimeTick: 0
  },
  reducers: {
    addToast(state, action) {
      const id = nextToastId++;
      state.toasts.push({
        id,
        type: action.payload.type || 'info',
        title: action.payload.title || '',
        message: action.payload.message || ''
      });
    },
    removeToast(state, action) {
      state.toasts = state.toasts.filter((t) => t.id !== action.payload);
    },
    setNotifications(state, action) {
      state.notifications = action.payload.notifications || [];
      state.unreadCount = action.payload.unreadCount || 0;
    },
    pushRealtimeNotification(state, action) {
      state.notifications.unshift(action.payload);
      state.notifications = state.notifications.slice(0, 30);
      state.unreadCount += 1;
      state.lastRealtimeTick = Date.now();
    },
    bumpRealtimeTick(state) {
      state.lastRealtimeTick = Date.now();
    }
  }
});

export const {
  addToast,
  removeToast,
  setNotifications,
  pushRealtimeNotification,
  bumpRealtimeTick
} = uiSlice.actions;

export default uiSlice.reducer;
