import type { StateCreator } from 'zustand';
import { selectAllMissions, type AppState } from './index';
import {
    ID_PREFIX,
    STORAGE_KEYS,
    type Period,
    type PersistedCategory,
    type PersistedEquipment,
    type PersistedMission,
    type MissionFormValues,
} from '../schema';
import {
    resetClearedMissionIdsByPeriod,
    toggleClearedMissionId,
} from '../domain';
import {
    loadUserCategories,
    saveUserCategories,
    loadUserEquipments,
    saveUserEquipments,
    loadUserMissions,
    saveUserMissions,
    loadClearedMissions,
    saveClearedMissions,
    type LoadArrayOptions,
} from './storage';

/**
 * ユーザー定義のカテゴリ・装備・任務の状態と永続化を管理する Slice。
 * 更新系アクションは LocalStorage への保存成否にかかわらずメモリ上の状態を更新し、キー単位の書き込み成否を `failedStorageKeys` と `dataWarnings` へ反映する。
 */
export interface DataSlice {
    userCategories: PersistedCategory[];
    userEquipments: PersistedEquipment[];
    userMissions: PersistedMission[];
    clearedMissionIds: string[];
    /** `STORAGE_KEYS` のユーザーデータ 4 キーごとの読み込み警告。`loadWarnings` はこの内容を固定順で平坦化した派生配列。 */
    loadWarningsByKey: Partial<Record<string, string[]>>;
    loadWarnings: string[];
    failedStorageKeys: string[];
    dataWarnings: string[];

    addUserCategory: (name: string) => boolean;
    swapUserCategoryOrder: (id1: string, id2: string) => void;

    addUserEquipment: (name: string, categoryId: string) => boolean;
    deleteUserEquipment: (id: string) => boolean;
    swapUserEquipmentOrder: (id1: string, id2: string) => void;

    saveMission: (formData: MissionFormValues, editingId?: string) => boolean;
    /** ユーザー任務を削除し、選択状態とクリア済み状態からも除去する。クリア済み状態に変化があった場合のみ `CLEARED_MISSIONS` キーへ保存する。 */
    deleteUserMission: (id: string) => boolean;

    toggleMissionCleared: (missionId: string) => boolean;
    /** `selectAllMissions` に含まれる指定周期の任務についてクリア済み状態を解除する。変化がない場合はストア更新と保存を行わない。 */
    resetClearedByPeriod: (period: Period) => boolean;

    /**
     * 指定カテゴリとそれに属する装備を削除する。
     * 該当カテゴリや装備を参照する任務は削除せず残す（参照切れは計算時に警告する）。
     */
    deleteCategoryWithDependents: (categoryId: string) => boolean;

