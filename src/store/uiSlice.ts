import type { StateCreator } from 'zustand';
import type { MemoEntrySortOrder, MemoMissionSortOrder } from '../domain';
import type { AppState } from './index';
import {
    loadFilterPeriod,
    saveFilterPeriod,
    loadFilterCategory,
    saveFilterCategory,
    loadHideCleared,
    saveHideCleared,
} from './storage';

export interface UISlice {
    filterPeriods: Set<string>;
    filterCategories: Set<string>;
    filterText: string;
    hideCleared: boolean;
    /** 表示中のメモ ID とドック開閉状態（いずれもストレージには永続化しない）。 */
    activeMemoId: string | null;
    memoDrawerOpen: boolean;
    /** メモ内の並び順（いずれもストレージには永続化しない）。 */
    memoEntrySort: MemoEntrySortOrder;
    memoMissionSort: MemoMissionSortOrder;

    initFilters: () => void;
    setFilterPeriods: (periods: Set<string>) => void;
    setFilterCategories: (categories: Set<string>) => void;
    setFilterText: (text: string) => void;
    setHideCleared: (hide: boolean) => void;
    resetFilters: () => void;
    setActiveMemoId: (memoId: string | null) => void;
    setMemoDrawerOpen: (open: boolean) => void;
    setMemoEntrySort: (order: MemoEntrySortOrder) => void;
    setMemoMissionSort: (order: MemoMissionSortOrder) => void;
}

export const createUISlice: StateCreator<AppState, [], [], UISlice> = (
    set,
) => ({
    filterPeriods: new Set(),
    filterCategories: new Set(),
    filterText: '',
    hideCleared: true,
    activeMemoId: null,
    memoDrawerOpen: false,
    memoEntrySort: 'added',
    memoMissionSort: 'added',

    initFilters: () => {
        set({
            filterPeriods: loadFilterPeriod(),
            filterCategories: loadFilterCategory(),
            hideCleared: loadHideCleared(),
        });
    },

    setFilterPeriods: (periods) => {
        set({ filterPeriods: periods });
        saveFilterPeriod(periods);
    },

    setFilterCategories: (categories) => {
        set({ filterCategories: categories });
        saveFilterCategory(categories);
    },

    setFilterText: (text) => {
        set({ filterText: text });
    },

    setHideCleared: (hide) => {
        set({ hideCleared: hide });
        saveHideCleared(hide);
    },

    resetFilters: () => {
        const empty = new Set<string>();
        set({
            filterPeriods: empty,
            filterCategories: empty,
            filterText: '',
        });
        saveFilterPeriod(empty);
        saveFilterCategory(empty);
    },

    setActiveMemoId: (memoId) => {
        set({ activeMemoId: memoId });
    },

    setMemoDrawerOpen: (open) => {
        set({ memoDrawerOpen: open });
    },

    setMemoEntrySort: (order) => {
        set({ memoEntrySort: order });
    },

    setMemoMissionSort: (order) => {
        set({ memoMissionSort: order });
    },
});
