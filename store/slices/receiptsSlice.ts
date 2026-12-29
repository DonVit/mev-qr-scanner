import {
  createAsyncThunk,
  createSlice,
  type PayloadAction,
} from "@reduxjs/toolkit";
import { randomUUID } from "expo-crypto";
import type { RootState } from "@/store";
import type { ReceiptData, ScannedEntry } from "@/types/models";
import { parseReceiptUrl } from "@/utils/parseReceiptUrl";
import {
  deleteReceiptData,
  loadEntries,
  saveEntries,
  saveReceiptData,
} from "@/utils/storage";
import {
  createBackendReceipt,
  saveBackendReceiptData,
} from "@/utils/backendApi";

interface ReceiptsState {
  entries: ScannedEntry[];
  status: "idle" | "loading" | "ready" | "error";
  syncStatus: "idle" | "syncing" | "ready" | "error";
}

const initialState: ReceiptsState = {
  entries: [],
  status: "idle",
  syncStatus: "idle",
};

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

export const syncLocalReceipts = createAsyncThunk<
  boolean,
  void,
  { state: RootState }
>(
  "receipts/syncLocal",
  async (_, { getState, dispatch }) => {
    const entries = selectReceiptStorage(getState()).entries;
    let allSynced = true;
    for (const entry of entries) {
      dispatch(receiptsSlice.actions.setBackendSyncStatus({ id: entry.id, status: "syncing" }));
      const synced = await queueReceiptWrite(() =>
        syncEntryWithBackend(entry.id, getState, dispatch),
      );
      dispatch(receiptsSlice.actions.setBackendSyncStatus({ id: entry.id, status: synced ? "synced" : "failed" }));
      if (!synced) allSynced = false;
    }
    return allSynced;
  },
  {
    condition: (_, { getState }) => {
      const receipts = selectReceiptStorage(getState());
      return receipts.status === "ready" && receipts.syncStatus !== "syncing";
    },
  },
);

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
      if (entry) {
        entry.data = payload.data;
        entry.downloadFailed = false;
        entry.downloadError = undefined;
      }
    },
    setBackendId(
      state,
      { payload }: PayloadAction<{ id: string; backendId: string }>,
    ) {
      const entry = state.entries.find(({ id }) => id === payload.id);
      if (entry) entry.backendId = payload.backendId;
    },
    setBackendDataSynced(state, { payload }: PayloadAction<{ id: string }>) {
      const entry = state.entries.find(({ id }) => id === payload.id);
      if (entry) entry.backendDataSynced = true;
    },
    setBackendSyncStatus(
      state,
      { payload }: PayloadAction<{ id: string; status: "syncing" | "synced" | "failed" }>,
    ) {
      const entry = state.entries.find(({ id }) => id === payload.id);
      if (entry) entry.backendSyncStatus = payload.status;
    },
    setDownloadFailure(
      state,
      { payload }: PayloadAction<{ id: string; message: string }>,
    ) {
      const entry = state.entries.find(({ id }) => id === payload.id);
      if (entry) {
        entry.downloadFailed = true;
        entry.downloadError = payload.message;
      }
    },
    clearDownloadFailure(state, { payload }: PayloadAction<{ id: string }>) {
      const entry = state.entries.find(({ id }) => id === payload.id);
      if (entry) {
        entry.downloadFailed = false;
        entry.downloadError = undefined;
      }
    },
    removeEntry(state, { payload }: PayloadAction<{ id: string }>) {
      state.entries = state.entries.filter(({ id }) => id !== payload.id);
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
        state.syncStatus = "idle";
      })
      .addCase(hydrateReceipts.rejected, (state) => {
        state.status = "error";
      })
      .addCase(syncLocalReceipts.pending, (state) => {
        state.syncStatus = "syncing";
      })
      .addCase(syncLocalReceipts.fulfilled, (state, { payload }) => {
        state.syncStatus = payload ? "ready" : "error";
      })
      .addCase(syncLocalReceipts.rejected, (state) => {
        state.syncStatus = "error";
      });
  },
});

// Serialize local storage mutations and backend writes to avoid lost updates.
let pendingWrite: Promise<unknown> = Promise.resolve();

function queueReceiptWrite<Result>(task: () => Promise<Result>) {
  const write = pendingWrite.then(task);
  pendingWrite = write.catch(() => undefined);
  return write;
}

