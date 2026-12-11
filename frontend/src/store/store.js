import { configureStore } from '@reduxjs/toolkit';
import authReducer, { clearAuth, setAccessToken } from './authSlice.js';
import uiReducer from './uiSlice.js';
import { configureApiAuth } from '../api/client.js';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    ui: uiReducer
  }
});

configureApiAuth({
  tokenGetter: () => store.getState().auth.accessToken,
  refreshedHandler: (token) => store.dispatch(setAccessToken(token)),
  failureHandler: () => store.dispatch(clearAuth())
});
