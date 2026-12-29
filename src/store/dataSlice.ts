import type { StateCreator } from 'zustand';
import {
    selectAllMissions,
    selectMissionMap,
    selectRequirementLookup,
    type AppState,
} from './index';
import {
    ID_PREFIX,
    LIMITS,
    STORAGE_KEYS,
    memoEntrySchema,
    persistedScrapMemoSchema,
    type Period,
    type PersistedCategory,
    type PersistedEquipment,
    type PersistedMission,
    type PersistedScrapMemo,
    type RequirementKind,
    type MissionFormValues,
} from '../schema';
import {
    collectNamedEquipmentIdsFromMissions,
    getNextDefaultMemoTitle,
    mergeNamedEquipmentEntries,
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
    loadScrapMemos,
    saveScrapMemos,
    type LoadArrayOptions,
} from './storage';

/**
 * ユーザー定義のカテゴリ・装備・任務・クリア状況・廃棄メモの状態と永続化を管理する Slice。
 * 更新系アクションは LocalStorage への保存成否にかかわらずメモリ上の状態を更新し、キー単位の書き込み成否を `failedStorageKeys` と `dataWarnings` へ反映する。
 */
export interface DataSlice {
    userCategories: PersistedCategory[];
    userEquipments: PersistedEquipment[];
    userMissions: PersistedMission[];
    clearedMissionIds: string[];
    scrapMemos: PersistedScrapMemo[];
    /** `STORAGE_KEYS` のユーザーデータ 5 キーごとの読み込み警告。`loadWarnings` はこの内容を固定順で平坦化した派生配列。 */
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
    /** ユーザー任務を削除し、選択状態・クリア済み状態・廃棄メモの `missionIds` からも除去する（メモの廃棄カウントは残す）。クリア済み状態・廃棄メモは変化があった場合のみ各キーへ保存する。 */
    deleteUserMission: (id: string) => boolean;

    toggleMissionCleared: (missionId: string) => boolean;
    /** `selectAllMissions` に含まれる指定周期の任務についてクリア済み状態を解除する。変化がない場合はストア更新と保存を行わない。 */
    resetClearedByPeriod: (period: Period) => boolean;

    /**
     * メモを新規作成する。上限（`LIMITS.MEMO_MAX`）到達時は作成せず `{ memo: null, saved: false }` を返す。
     * `options.title` はトリム後スキーマ適合時のみ採用し、未指定・空・不正時は未使用の連番タイトルを採番する。
     * `options.missionIds` は重複排除・存在しない任務 ID の除外・上限切り捨てを適用し、含まれる実在の名指し装備を初期カウント `0` で追加する。
     */
    createScrapMemo: (options?: { title?: string; missionIds?: string[] }) => {
        memo: PersistedScrapMemo | null;
        saved: boolean;
    };
    /** トリム後のタイトルがスキーマ不正、または対象メモが存在しない場合は状態更新・保存を行わず `false` を返す。 */
    renameScrapMemo: (memoId: string, title: string) => boolean;
    deleteScrapMemo: (memoId: string) => boolean;
    /**
     * メモに任務を追加し、任務内の実在する名指し装備を初期カウント `0` で自動追加する（既存項目やカウント上限到達時はスキップ）。
     * 対象メモまたは任務が存在しない場合は `'not_found'`（`saved: false`）、登録済みの場合は状態更新・保存を行わず `'exists'`（`saved: true`）、上限到達時は `'limit'`（`saved: false`）を返す。
     */
    addMissionToMemo: (
        memoId: string,
        missionId: string,
    ) => {
        status: 'added' | 'exists' | 'limit' | 'not_found';
        addedEquipmentCount: number;
        saved: boolean;
    };
    /** メモから対象任務 ID のみを外す（廃棄カウント項目は残す）。対象メモまたは任務が存在しない場合は `false` を返す。 */
    removeMissionFromMemo: (memoId: string, missionId: string) => boolean;
    /**
     * メモの対象任務 ID を置き換える（重複排除・存在しない任務 ID 除外・上限切り捨て）。
     * 既存の廃棄カウント項目とその値は保持し、新しい任務群に含まれる未登録かつ実在の名指し装備のみをカウント `0` で追加する。
     */
    replaceMemoMissions: (
        memoId: string,
        missionIds: string[],
    ) => { addedEquipmentCount: number; saved: boolean };
    /**
     * 廃棄カウント項目を初期値 `0` で追加する。`lookup` に対する実在チェックは行わず、スキーマ検証のみ実施する。
     * 登録済みの場合は状態更新・保存を行わず `{ status: 'exists', saved: true }` を返す。
     */
    addEntryToMemo: (
        memoId: string,
        target: { kind: RequirementKind; id: string },
    ) => {
        status: 'added' | 'exists' | 'limit' | 'not_found';
        saved: boolean;
    };
    /** `count` を `Math.trunc` で整数化したうえ `LIMITS.MEMO_COUNT_MIN`〜`LIMITS.MEMO_COUNT_MAX` に丸めて更新する。`NaN` や `±Infinity`、対象未存在時は状態更新・保存を行わず `false` を返す。 */
    updateMemoEntryCount: (
        memoId: string,
        target: { kind: RequirementKind; id: string },
        count: number,
    ) => boolean;
    removeEntryFromMemo: (
        memoId: string,
        target: { kind: RequirementKind; id: string },
    ) => boolean;
    /** 全項目のカウントを `0` に戻し、項目一覧と対象任務は残す。既に全項目が `0`（または空）の場合は状態更新・保存を行わず `true` を返す。 */
    resetMemoCounts: (memoId: string) => boolean;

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
     * `key` が `null` の場合は `initData({ autoRepair: false })` でユーザーデータ 5 種すべてを再読み込みする。対象 5 キー以外の値が渡された場合は何もしない。
     */
    syncFromStorage: (key: string | null) => void;
    /** 選択状態を解除し、ユーザーデータ 5 種（カテゴリ・装備・任務・クリア済み・廃棄メモ）と `loadWarningsByKey`・`loadWarnings`、およびこれら 5 キーの `failedStorageKeys` を初期化したうえで空データを上書き保存する。 */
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
        ...(warningsByKey[STORAGE_KEYS.SCRAP_MEMOS] ?? []),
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
        scrapMemos: [],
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
            const memoResult = loadScrapMemos(options);

