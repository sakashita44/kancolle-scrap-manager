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

/**
 * ユーザー定義のカテゴリ・装備・任務の状態と永続化を管理する Slice。
 * 更新系アクションは LocalStorage への保存成否にかかわらずメモリ上の状態を更新し、保存結果に応じて `dataWarnings` の保存エラー警告を追加・解除する。
 */
export interface DataSlice {
    userCategories: PersistedCategory[];
    userEquipments: PersistedEquipment[];
    userMissions: PersistedMission[];
    dataWarnings: string[];

    addUserCategory: (name: string) => void;
    swapUserCategoryOrder: (id1: string, id2: string) => void;

    addUserEquipment: (name: string, categoryId: string) => void;
    deleteUserEquipment: (id: string) => void;
    swapUserEquipmentOrder: (id1: string, id2: string) => void;

    saveMission: (formData: MissionFormValues, editingId?: string) => void;
    deleteUserMission: (id: string) => void;

    /**
     * 指定カテゴリとそれに属する装備を削除する。
     * 該当カテゴリや装備を参照する任務は削除せず残す（参照切れは計算時に警告する）。
     */
    deleteCategoryWithDependents: (categoryId: string) => void;

    /**
     * LocalStorage からユーザーデータを読み込み、警告内容を `dataWarnings` に設定する。
     * 破損データや形式不正を検出した場合、読み込み処理の中で LocalStorage が上書きされる。
     */
    initData: () => void;
    resetAllUserData: () => void;
    recordStorageWriteResult: (ok: boolean) => void;
}

const STORAGE_WRITE_ERROR_MESSAGE =
    'データの保存に失敗しました。ブラウザのストレージ容量やプライベートモード設定を確認してください。';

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

export const createDataSlice: StateCreator<AppState, [], [], DataSlice> = (
    set,
    get,
) => {
    const recordStorageWriteResult = (ok: boolean): void => {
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

        recordStorageWriteResult,

        initData: () => {
            const catResult = loadUserCategories();
            const eqResult = loadUserEquipments();
            const msResult = loadUserMissions();

            set({
                userCategories: catResult.data,
                userEquipments: eqResult.data,
                userMissions: msResult.data,
                dataWarnings: [
                    ...catResult.warnings,
                    ...eqResult.warnings,
                    ...msResult.warnings,
                ],
            });
        },

        addUserCategory: (name) => {
            const { userCategories } = get();
            const newCategory: PersistedCategory = {
                id: generateId(ID_PREFIX.USER_CATEGORY),
                name,
                order: getNextOrder(userCategories),
            };
            const updated = [...userCategories, newCategory];
            set({ userCategories: updated });
            recordStorageWriteResult(saveUserCategories(updated));
        },

        swapUserCategoryOrder: (id1, id2) => {
            const { userCategories } = get();
            const updated = swapOrder(userCategories, id1, id2);
            if (updated === userCategories) return;
            set({ userCategories: updated });
            recordStorageWriteResult(saveUserCategories(updated));
        },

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
            recordStorageWriteResult(saveUserEquipments(updated));
        },

        deleteUserEquipment: (id) => {
            const { userEquipments } = get();
            const updated = userEquipments.filter((e) => e.id !== id);
            set({ userEquipments: updated });
            recordStorageWriteResult(saveUserEquipments(updated));
        },

        swapUserEquipmentOrder: (id1, id2) => {
            const { userEquipments } = get();
            const updated = swapOrder(userEquipments, id1, id2);
            if (updated === userEquipments) return;
            set({ userEquipments: updated });
            recordStorageWriteResult(saveUserEquipments(updated));
        },

        saveMission: (formData, editingId) => {
            const { userMissions } = get();

            if (editingId) {
                if (!userMissions.some((m) => m.id === editingId)) return;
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
                recordStorageWriteResult(saveUserMissions(updated));
            } else {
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
                recordStorageWriteResult(saveUserMissions(updated));
            }
        },

        deleteUserMission: (id) => {
            const { userMissions } = get();
            get().deselectMission(id);
            const updated = userMissions.filter((m) => m.id !== id);
            set({ userMissions: updated });
            recordStorageWriteResult(saveUserMissions(updated));
        },

        deleteCategoryWithDependents: (categoryId) => {
            const { userCategories, userEquipments } = get();

            const updatedCategories = userCategories.filter(
                (c) => c.id !== categoryId,
            );
            const updatedEquipments = userEquipments.filter(
                (e) => e.categoryId !== categoryId,
            );

            set({
                userCategories: updatedCategories,
                userEquipments: updatedEquipments,
            });
            const catSaved = saveUserCategories(updatedCategories);
            const eqSaved = saveUserEquipments(updatedEquipments);
            recordStorageWriteResult(catSaved && eqSaved);
        },

        resetAllUserData: () => {
            get().clearSelection();
            set({
                userCategories: [],
                userEquipments: [],
                userMissions: [],
                dataWarnings: [],
            });
            const catSaved = saveUserCategories([]);
            const eqSaved = saveUserEquipments([]);
            const msSaved = saveUserMissions([]);
            recordStorageWriteResult(catSaved && eqSaved && msSaved);
        },
    };
};
