import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { apiClient, extractErrorMessage } from '../api/client.js';

export const loginThunk = createAsyncThunk('auth/login', async (credentials, { rejectWithValue }) => {
  try {
    const res = await apiClient.post('/auth/login', credentials);
    return res.data.data;
  } catch (err) {
    return rejectWithValue(extractErrorMessage(err, 'Invalid credentials'));
  }
});

export const registerThunk = createAsyncThunk('auth/register', async (payload, { rejectWithValue }) => {
  try {
    const res = await apiClient.post('/auth/register', payload);
    return res.data.data;
  } catch (err) {
    return rejectWithValue(extractErrorMessage(err, 'Registration failed'));
  }
});

export const fetchMeThunk = createAsyncThunk('auth/me', async (_, { rejectWithValue }) => {
  try {
    const res = await apiClient.get('/auth/me');
    return res.data.data;
  } catch (err) {
    return rejectWithValue(extractErrorMessage(err, 'Session expired'));
  }
});

export const logoutThunk = createAsyncThunk('auth/logout', async () => {
  try {
    await apiClient.post('/auth/logout');
  } catch {
    // ignore network errors on logout
  }
});

const initialState = {
  user: null,
  merchant: null,
  customer: null,
  accessToken: localStorage.getItem('ps_access_token') || null,
  loading: false,
  initialized: !localStorage.getItem('ps_access_token'),
  error: null
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setAccessToken(state, action) {
      state.accessToken = action.payload;
      if (action.payload) {
        localStorage.setItem('ps_access_token', action.payload);
      } else {
        localStorage.removeItem('ps_access_token');
      }
    },
    clearAuth(state) {
      state.user = null;
      state.merchant = null;
      state.customer = null;
      state.accessToken = null;
      state.initialized = true;
      localStorage.removeItem('ps_access_token');
    },
    updateAuthEntities(state, action) {
      if (action.payload.user) state.user = action.payload.user;
      if (action.payload.merchant) state.merchant = action.payload.merchant;
      if (action.payload.customer) state.customer = action.payload.customer;
    }
  },
  extraReducers: (builder) => {
    builder
      .addCase(loginThunk.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(loginThunk.fulfilled, (state, action) => {
        state.loading = false;
        state.initialized = true;
        state.user = action.payload.user;
        state.merchant = action.payload.merchant || null;
        state.customer = action.payload.customer || null;
        state.accessToken = action.payload.accessToken;
        localStorage.setItem('ps_access_token', action.payload.accessToken);
      })
      .addCase(loginThunk.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(registerThunk.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(registerThunk.fulfilled, (state, action) => {
        state.loading = false;
        state.initialized = true;
        state.user = action.payload.user;
        state.merchant = action.payload.merchant || null;
        state.customer = action.payload.customer || null;
        state.accessToken = action.payload.accessToken;
        localStorage.setItem('ps_access_token', action.payload.accessToken);
      })
      .addCase(registerThunk.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      })
      .addCase(fetchMeThunk.fulfilled, (state, action) => {
        state.initialized = true;
        state.user = action.payload.user;
        state.merchant = action.payload.merchant || null;
        state.customer = action.payload.customer || null;
      })
      .addCase(fetchMeThunk.rejected, (state) => {
        state.initialized = true;
        state.user = null;
        state.merchant = null;
        state.customer = null;
        state.accessToken = null;
        localStorage.removeItem('ps_access_token');
      })
      .addCase(logoutThunk.fulfilled, (state) => {
        state.user = null;
        state.merchant = null;
        state.customer = null;
        state.accessToken = null;
        state.initialized = true;
        localStorage.removeItem('ps_access_token');
      });
  }
});

export const { setAccessToken, clearAuth, updateAuthEntities } = authSlice.actions;
export default authSlice.reducer;