async function syncEntryWithBackend(
  id: string,
  getState: () => RootState,
  dispatch: (
    action:
      | ReturnType<typeof receiptsSlice.actions.setReceiptData>
      | ReturnType<typeof receiptsSlice.actions.setBackendId>
      | ReturnType<typeof receiptsSlice.actions.setBackendDataSynced>,
  ) => unknown,
): Promise<boolean> {
  let entry = selectEntryById(getState(), id);
  if (!entry) return true;

  try {
    let backendId = entry.backendId;
    let data = entry.data;
    let dataAlreadyOnBackend = entry.backendDataSynced ?? false;
    if (!backendId) {
      const remote = await createBackendReceipt(entry);
      backendId = remote.backendId;
      if (remote.data) {
        dataAlreadyOnBackend = true;
        if (!data) {
          data = remote.data;
          await saveReceiptData(entry.id, data);
          dispatch(
            receiptsSlice.actions.setReceiptData({ id: entry.id, data }),
          );
        }
      }
      dispatch(receiptsSlice.actions.setBackendId({ id: entry.id, backendId }));
      await saveEntries(
        selectReceiptStorage(getState()).entries.map((item) =>
          item.id === entry?.id ? { ...item, backendId } : item,
        ),
      );
    }

    if (data && !dataAlreadyOnBackend) {
      await saveBackendReceiptData(backendId, data);
      dataAlreadyOnBackend = true;
    }

    if (dataAlreadyOnBackend && !entry.backendDataSynced) {
      dispatch(receiptsSlice.actions.setBackendDataSynced({ id: entry.id }));
      await saveEntries(
        selectReceiptStorage(getState()).entries.map((item) =>
          item.id === entry?.id ? { ...item, backendDataSynced: true } : item,
        ),
      );
    }
    return true;
  } catch {
    return false;
  }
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

    const entry: ScannedEntry = {
      id: randomUUID(),
      url,
      timestamp: new Date().toISOString(),
    };
    await saveEntries([...entries, entry]);
    dispatch(receiptsSlice.actions.addEntry(entry));
    void queueReceiptWrite(() =>
      (async () => {
        dispatch(receiptsSlice.actions.setBackendSyncStatus({ id: entry.id, status: "syncing" }));
        const synced = await syncEntryWithBackend(entry.id, getState, dispatch);
        dispatch(receiptsSlice.actions.setBackendSyncStatus({ id: entry.id, status: synced ? "synced" : "failed" }));
        return synced;
      })(),
    );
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
    await saveEntries(selectReceiptStorage(getState()).entries);
    dispatch(receiptsSlice.actions.setBackendSyncStatus({ id: entry.id, status: "syncing" }));
    const synced = await syncEntryWithBackend(entry.id, getState, dispatch);
    dispatch(receiptsSlice.actions.setBackendSyncStatus({ id: entry.id, status: synced ? "synced" : "failed" }));
  }),
);

export const markReceiptDownloadFailed = createAsyncThunk<
  void,
  { id: string; message: string },
  { state: RootState }
>("receipts/markDownloadFailed", ({ id, message }, { getState, dispatch }) =>
  queueReceiptWrite(async () => {
    const entry = selectEntryById(getState(), id);
    if (!entry || entry.data) return;
    const failedEntry = {
      ...entry,
      downloadFailed: true,
      downloadError: message,
    };
    await saveEntries(
      selectReceiptStorage(getState()).entries.map((item) =>
        item.id === id ? failedEntry : item,
      ),
    );
    dispatch(receiptsSlice.actions.setDownloadFailure({ id, message }));
  }),
);

export const clearReceiptDownloadFailure = createAsyncThunk<
  void,
  string,
  { state: RootState }
>("receipts/clearDownloadFailure", (id, { getState, dispatch }) =>
  queueReceiptWrite(async () => {
    const entry = selectEntryById(getState(), id);
    if (!entry || (!entry.downloadFailed && !entry.downloadError)) return;
    const retriedEntry = {
      ...entry,
      downloadFailed: false,
      downloadError: undefined,
    };
    await saveEntries(
      selectReceiptStorage(getState()).entries.map((item) =>
        item.id === id ? retriedEntry : item,
      ),
    );
    dispatch(receiptsSlice.actions.clearDownloadFailure({ id }));
  }),
);

export const deleteReceipt = createAsyncThunk<
  void,
  string,
  { state: RootState }
>("receipts/deleteLocal", (id, { getState, dispatch }) =>
  queueReceiptWrite(async () => {
    const entries = selectReceiptStorage(getState()).entries;
    if (!entries.some((entry) => entry.id === id)) return;
    await saveEntries(entries.filter((entry) => entry.id !== id));
    await deleteReceiptData(id);
    dispatch(receiptsSlice.actions.removeEntry({ id }));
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