            const nextWarningsByKey: Partial<Record<string, string[]>> = {
                [STORAGE_KEYS.USER_CATEGORIES]: catResult.warnings,
                [STORAGE_KEYS.USER_EQUIPMENTS]: eqResult.warnings,
                [STORAGE_KEYS.USER_MISSIONS]: msResult.warnings,
                [STORAGE_KEYS.CLEARED_MISSIONS]: clearedResult.warnings,
                [STORAGE_KEYS.SCRAP_MEMOS]: memoResult.warnings,
            };
            const nextLoadWarnings = flattenLoadWarnings(nextWarningsByKey);

            set({
                userCategories: catResult.data,
                userEquipments: eqResult.data,
                userMissions: msResult.data,
                clearedMissionIds: clearedResult.data,
                scrapMemos: memoResult.data,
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
            } else if (key === STORAGE_KEYS.SCRAP_MEMOS) {
                const res = loadScrapMemos({ autoRepair: false });
                nextWarningsByKey[key] = res.warnings;
                patch = { scrapMemos: res.data };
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
            const { userMissions, clearedMissionIds, scrapMemos } = get();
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
            let memosSaved = true;
            if (scrapMemos.some((memo) => memo.missionIds.includes(id))) {
                const updatedMemos = scrapMemos.map((memo) =>
                    memo.missionIds.includes(id)
                        ? {
                              ...memo,
                              missionIds: memo.missionIds.filter(
                                  (missionId) => missionId !== id,
                              ),
                          }
                        : memo,
                );
                set({ scrapMemos: updatedMemos });
                memosSaved = saveScrapMemos(updatedMemos);
                recordStorageWriteResult(STORAGE_KEYS.SCRAP_MEMOS, memosSaved);
            }
            return missionsSaved && clearedSaved && memosSaved;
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

        createScrapMemo: (options) => {
            const { scrapMemos } = get();
            if (scrapMemos.length >= LIMITS.MEMO_MAX) {
                return { memo: null, saved: false };
            }
            const state = get();
            const missionMap = selectMissionMap(state);
            const lookup = selectRequirementLookup(state);
            const rawTitle = options?.title?.trim();
            const title =
                rawTitle &&
                persistedScrapMemoSchema.shape.title.safeParse(rawTitle).success
                    ? rawTitle
                    : getNextDefaultMemoTitle(scrapMemos.map((m) => m.title));
            const uniqueMissionIds = Array.from(
                new Set(options?.missionIds ?? []),
            )
                .filter((id) => missionMap.has(id))
                .slice(0, LIMITS.MEMO_MISSIONS_MAX);
            const equipmentIds = collectNamedEquipmentIdsFromMissions(
                uniqueMissionIds,
                missionMap,
                lookup,
            );
            const { entries } = mergeNamedEquipmentEntries([], equipmentIds);
            const newMemo: PersistedScrapMemo = {
                id: generateId(ID_PREFIX.USER_MEMO),
                title,
                missionIds: uniqueMissionIds,
                entries,
            };
            const updated = [...scrapMemos, newMemo];
            set({ scrapMemos: updated });
            const saved = saveScrapMemos(updated);
            recordStorageWriteResult(STORAGE_KEYS.SCRAP_MEMOS, saved);
            return { memo: newMemo, saved };
        },

        renameScrapMemo: (memoId, title) => {
            const trimmed = title.trim();
            if (
                !persistedScrapMemoSchema.shape.title.safeParse(trimmed).success
            ) {
                return false;
            }
            const { scrapMemos } = get();
            if (!scrapMemos.some((m) => m.id === memoId)) return false;
            const updated = scrapMemos.map((memo) =>
                memo.id === memoId ? { ...memo, title: trimmed } : memo,
            );
            set({ scrapMemos: updated });
            const saved = saveScrapMemos(updated);
            recordStorageWriteResult(STORAGE_KEYS.SCRAP_MEMOS, saved);
            return saved;
        },

        deleteScrapMemo: (memoId) => {
            const { scrapMemos } = get();
            if (!scrapMemos.some((m) => m.id === memoId)) return false;
            const updated = scrapMemos.filter((memo) => memo.id !== memoId);
            set({ scrapMemos: updated });
            const saved = saveScrapMemos(updated);
            recordStorageWriteResult(STORAGE_KEYS.SCRAP_MEMOS, saved);
            return saved;
        },

        addMissionToMemo: (memoId, missionId) => {
            const state = get();
            const memo = state.scrapMemos.find((m) => m.id === memoId);
            const missionMap = selectMissionMap(state);
            if (!memo || !missionMap.has(missionId)) {
                return {
                    status: 'not_found',
                    addedEquipmentCount: 0,
                    saved: false,
                };
            }
            if (memo.missionIds.includes(missionId)) {
                return {
                    status: 'exists',
                    addedEquipmentCount: 0,
                    saved: true,
                };
            }
            if (memo.missionIds.length >= LIMITS.MEMO_MISSIONS_MAX) {
                return {
                    status: 'limit',
                    addedEquipmentCount: 0,
                    saved: false,
                };
            }
            const lookup = selectRequirementLookup(state);
            const equipmentIds = collectNamedEquipmentIdsFromMissions(
                [missionId],
                missionMap,
                lookup,
            );
            const { entries, addedCount } = mergeNamedEquipmentEntries(
                memo.entries,
                equipmentIds,
            );
            const updated = state.scrapMemos.map((m) =>
                m.id === memoId
                    ? {
                          ...m,
                          missionIds: [...m.missionIds, missionId],
                          entries,
                      }
                    : m,
            );
            set({ scrapMemos: updated });
            const saved = saveScrapMemos(updated);
            recordStorageWriteResult(STORAGE_KEYS.SCRAP_MEMOS, saved);
            return {
                status: 'added',
                addedEquipmentCount: addedCount,
                saved,
            };
        },

        removeMissionFromMemo: (memoId, missionId) => {
            const { scrapMemos } = get();
            const memo = scrapMemos.find((m) => m.id === memoId);
            if (!memo || !memo.missionIds.includes(missionId)) return false;
            const updated = scrapMemos.map((m) =>
                m.id === memoId
                    ? {
                          ...m,
                          missionIds: m.missionIds.filter(
                              (id) => id !== missionId,
                          ),
                      }
                    : m,
            );
            set({ scrapMemos: updated });
            const saved = saveScrapMemos(updated);
            recordStorageWriteResult(STORAGE_KEYS.SCRAP_MEMOS, saved);
            return saved;
        },

        replaceMemoMissions: (memoId, missionIds) => {
            const state = get();
            const memo = state.scrapMemos.find((m) => m.id === memoId);
            if (!memo) {
                return { addedEquipmentCount: 0, saved: false };
            }
            const missionMap = selectMissionMap(state);
            const lookup = selectRequirementLookup(state);
            const nextMissionIds = Array.from(new Set(missionIds))
                .filter((id) => missionMap.has(id))
                .slice(0, LIMITS.MEMO_MISSIONS_MAX);
            const equipmentIds = collectNamedEquipmentIdsFromMissions(
                nextMissionIds,
                missionMap,
                lookup,
            );
            const { entries, addedCount } = mergeNamedEquipmentEntries(
                memo.entries,
                equipmentIds,
            );
            const updated = state.scrapMemos.map((m) =>
                m.id === memoId
                    ? {
                          ...m,
                          missionIds: nextMissionIds,
                          entries,
                      }
                    : m,
            );
            set({ scrapMemos: updated });
            const saved = saveScrapMemos(updated);
            recordStorageWriteResult(STORAGE_KEYS.SCRAP_MEMOS, saved);
            return { addedEquipmentCount: addedCount, saved };
        },

        addEntryToMemo: (memoId, target) => {
            const { scrapMemos } = get();
            const memo = scrapMemos.find((m) => m.id === memoId);
            if (!memo) {
                return { status: 'not_found', saved: false };
            }
            const exists = memo.entries.some(
                (entry) => entry.kind === target.kind && entry.id === target.id,
            );
            if (exists) {
                return { status: 'exists', saved: true };
            }
            if (memo.entries.length >= LIMITS.MEMO_ENTRIES_MAX) {
                return { status: 'limit', saved: false };
            }
            const parsed = memoEntrySchema.safeParse({
                kind: target.kind,
                id: target.id,
                count: 0,
            });
            if (!parsed.success) {
                return { status: 'not_found', saved: false };
            }
            const updated = scrapMemos.map((m) =>
                m.id === memoId
                    ? { ...m, entries: [...m.entries, parsed.data] }
                    : m,
            );
            set({ scrapMemos: updated });
            const saved = saveScrapMemos(updated);
            recordStorageWriteResult(STORAGE_KEYS.SCRAP_MEMOS, saved);
            return { status: 'added', saved };
        },

        updateMemoEntryCount: (memoId, target, count) => {
            const { scrapMemos } = get();
            const memo = scrapMemos.find((m) => m.id === memoId);
            if (!memo) return false;
            const hasEntry = memo.entries.some(
                (entry) => entry.kind === target.kind && entry.id === target.id,
            );
            if (!hasEntry) return false;
            const clamped = Math.min(
                LIMITS.MEMO_COUNT_MAX,
                Math.max(LIMITS.MEMO_COUNT_MIN, Math.trunc(count)),
            );
            if (!Number.isFinite(clamped)) return false;
            const updated = scrapMemos.map((m) =>
                m.id === memoId
                    ? {
                          ...m,
                          entries: m.entries.map((entry) =>
                              entry.kind === target.kind &&
                              entry.id === target.id
                                  ? { ...entry, count: clamped }
                                  : entry,
                          ),
                      }
                    : m,
            );
            set({ scrapMemos: updated });
            const saved = saveScrapMemos(updated);
            recordStorageWriteResult(STORAGE_KEYS.SCRAP_MEMOS, saved);
            return saved;
        },

        removeEntryFromMemo: (memoId, target) => {
            const { scrapMemos } = get();
            const memo = scrapMemos.find((m) => m.id === memoId);
            if (!memo) return false;
            const hasEntry = memo.entries.some(
                (entry) => entry.kind === target.kind && entry.id === target.id,
            );
            if (!hasEntry) return false;
            const updated = scrapMemos.map((m) =>
                m.id === memoId
                    ? {
                          ...m,
                          entries: m.entries.filter(
                              (entry) =>
                                  !(
                                      entry.kind === target.kind &&
                                      entry.id === target.id
                                  ),
                          ),
                      }
                    : m,
            );
            set({ scrapMemos: updated });
            const saved = saveScrapMemos(updated);
            recordStorageWriteResult(STORAGE_KEYS.SCRAP_MEMOS, saved);
            return saved;
        },

        resetMemoCounts: (memoId) => {
            const { scrapMemos } = get();
            const memo = scrapMemos.find((m) => m.id === memoId);
            if (!memo) return false;
            if (memo.entries.every((entry) => entry.count === 0)) return true;
            const updated = scrapMemos.map((m) =>
                m.id === memoId
                    ? {
                          ...m,
                          entries: m.entries.map((entry) => ({
                              ...entry,
                              count: 0,
                          })),
                      }
                    : m,
            );
            set({ scrapMemos: updated });
            const saved = saveScrapMemos(updated);
            recordStorageWriteResult(STORAGE_KEYS.SCRAP_MEMOS, saved);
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
                    k !== STORAGE_KEYS.CLEARED_MISSIONS &&
                    k !== STORAGE_KEYS.SCRAP_MEMOS,
            );
            set({
                userCategories: [],
                userEquipments: [],
                userMissions: [],
                clearedMissionIds: [],
                scrapMemos: [],
                loadWarningsByKey: {},
                loadWarnings: [],
                failedStorageKeys: nextFailed,
                dataWarnings: buildDataWarnings([], nextFailed),
            });
            const categoriesSaved = saveUserCategories([]);
            const equipmentsSaved = saveUserEquipments([]);
            const missionsSaved = saveUserMissions([]);
            const clearedSaved = saveClearedMissions([]);
            const memosSaved = saveScrapMemos([]);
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
            recordStorageWriteResult(STORAGE_KEYS.SCRAP_MEMOS, memosSaved);
            return (
                categoriesSaved &&
                equipmentsSaved &&
                missionsSaved &&
                clearedSaved &&
                memosSaved
            );
        },
    };
};
