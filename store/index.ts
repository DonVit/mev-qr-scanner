import { configureStore } from "@reduxjs/toolkit";
import receipts from "@/store/slices/receiptsSlice";

export const store = configureStore({ reducer: { receipts } });

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
