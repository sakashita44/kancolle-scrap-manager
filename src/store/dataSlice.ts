import type { StateCreator } from 'zustand';
import type { AppState } from './index';
import {
    ID_PREFIX,
    STORAGE_KEYS,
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
    type LoadArrayOptions,
} from './storage';

export interface DataSlice {
    userCategories: PersistedCategory[];
    userEquipments: PersistedEquipment[];
    userMissions: PersistedMission[];
    loadWarnings: string[];
    failedStorageKeys: string[];
    dataWarnings: string[];

    addUserCategory: (name: string) => void;
    updateUserCategory: (
        id: string,
        updates: Partial<Pick<PersistedCategory, 'name' | 'order'>>,
    ) => void;
    deleteUserCategory: (id: string) => void;
    setUserCategories: (categories: PersistedCategory[]) => void;
    swapUserCategoryOrder: (id1: string, id2: string) => void;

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

    saveMission: (formData: MissionFormValues, editingId?: string) => void;
    deleteUserMission: (id: string) => void;
    deleteCategoryWithDependents: (categoryId: string) => void;

    /**
     * localStorage からユーザーデータを再読み込みし、`loadWarnings` を置き換える。
     * 既存の `failedStorageKeys` は保持したまま `dataWarnings` を再構築する。
     */
    initData: (options?: LoadArrayOptions) => void;
    resetAllUserData: () => void;
    /**
     * ストレージキー単位で書き込み成否を記録し、`dataWarnings` を更新する。
     * 失敗状態に変化がない場合はストアを更新しない。
     */
    recordStorageWriteResult: (key: string, ok: boolean) => void;
}

const STORAGE_WRITE_ERROR_MESSAGE =
    'データの保存に失敗しました。ブラウザのストレージ容量やプライベートモード設定を確認してください。';