    /**
     * localStorage からユーザーデータを再読み込みし、`loadWarningsByKey` と `loadWarnings` を置き換える。
     * 既存の `failedStorageKeys` は保持したまま `dataWarnings` を再構築する。
     */
    initData: (options?: LoadArrayOptions) => void;
    /**
     * localStorage から指定キーのユーザーデータのみを `autoRepair: false` で再読み込みし、該当データ・`loadWarningsByKey`・`loadWarnings`・`dataWarnings` を更新する（他タブの更新や破損データを上書きしないよう自動修復しない。`failedStorageKeys` は保持する）。
     * `key` が `null` の場合は `initData({ autoRepair: false })` でユーザーデータ 4 種すべてを再読み込みする。対象 4 キー以外の値が渡された場合は何もしない。
     */
    syncFromStorage: (key: string | null) => void;
    /** 選択状態を解除し、ユーザーデータ 4 種（カテゴリ・装備・任務・クリア済み）と `loadWarningsByKey`・`loadWarnings`、およびこれら 4 キーの `failedStorageKeys` を初期化したうえで空データを上書き保存する。 */
    resetAllUserData: () => boolean;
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

function flattenLoadWarnings(
    warningsByKey: Partial<Record<string, string[]>>,
): string[] {
    return [
        ...(warningsByKey[STORAGE_KEYS.USER_CATEGORIES] ?? []),
        ...(warningsByKey[STORAGE_KEYS.USER_EQUIPMENTS] ?? []),
        ...(warningsByKey[STORAGE_KEYS.USER_MISSIONS] ?? []),
        ...(warningsByKey[STORAGE_KEYS.CLEARED_MISSIONS] ?? []),
    ];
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
        clearedMissionIds: [],
        loadWarningsByKey: {},
        loadWarnings: [],
        failedStorageKeys: [],
        dataWarnings: [],

        recordStorageWriteResult,

        initData: (options) => {
            const catResult = loadUserCategories(options);
            const eqResult = loadUserEquipments(options);
            const msResult = loadUserMissions(options);
            const clearedResult = loadClearedMissions(options);

            const nextWarningsByKey: Partial<Record<string, string[]>> = {
                [STORAGE_KEYS.USER_CATEGORIES]: catResult.warnings,
                [STORAGE_KEYS.USER_EQUIPMENTS]: eqResult.warnings,
                [STORAGE_KEYS.USER_MISSIONS]: msResult.warnings,
                [STORAGE_KEYS.CLEARED_MISSIONS]: clearedResult.warnings,
            };
            const nextLoadWarnings = flattenLoadWarnings(nextWarningsByKey);

            set({
                userCategories: catResult.data,
                userEquipments: eqResult.data,
                userMissions: msResult.data,
                clearedMissionIds: clearedResult.data,
                loadWarningsByKey: nextWarningsByKey,
                loadWarnings: nextLoadWarnings,
                dataWarnings: buildDataWarnings(
                    nextLoadWarnings,
                    get().failedStorageKeys,
                ),
            });
        },

        syncFromStorage: (key) => {
            if (key === null) {
                get().initData({ autoRepair: false });
                return;
            }
            const { loadWarningsByKey, failedStorageKeys } = get();
            const nextWarningsByKey = { ...loadWarningsByKey };
            let patch: Partial<DataSlice> | null = null;

            if (key === STORAGE_KEYS.USER_CATEGORIES) {
                const res = loadUserCategories({ autoRepair: false });
                nextWarningsByKey[key] = res.warnings;
                patch = { userCategories: res.data };
            } else if (key === STORAGE_KEYS.USER_EQUIPMENTS) {
                const res = loadUserEquipments({ autoRepair: false });
                nextWarningsByKey[key] = res.warnings;
                patch = { userEquipments: res.data };
            } else if (key === STORAGE_KEYS.USER_MISSIONS) {
                const res = loadUserMissions({ autoRepair: false });
                nextWarningsByKey[key] = res.warnings;
                patch = { userMissions: res.data };
            } else if (key === STORAGE_KEYS.CLEARED_MISSIONS) {
                const res = loadClearedMissions({ autoRepair: false });
                nextWarningsByKey[key] = res.warnings;
                patch = { clearedMissionIds: res.data };
            }

            if (!patch) return;
            const nextLoadWarnings = flattenLoadWarnings(nextWarningsByKey);
            set({
                ...patch,
                loadWarningsByKey: nextWarningsByKey,
                loadWarnings: nextLoadWarnings,
                dataWarnings: buildDataWarnings(
                    nextLoadWarnings,
                    failedStorageKeys,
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
            const saved = saveUserCategories(updated);
            recordStorageWriteResult(STORAGE_KEYS.USER_CATEGORIES, saved);
            return saved;
        },

        swapUserCategoryOrder: (id1, id2) => {
            const { userCategories } = get();
            const updated = swapOrder(userCategories, id1, id2);
            if (updated === userCategories) return;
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
            const saved = saveUserEquipments(updated);
            recordStorageWriteResult(STORAGE_KEYS.USER_EQUIPMENTS, saved);
            return saved;
        },

        deleteUserEquipment: (id) => {
            const { userEquipments } = get();
            const updated = userEquipments.filter((e) => e.id !== id);
            set({ userEquipments: updated });
            const saved = saveUserEquipments(updated);
            recordStorageWriteResult(STORAGE_KEYS.USER_EQUIPMENTS, saved);
            return saved;
        },

        swapUserEquipmentOrder: (id1, id2) => {
            const { userEquipments } = get();
            const updated = swapOrder(userEquipments, id1, id2);
            if (updated === userEquipments) return;
            set({ userEquipments: updated });
            recordStorageWriteResult(
                STORAGE_KEYS.USER_EQUIPMENTS,
                saveUserEquipments(updated),
            );
        },

        saveMission: (formData, editingId) => {
            const { userMissions } = get();

            if (editingId) {
                if (!userMissions.some((m) => m.id === editingId)) return false;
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
                const saved = saveUserMissions(updated);
                recordStorageWriteResult(STORAGE_KEYS.USER_MISSIONS, saved);
                return saved;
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
                const saved = saveUserMissions(updated);
                recordStorageWriteResult(STORAGE_KEYS.USER_MISSIONS, saved);
                return saved;
            }
        },

        deleteUserMission: (id) => {
            const { userMissions, clearedMissionIds } = get();
            get().deselectMission(id);
            const updated = userMissions.filter((m) => m.id !== id);
            set({ userMissions: updated });
            const missionsSaved = saveUserMissions(updated);
            recordStorageWriteResult(STORAGE_KEYS.USER_MISSIONS, missionsSaved);
            let clearedSaved = true;
            if (clearedMissionIds.includes(id)) {
                const updatedCleared = clearedMissionIds.filter(
                    (missionId) => missionId !== id,
                );
                set({ clearedMissionIds: updatedCleared });
                clearedSaved = saveClearedMissions(updatedCleared);
                recordStorageWriteResult(
                    STORAGE_KEYS.CLEARED_MISSIONS,
                    clearedSaved,
                );
            }
            return missionsSaved && clearedSaved;
        },

        toggleMissionCleared: (missionId) => {
            const { clearedMissionIds } = get();
            const updated = toggleClearedMissionId(
                clearedMissionIds,
                missionId,
            );
            set({ clearedMissionIds: updated });
            const saved = saveClearedMissions(updated);
            recordStorageWriteResult(STORAGE_KEYS.CLEARED_MISSIONS, saved);
            return saved;
        },

        resetClearedByPeriod: (period) => {
            const { clearedMissionIds } = get();
            const allMissions = selectAllMissions(get());
            const updated = resetClearedMissionIdsByPeriod(
                clearedMissionIds,
                allMissions,
                period,
            );
            if (updated.length === clearedMissionIds.length) return true;
            set({ clearedMissionIds: updated });
            const saved = saveClearedMissions(updated);
            recordStorageWriteResult(STORAGE_KEYS.CLEARED_MISSIONS, saved);
            return saved;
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
            const categoriesSaved = saveUserCategories(updatedCategories);
            const equipmentsSaved = saveUserEquipments(updatedEquipments);
            recordStorageWriteResult(
                STORAGE_KEYS.USER_CATEGORIES,
                categoriesSaved,
            );
            recordStorageWriteResult(
                STORAGE_KEYS.USER_EQUIPMENTS,
                equipmentsSaved,
            );
            return categoriesSaved && equipmentsSaved;
        },

        resetAllUserData: () => {
            get().clearSelection();
            const nextFailed = get().failedStorageKeys.filter(
                (k) =>
                    k !== STORAGE_KEYS.USER_CATEGORIES &&
                    k !== STORAGE_KEYS.USER_EQUIPMENTS &&
                    k !== STORAGE_KEYS.USER_MISSIONS &&
                    k !== STORAGE_KEYS.CLEARED_MISSIONS,
            );
            set({
                userCategories: [],
                userEquipments: [],
                userMissions: [],
                clearedMissionIds: [],
                loadWarningsByKey: {},
                loadWarnings: [],
                failedStorageKeys: nextFailed,
                dataWarnings: buildDataWarnings([], nextFailed),
            });
            const categoriesSaved = saveUserCategories([]);
            const equipmentsSaved = saveUserEquipments([]);
            const missionsSaved = saveUserMissions([]);
            const clearedSaved = saveClearedMissions([]);
            recordStorageWriteResult(
                STORAGE_KEYS.USER_CATEGORIES,
                categoriesSaved,
            );
            recordStorageWriteResult(
                STORAGE_KEYS.USER_EQUIPMENTS,
                equipmentsSaved,
            );
            recordStorageWriteResult(STORAGE_KEYS.USER_MISSIONS, missionsSaved);
            recordStorageWriteResult(
                STORAGE_KEYS.CLEARED_MISSIONS,
                clearedSaved,
            );
            return (
                categoriesSaved &&
                equipmentsSaved &&
                missionsSaved &&
                clearedSaved
            );
        },
    };
};
