import type { StateCreator } from 'zustand';
import type { AppState } from './index';
import type { PersistedMission } from '../schema';
import {
    isAboutShown,
    saveAboutShown,
    loadFilterPeriod,
    saveFilterPeriod,
    loadFilterCategory,
    saveFilterCategory,
} from './storage';

export type ModalType = 'equipment' | 'mission' | null;

export type ConfirmDialogType =
    | 'deleteEquipment'
    | 'deleteCategory'
    | 'deleteMission'
    | 'resetData';

export type ConfirmDialog =
    | { isOpen: false }
    | {
          isOpen: true;
          type: ConfirmDialogType;
          id: string;
          message: string;
      };

/**
 * モーダル・確認ダイアログ・About・フィルタの UI 状態を管理する Slice。
 * 永続化対象（About 表示済みフラグは LocalStorage、周期・カテゴリフィルタは SessionStorage）の書き込み失敗は `dataWarnings` へ通知されない。
 */
export interface UISlice {
    activeModal: ModalType;
    editingMission: PersistedMission | null;

    confirmDialog: ConfirmDialog;

    isAboutOpen: boolean;

    filterPeriods: Set<string>;
    filterCategories: Set<string>;
    filterText: string;

    /** 装備管理モーダルを開き、`editingMission` を `null` にクリアする。 */
    openEquipmentModal: () => void;
    openMissionModal: (editing?: PersistedMission) => void;
    closeModal: () => void;

    openConfirmDialog: (
        type: ConfirmDialogType,
        id: string,
        message: string,
    ) => void;
    closeConfirmDialog: () => void;

    /** LocalStorage に表示済みフラグが未保存の場合のみ About モーダルを開く。 */
    initAbout: () => void;
    openAbout: () => void;
    /** About モーダルを閉じる。表示済みフラグが未保存の場合は LocalStorage へ保存する。 */
    closeAbout: () => void;

    /** SessionStorage から `filterPeriods` と `filterCategories` を復元する。`filterText` は永続化対象外のため変更しない。 */
    initFilters: () => void;
    /** `filterPeriods` を更新し、SessionStorage へ保存する。 */
    setFilterPeriods: (periods: Set<string>) => void;
    /** `filterCategories` を更新し、SessionStorage へ保存する。 */
    setFilterCategories: (categories: Set<string>) => void;
    /** `filterText` を更新する。SessionStorage 等への永続化は行わない。 */
    setFilterText: (text: string) => void;
    /** 全フィルタを初期化し、空集合を `filterPeriods` / `filterCategories` の SessionStorage キーへ保存する。 */
    resetFilters: () => void;
}

const CLOSED_CONFIRM: ConfirmDialog = { isOpen: false };

export const createUISlice: StateCreator<AppState, [], [], UISlice> = (
    set,
) => ({
    activeModal: null,
    editingMission: null,
    confirmDialog: CLOSED_CONFIRM,
    isAboutOpen: false,
    filterPeriods: new Set(),
    filterCategories: new Set(),
    filterText: '',

    openEquipmentModal: () => {
        set({ activeModal: 'equipment', editingMission: null });
    },

    openMissionModal: (editing) => {
        set({
            activeModal: 'mission',
            editingMission: editing ?? null,
        });
    },

    closeModal: () => {
        set({ activeModal: null, editingMission: null });
    },

    openConfirmDialog: (type, id, message) => {
        set({
            confirmDialog: { isOpen: true, type, id, message },
        });
    },

    closeConfirmDialog: () => {
        set({ confirmDialog: CLOSED_CONFIRM });
    },

    initAbout: () => {
        if (!isAboutShown()) {
            set({ isAboutOpen: true });
        }
    },

    openAbout: () => {
        set({ isAboutOpen: true });
    },

    closeAbout: () => {
        set({ isAboutOpen: false });
        if (!isAboutShown()) {
            saveAboutShown();
        }
    },

    initFilters: () => {
        set({
            filterPeriods: loadFilterPeriod(),
            filterCategories: loadFilterCategory(),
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
});
