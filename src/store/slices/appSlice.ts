import { createSlice, PayloadAction } from '@reduxjs/toolkit';

export interface AppState {
  isSidebarOpen: boolean;
  theme: 'light' | 'dark' | 'system';
}

const initialState: AppState = {
  isSidebarOpen: true,
  theme: 'system',
};

export const appSlice = createSlice({
  name: 'app',
  initialState,
  reducers: {
    toggleSidebar: (state) => {
      state.isSidebarOpen = !state.isSidebarOpen;
    },
    setTheme: (state, action: PayloadAction<'light' | 'dark' | 'system'>) => {
      state.theme = action.payload;
    },
  },
});

export const { toggleSidebar, setTheme } = appSlice.actions;

export default appSlice.reducer;
