
import { configureStore } from '@reduxjs/toolkit';

import authReducer from '../features/auth/slices/authSlice';
import { baseApi } from '../core/api/baseApi';

export const store = configureStore({
  reducer: {
    auth: authReducer,
    [baseApi.reducerPath]: baseApi.reducer,
  },

  middleware: (getDefaultMiddleware) =>
    getDefaultMiddleware({
      serializableCheck: { warnAfter: 128 },
      immutableCheck: { warnAfter: 128 },
    }).concat(baseApi.middleware),

  devTools: __DEV__,
});

export type RootState = ReturnType<typeof store.getState>;

export type AppDispatch = typeof store.dispatch;
