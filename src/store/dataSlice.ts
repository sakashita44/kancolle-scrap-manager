/**
 * データSlice
 * カテゴリ・装備・任務の状態管理とCRUD
 */

import type { StateCreator } from 'zustand';
import type { AppState } from './index';
import {
    ID_PREFIX,
    type PersistedCategory,
    type PersistedEquipment,
    type PersistedMission,
    type MissionFormValues,
} from '../schema';
import {
    loadUserCategories,
    saveUserCategories,
    loadUserEquipments,
    saveUserEquipments,
    loadUserMissions,
    saveUserMissions,
} from './storage';

// --- 型定義 ---

/**
 * ユーザー定義のカテゴリ・装備・任務の状態と永続化を管理する Slice。
 * 更新系アクションは LocalStorage への保存成否にかかわらずメモリ上の状態を更新し、保存結果に応じて `dataWarnings` の保存エラー警告を追加・解除する。
 */
export interface DataSlice {
    // ユーザーデータ（永続化形式）
    userCategories: PersistedCategory[];
    userEquipments: PersistedEquipment[];
    userMissions: PersistedMission[];

    // データ読み込み時の警告
    dataWarnings: string[];

    // カテゴリ CRUD
    addUserCategory: (name: string) => void;
    updateUserCategory: (
        id: string,
        updates: Partial<Pick<PersistedCategory, 'name' | 'order'>>,
    ) => void;
    deleteUserCategory: (id: string) => void;
    setUserCategories: (categories: PersistedCategory[]) => void;
    swapUserCategoryOrder: (id1: string, id2: string) => void;

    // 装備 CRUD
    addUserEquipment: (name: string, categoryId: string) => void;
    updateUserEquipment: (
        id: string,
        updates: Partial<
            Pick<PersistedEquipment, 'name' | 'categoryId' | 'order'>
        >,
    ) => void;
    deleteUserEquipment: (id: string) => void;
    setUserEquipments: (equipments: PersistedEquipment[]) => void;
    swapUserEquipmentOrder: (id1: string, id2: string) => void;

    // 任務 CRUD
    saveMission: (formData: MissionFormValues, editingId?: string) => void;
    deleteUserMission: (id: string) => void;

    // カテゴリ削除時の連鎖削除
    /**
     * 指定カテゴリとそれに属する装備を削除する。
     * 該当カテゴリや装備を参照する任務は削除せず残す（参照切れは計算時に警告する）。
     */
    deleteCategoryWithDependents: (categoryId: string) => void;

    // データ初期化
    /**
     * LocalStorage からユーザーデータを読み込み、警告内容を `dataWarnings` に設定する。
     * 破損データや形式不正を検出した場合、読み込み処理の中で LocalStorage が上書きされる。
     */
    initData: () => void;
    /** ユーザー定義のカテゴリ・装備・任務と `dataWarnings` を初期化する。選択状態やフィルタなど他 Slice の状態は変更しない。 */
    resetAllUserData: () => void;
    /**
     * ストレージ保存失敗の警告を `dataWarnings` に追加する（重複追加はしない）。
     * 追加された警告は、以降に本 Slice のデータ保存が成功すると解除される。
     */
    reportStorageWriteFailure: () => void;
}

const STORAGE_WRITE_ERROR_MESSAGE =
    'データの保存に失敗しました。ブラウザのストレージ容量やプライベートモード設定を確認してください。';

// --- ヘルパー ---

function generateId(prefix: string): string {
    return `${prefix}${crypto.randomUUID()}`;
}

function getNextOrder(items: { order: number }[]): number {
    if (items.length === 0) return 0;
    return Math.max(...items.map((item) => item.order)) + 1;
}

function swapOrder<T extends { id: string; order: number }>(
    items: T[],
    id1: string,
    id2: string,
): T[] {
    const item1 = items.find((i) => i.id === id1);
    const item2 = items.find((i) => i.id === id2);
    if (!item1 || !item2) return items;
    return items.map((item) => {
        if (item.id === id1) return { ...item, order: item2.order };
        if (item.id === id2) return { ...item, order: item1.order };
        return item;
    });
}

// --- Slice 生成 ---

