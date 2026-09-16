import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import type { TokenResponse } from '../types';

interface AuthState {
  accessToken: string | null;
  refreshToken: string | null;
  refreshTokenExpiresAt: number | null;
  isAuthenticated: boolean;
  isRoleSelected: boolean;
}

const initialState: AuthState = {
  accessToken: null,
  refreshToken: null,
  refreshTokenExpiresAt: null,
  isAuthenticated: false,
  isRoleSelected: false,
};

export const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    setCredentials: (
      state,
      { payload }: PayloadAction<TokenResponse>
    ) => {
      state.accessToken = payload.accessToken;
      state.refreshToken = payload.refreshToken;
      state.refreshTokenExpiresAt = payload.refreshTokenExpiresAt;
      state.isAuthenticated = true;
      state.isRoleSelected = payload.roleSelected;
      // Also save to localStorage
      if (typeof window !== 'undefined') {
        localStorage.setItem('accessToken', payload.accessToken);
        localStorage.setItem('isRoleSelected', payload.roleSelected.toString());
        if (payload.refreshToken) {
          localStorage.setItem('refreshToken', payload.refreshToken);
        }
        if (payload.refreshTokenExpiresAt) {
          localStorage.setItem('refreshTokenExpiresAt', payload.refreshTokenExpiresAt.toString());
        }
      }
    },
    logout: (state) => {
      state.accessToken = null;
      state.refreshToken = null;
      state.refreshTokenExpiresAt = null;
      state.isAuthenticated = false;
      state.isRoleSelected = false;
      if (typeof window !== 'undefined') {
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        localStorage.removeItem('refreshTokenExpiresAt');
        localStorage.removeItem('isRoleSelected');
      }
    },
    setRoleSelected: (state, { payload }: PayloadAction<boolean>) => {
      state.isRoleSelected = payload;
      if (typeof window !== 'undefined') {
        localStorage.setItem('isRoleSelected', payload.toString());
      }
    },
    // Trạng thái khôi phục auth từ localStorage khi app load
    restoreAuth: (state) => {
      if (typeof window !== 'undefined') {
        const token = localStorage.getItem('accessToken');
        const refresh = localStorage.getItem('refreshToken');
        const refreshTokenExpiresAtStr = localStorage.getItem('refreshTokenExpiresAt');
        const isRoleSelectedStr = localStorage.getItem('isRoleSelected');

        if (token) {
          state.accessToken = token;
          state.refreshToken = refresh;
          state.refreshTokenExpiresAt = refreshTokenExpiresAtStr ? Number(refreshTokenExpiresAtStr) : null;
          state.isAuthenticated = true;
          state.isRoleSelected = isRoleSelectedStr === 'true';
        }
      }
    }
  },
});

export const { setCredentials, logout, restoreAuth, setRoleSelected } = authSlice.actions;

export default authSlice.reducer;