function buildDataWarnings(
    loadWarnings: string[],
    failedStorageKeys: string[],
): string[] {
    return failedStorageKeys.length > 0
        ? [...loadWarnings, STORAGE_WRITE_ERROR_MESSAGE]
        : [...loadWarnings];
}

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
    const recordStorageWriteResult = (key: string, ok: boolean): void => {
        const { loadWarnings, failedStorageKeys } = get();
        const hasKey = failedStorageKeys.includes(key);
        if (ok && !hasKey) return;
        if (!ok && hasKey) return;
        const nextFailed = ok
            ? failedStorageKeys.filter((k) => k !== key)
            : [...failedStorageKeys, key];
        set({
            failedStorageKeys: nextFailed,
            dataWarnings: buildDataWarnings(loadWarnings, nextFailed),
        });
    };

    return {
        userCategories: [],
        userEquipments: [],
        userMissions: [],
        loadWarnings: [],
        failedStorageKeys: [],
        dataWarnings: [],

        recordStorageWriteResult,

        initData: (options) => {
            const catResult = loadUserCategories(options);
            const eqResult = loadUserEquipments(options);
            const msResult = loadUserMissions(options);

            const nextLoadWarnings = [
                ...catResult.warnings,
                ...eqResult.warnings,
                ...msResult.warnings,
            ];

            set({
                userCategories: catResult.data,
                userEquipments: eqResult.data,
                userMissions: msResult.data,
                loadWarnings: nextLoadWarnings,
                dataWarnings: buildDataWarnings(
                    nextLoadWarnings,
                    get().failedStorageKeys,
                ),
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
            recordStorageWriteResult(
                STORAGE_KEYS.USER_CATEGORIES,
                saveUserCategories(updated),
            );
        },

        updateUserCategory: (id, updates) => {
            const { userCategories } = get();
            const updated = userCategories.map((c) =>
                c.id === id ? { ...c, ...updates } : c,
            );
            set({ userCategories: updated });
            recordStorageWriteResult(
                STORAGE_KEYS.USER_CATEGORIES,
                saveUserCategories(updated),
            );
        },

        deleteUserCategory: (id) => {
            const { userCategories } = get();
            const updated = userCategories.filter((c) => c.id !== id);
            set({ userCategories: updated });
            recordStorageWriteResult(
                STORAGE_KEYS.USER_CATEGORIES,
                saveUserCategories(updated),
            );
        },

        setUserCategories: (categories) => {
            set({ userCategories: categories });
            recordStorageWriteResult(
                STORAGE_KEYS.USER_CATEGORIES,
                saveUserCategories(categories),
            );
        },

        swapUserCategoryOrder: (id1, id2) => {
            const { userCategories } = get();
            const updated = swapOrder(userCategories, id1, id2);
            set({ userCategories: updated });
            recordStorageWriteResult(
                STORAGE_KEYS.USER_CATEGORIES,
                saveUserCategories(updated),
            );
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
            recordStorageWriteResult(
                STORAGE_KEYS.USER_EQUIPMENTS,
                saveUserEquipments(updated),
            );
        },

        updateUserEquipment: (id, updates) => {
            const { userEquipments } = get();
            const updated = userEquipments.map((e) =>
                e.id === id ? { ...e, ...updates } : e,
            );
            set({ userEquipments: updated });
            recordStorageWriteResult(
                STORAGE_KEYS.USER_EQUIPMENTS,
                saveUserEquipments(updated),
            );
        },

        deleteUserEquipment: (id) => {
            const { userEquipments } = get();
            const updated = userEquipments.filter((e) => e.id !== id);
            set({ userEquipments: updated });
            recordStorageWriteResult(
                STORAGE_KEYS.USER_EQUIPMENTS,
                saveUserEquipments(updated),
            );
        },

        setUserEquipments: (equipments) => {
            set({ userEquipments: equipments });
            recordStorageWriteResult(
                STORAGE_KEYS.USER_EQUIPMENTS,
                saveUserEquipments(equipments),
            );
        },

        swapUserEquipmentOrder: (id1, id2) => {
            const { userEquipments } = get();
            const updated = swapOrder(userEquipments, id1, id2);
            set({ userEquipments: updated });
            recordStorageWriteResult(
                STORAGE_KEYS.USER_EQUIPMENTS,
                saveUserEquipments(updated),
            );
        },

        saveMission: (formData, editingId) => {
            const { userMissions } = get();

            if (editingId) {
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
                recordStorageWriteResult(
                    STORAGE_KEYS.USER_MISSIONS,
                    saveUserMissions(updated),
                );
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
                recordStorageWriteResult(
                    STORAGE_KEYS.USER_MISSIONS,
                    saveUserMissions(updated),
                );
            }
        },

        deleteUserMission: (id) => {
            const { userMissions } = get();
            const updated = userMissions.filter((m) => m.id !== id);
            set({ userMissions: updated });
            recordStorageWriteResult(
                STORAGE_KEYS.USER_MISSIONS,
                saveUserMissions(updated),
            );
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
            recordStorageWriteResult(
                STORAGE_KEYS.USER_CATEGORIES,
                saveUserCategories(updatedCategories),
            );
            recordStorageWriteResult(
                STORAGE_KEYS.USER_EQUIPMENTS,
                saveUserEquipments(updatedEquipments),
            );
        },

        resetAllUserData: () => {
            const nextFailed = get().failedStorageKeys.filter(
                (k) =>
                    k !== STORAGE_KEYS.USER_CATEGORIES &&
                    k !== STORAGE_KEYS.USER_EQUIPMENTS &&
                    k !== STORAGE_KEYS.USER_MISSIONS,
            );
            set({
                userCategories: [],
                userEquipments: [],
                userMissions: [],
                loadWarnings: [],
                failedStorageKeys: nextFailed,
                dataWarnings: buildDataWarnings([], nextFailed),
            });
            recordStorageWriteResult(
                STORAGE_KEYS.USER_CATEGORIES,
                saveUserCategories([]),
            );
            recordStorageWriteResult(
                STORAGE_KEYS.USER_EQUIPMENTS,
                saveUserEquipments([]),
            );
            recordStorageWriteResult(
                STORAGE_KEYS.USER_MISSIONS,
                saveUserMissions([]),
            );
        },
    };
};
