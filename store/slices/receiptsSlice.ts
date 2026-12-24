import {
  createAsyncThunk,
  createSlice,
  type PayloadAction,
} from "@reduxjs/toolkit";
import { randomUUID } from "expo-crypto";
import type { RootState } from "@/store";
import type { ReceiptData, ScannedEntry } from "@/types/models";
import { parseReceiptUrl } from "@/utils/parseReceiptUrl";
import { loadEntries, saveEntries, saveReceiptData } from "@/utils/storage";
import { createBackendReceipt, saveBackendReceiptData } from "@/utils/backendApi";

interface ReceiptsState {
  entries: ScannedEntry[];
  status: "idle" | "loading" | "ready" | "error";
}

const initialState: ReceiptsState = { entries: [], status: "idle" };

export const hydrateReceipts = createAsyncThunk<
  ScannedEntry[],
  void,
  { state: { receipts: ReceiptsState } }
>("receipts/hydrate", loadEntries, {
  condition: (_, { getState }) => {
    const { status } = selectReceiptStorage(getState());
    return status === "idle" || status === "error";
  },
});

const receiptsSlice = createSlice({
  name: "receipts",
  initialState,
  reducers: {
    addEntry(state, { payload }: PayloadAction<ScannedEntry>) {
      state.entries.push(payload);
    },
    setReceiptData(
      state,
      { payload }: PayloadAction<{ id: string; data: ReceiptData }>,
    ) {
      const entry = state.entries.find(({ id }) => id === payload.id);
      if (entry) entry.data = payload.data;
    },
    setBackendId(
      state,
      { payload }: PayloadAction<{ id: string; backendId: string }>,
    ) {
      const entry = state.entries.find(({ id }) => id === payload.id);
      if (entry) entry.backendId = payload.backendId;
    },
  },
  extraReducers(builder) {
    builder
      .addCase(hydrateReceipts.pending, (state) => {
        state.status = "loading";
      })
      .addCase(hydrateReceipts.fulfilled, (state, { payload }) => {
        state.entries = payload;
        state.status = "ready";
      })
      .addCase(hydrateReceipts.rejected, (state) => {
        state.status = "error";
      });
  },
});

// Serialize the read, disk write and Redux update so concurrent scans cannot lose entries.
let pendingWrite: Promise<unknown> = Promise.resolve();

function queueReceiptWrite<Result>(task: () => Promise<Result>) {
  const write = pendingWrite.then(task);
  pendingWrite = write.catch(() => undefined);
  return write;
}

export const storeScan = createAsyncThunk<
  ScannedEntry,
  string,
  { state: RootState }
>("receipts/storeScan", (url, { getState, dispatch }) =>
  queueReceiptWrite(async () => {
    const { entries, status } = selectReceiptStorage(getState());
    if (status !== "ready" || !parseReceiptUrl(url)) {
      throw new Error("Receipt cannot be saved");
    }
    const existing = entries.find((entry) => entry.url === url);
    if (existing) return existing;

    const entry = {
      id: randomUUID(),
      url,
      timestamp: new Date().toISOString(),
    };
    await saveEntries([...entries, entry]);
    dispatch(receiptsSlice.actions.addEntry(entry));
    void queueReceiptWrite(async () => {
      try {
        const remote = await createBackendReceipt(entry);
        const current = selectEntryById(getState(), entry.id);
        if (!current) return;
        const updated = { ...current, backendId: remote.backendId };
        if (remote.data && !current.data) {
          updated.data = remote.data;
          await saveReceiptData(entry.id, remote.data);
          dispatch(receiptsSlice.actions.setReceiptData({ id: entry.id, data: remote.data }));
        }
        dispatch(receiptsSlice.actions.setBackendId({ id: entry.id, backendId: remote.backendId }));
        await saveEntries(selectReceiptStorage(getState()).entries.map((item) => item.id === entry.id ? updated : item));
      } catch {
        // Local scanning remains available when the backend is offline.
      }
    });
    return entry;
  }),
);

export const storeReceiptData = createAsyncThunk<
  void,
  { id: string; data: ReceiptData },
  { state: RootState }
>("receipts/storeReceiptData", (receipt, { getState, dispatch }) =>
  queueReceiptWrite(async () => {
    const entry = selectEntryById(getState(), receipt.id);
    if (!entry) throw new Error("Receipt cannot be found");
    if (entry.data) return;

    await saveReceiptData(receipt.id, receipt.data);
    dispatch(receiptsSlice.actions.setReceiptData(receipt));
    try {
      let backendId = entry.backendId;
      if (!backendId) {
        const remote = await createBackendReceipt(entry);
        backendId = remote.backendId;
        dispatch(receiptsSlice.actions.setBackendId({ id: entry.id, backendId }));
        await saveEntries(selectReceiptStorage(getState()).entries.map((item) =>
          item.id === entry.id ? { ...item, backendId } : item,
        ));
      }
      await saveBackendReceiptData(backendId, receipt.data);
    } catch {
      // Keep the parsed receipt locally if backend persistence is unavailable.
    }
  }),
);

export function selectReceiptStorage({
  receipts,
}: {
  receipts: ReceiptsState;
}) {
  return receipts;
}

export function selectEntryById(state: RootState, id: string) {
  return selectReceiptStorage(state).entries.find((entry) => entry.id === id);
}

export default receiptsSlice.reducer;