export const createDataSlice: StateCreator<AppState, [], [], DataSlice> = (
    set,
    get,
) => {
    const recordStorageResult = (ok: boolean): void => {
        const { dataWarnings } = get();
        if (ok) {
            if (dataWarnings.includes(STORAGE_WRITE_ERROR_MESSAGE)) {
                set({
                    dataWarnings: dataWarnings.filter(
                        (w) => w !== STORAGE_WRITE_ERROR_MESSAGE,
                    ),
                });
            }
            return;
        }
        if (!dataWarnings.includes(STORAGE_WRITE_ERROR_MESSAGE)) {
            set({
                dataWarnings: [...dataWarnings, STORAGE_WRITE_ERROR_MESSAGE],
            });
        }
    };

    return {
        userCategories: [],
        userEquipments: [],
        userMissions: [],
        dataWarnings: [],

        reportStorageWriteFailure: () => {
            recordStorageResult(false);
        },

        initData: () => {
            const catResult = loadUserCategories();
            const eqResult = loadUserEquipments();
            const msResult = loadUserMissions();

            const warnings = [
                ...catResult.warnings,
                ...eqResult.warnings,
                ...msResult.warnings,
            ];

            set({
                userCategories: catResult.data,
                userEquipments: eqResult.data,
                userMissions: msResult.data,
                dataWarnings: warnings,
            });
        },

        // --- カテゴリ ---

        addUserCategory: (name) => {
            const { userCategories } = get();
            const newCategory: PersistedCategory = {
                id: generateId(ID_PREFIX.USER_CATEGORY),
                name,
                order: getNextOrder(userCategories),
            };
            const updated = [...userCategories, newCategory];
            set({ userCategories: updated });
            recordStorageResult(saveUserCategories(updated));
        },

        updateUserCategory: (id, updates) => {
            const { userCategories } = get();
            const updated = userCategories.map((c) =>
                c.id === id ? { ...c, ...updates } : c,
            );
            set({ userCategories: updated });
            recordStorageResult(saveUserCategories(updated));
        },

        deleteUserCategory: (id) => {
            const { userCategories } = get();
            const updated = userCategories.filter((c) => c.id !== id);
            set({ userCategories: updated });
            recordStorageResult(saveUserCategories(updated));
        },

        setUserCategories: (categories) => {
            set({ userCategories: categories });
            recordStorageResult(saveUserCategories(categories));
        },

        swapUserCategoryOrder: (id1, id2) => {
            const { userCategories } = get();
            const updated = swapOrder(userCategories, id1, id2);
            set({ userCategories: updated });
            recordStorageResult(saveUserCategories(updated));
        },

        // --- 装備 ---

        addUserEquipment: (name, categoryId) => {
            const { userEquipments } = get();
            const newEquipment: PersistedEquipment = {
                id: generateId(ID_PREFIX.USER_EQUIPMENT),
                name,
                categoryId,
                order: getNextOrder(userEquipments),
            };
            const updated = [...userEquipments, newEquipment];
            set({ userEquipments: updated });
            recordStorageResult(saveUserEquipments(updated));
        },

        updateUserEquipment: (id, updates) => {
            const { userEquipments } = get();
            const updated = userEquipments.map((e) =>
                e.id === id ? { ...e, ...updates } : e,
            );
            set({ userEquipments: updated });
            recordStorageResult(saveUserEquipments(updated));
        },

        deleteUserEquipment: (id) => {
            const { userEquipments } = get();
            const updated = userEquipments.filter((e) => e.id !== id);
            set({ userEquipments: updated });
            recordStorageResult(saveUserEquipments(updated));
        },

        setUserEquipments: (equipments) => {
            set({ userEquipments: equipments });
            recordStorageResult(saveUserEquipments(equipments));
        },

        swapUserEquipmentOrder: (id1, id2) => {
            const { userEquipments } = get();
            const updated = swapOrder(userEquipments, id1, id2);
            set({ userEquipments: updated });
            recordStorageResult(saveUserEquipments(updated));
        },

        // --- 任務 ---

        saveMission: (formData, editingId) => {
            const { userMissions } = get();

            if (editingId) {
                // 更新
                const updated = userMissions.map((m) =>
                    m.id === editingId
                        ? {
                              ...m,
                              name: formData.name,
                              period: formData.period,
                              reqs: formData.reqs.map((r) => ({
                                  kind: r.kind,
                                  id: r.id,
                                  count: r.count,
                              })),
                          }
                        : m,
                );
                set({ userMissions: updated });
                recordStorageResult(saveUserMissions(updated));
            } else {
                // 新規追加
                const newMission: PersistedMission = {
                    id: generateId(ID_PREFIX.USER_MISSION),
                    name: formData.name,
                    period: formData.period,
                    order: getNextOrder(userMissions),
                    reqs: formData.reqs.map((r) => ({
                        kind: r.kind,
                        id: r.id,
                        count: r.count,
                    })),
                };
                const updated = [...userMissions, newMission];
                set({ userMissions: updated });
                recordStorageResult(saveUserMissions(updated));
            }
        },

        deleteUserMission: (id) => {
            const { userMissions } = get();
            const updated = userMissions.filter((m) => m.id !== id);
            set({ userMissions: updated });
            recordStorageResult(saveUserMissions(updated));
        },

        // --- カテゴリ連鎖削除 ---

        deleteCategoryWithDependents: (categoryId) => {
            const { userCategories, userEquipments } = get();

            const updatedCategories = userCategories.filter(
                (c) => c.id !== categoryId,
            );
            const updatedEquipments = userEquipments.filter(
                (e) => e.categoryId !== categoryId,
            );
            // 任務の要求から該当カテゴリ/装備を参照するものは任務ごと削除しない
            // （任務は残し、計算時に警告する設計を維持）

            set({
                userCategories: updatedCategories,
                userEquipments: updatedEquipments,
            });
            const catSaved = saveUserCategories(updatedCategories);
            const eqSaved = saveUserEquipments(updatedEquipments);
            recordStorageResult(catSaved && eqSaved);
        },

        // --- リセット ---

        resetAllUserData: () => {
            set({
                userCategories: [],
                userEquipments: [],
                userMissions: [],
                dataWarnings: [],
            });
            const catSaved = saveUserCategories([]);
            const eqSaved = saveUserEquipments([]);
            const msSaved = saveUserMissions([]);
            recordStorageResult(catSaved && eqSaved && msSaved);
        },
    };
};
