/**
 * Zustand Store
 * 単一ストア、slice構成
 */

import { create } from 'zustand';
import { createDataSlice, type DataSlice } from './dataSlice';
import { createSelectionSlice, type SelectionSlice } from './selectionSlice';
import { createUISlice, type UISlice } from './uiSlice';
import type { RequirementLookup } from '../domain';
import { formatMemoEntryLabel } from '../utils';
import {
    SOURCE,
    REQUIREMENT_KIND,
    type RequirementKind,
    type Category,
    type Equipment,
    type Mission,
    type RequirementCategoryGroup,
    type PersistedCategory,
    type PersistedEquipment,
    type PersistedRequirementCategoryGroup,
    type PersistedMission,
} from '../schema';

// マスタデータ（静的JSONインポート）
import masterCategoriesJson from '../data/categories.json';
import masterEquipmentsJson from '../data/equipments.json';
import masterMissionsJson from '../data/missions.json';
import masterRequirementCategoryGroupsJson from '../data/requirementCategoryGroups.json';

// --- マスタデータのランタイム変換（モジュールスコープで1回だけ実行） ---

const masterCategories: Category[] = masterCategoriesJson.categories.map(
    (c) => ({
        ...c,
        source: SOURCE.MASTER,
    }),
);

const masterEquipments: Equipment[] = masterEquipmentsJson.equipments.map(
    (e) => ({
        ...e,
        source: SOURCE.MASTER,
    }),
);

const masterMissions: Mission[] = (
    masterMissionsJson as { version: string; missions: PersistedMission[] }
).missions.map((m) => ({
    ...m,
    source: SOURCE.MASTER,
}));

const masterRequirementCategoryGroups: RequirementCategoryGroup[] = (
    masterRequirementCategoryGroupsJson as {
        version: string;
        requirementCategoryGroups: PersistedRequirementCategoryGroup[];
    }
).requirementCategoryGroups.map((group) => ({
    ...group,
    source: SOURCE.MASTER,
}));

const enabledMasterRequirementCategoryGroups: RequirementCategoryGroup[] =
    masterRequirementCategoryGroups
        .filter((group) => group.categoryIds.length > 0)
        .sort(sortBySourceAndOrder);

// --- ストア型 ---

export type AppState = DataSlice & SelectionSlice & UISlice;

// --- ストア生成 ---

export const useStore = create<AppState>()((...args) => ({
    ...createDataSlice(...args),
    ...createSelectionSlice(...args),
    ...createUISlice(...args),
}));

// --- ソートヘルパー ---

function sortBySourceAndOrder<T extends { source: string; order: number }>(
    a: T,
    b: T,
): number {
    // master → user の順
    if (a.source !== b.source) {
        return a.source === SOURCE.MASTER ? -1 : 1;
    }
    return a.order - b.order;
}

// --- メモ化セレクタ生成 ---

/**
 * 入力セレクタの結果が変わらない（参照等価）場合、前回の結果を返すメモ化セレクタを生成する。
 * reselectのcreateSelector相当の最小実装。
 */
function createSelector<
    const InputSelectors extends readonly ((state: AppState) => unknown)[],
    R,
>(
    inputSelectors: InputSelectors,
    combiner: (
        ...inputs: {
            [K in keyof InputSelectors]: ReturnType<InputSelectors[K]>;
        }
    ) => R,
): (state: AppState) => R {
    let lastInputs: unknown[] | undefined;
    let lastResult: R;
    return (state: AppState) => {
        const inputs = inputSelectors.map((sel) => sel(state));
        if (
            lastInputs &&
            inputs.length === lastInputs.length &&
            inputs.every((v, i) => v === lastInputs![i])
        ) {
            return lastResult;
        }
        lastInputs = inputs;
        lastResult = combiner(
            ...(inputs as unknown as {
                [K in keyof InputSelectors]: ReturnType<InputSelectors[K]>;
            }),
        );
        return lastResult;
    };
}

/** 全カテゴリ（マスタ + ユーザー）。実行時に `source` を付与し、`master → user`、`order` 昇順で返す。 */
export const selectAllCategories = createSelector(
    [(state: AppState) => state.userCategories],
    (userCategories: PersistedCategory[]): Category[] => {
        const user: Category[] = userCategories.map((c) => ({
            ...c,
            source: SOURCE.USER,
        }));
        return [...masterCategories, ...user].sort(sortBySourceAndOrder);
    },
);

/** カテゴリIDからカテゴリを取得するMap */
const selectCategoryMap = createSelector(
    [selectAllCategories],
    (all: Category[]): Map<string, Category> =>
        new Map(all.map((c) => [c.id, c])),
);

/** カテゴリ名取得関数 */
export const selectGetCategoryName = createSelector(
    [selectCategoryMap],
    (map: Map<string, Category>): ((id: string) => string) =>
        (id: string) =>
            map.get(id)?.name ?? '不明なカテゴリ',
);

/** 全要求カテゴリグループ（有効カテゴリを1件以上持つもののみ） */
export const selectAllRequirementCategoryGroups = createSelector(
    [selectCategoryMap],
    (categoryMap: Map<string, Category>): RequirementCategoryGroup[] =>
        enabledMasterRequirementCategoryGroups.filter((group) =>
            group.categoryIds.some((categoryId) => categoryMap.has(categoryId)),
        ),
);

/** 要求カテゴリグループIDからグループを取得するMap */
const selectRequirementCategoryGroupMap = createSelector(
    [selectAllRequirementCategoryGroups],
    (all: RequirementCategoryGroup[]): Map<string, RequirementCategoryGroup> =>
        new Map(all.map((group) => [group.id, group])),
);

/** 全装備（マスタ + ユーザー、ソート済み） */
export const selectAllEquipments = createSelector(
    [(state: AppState) => state.userEquipments],
    (userEquipments: PersistedEquipment[]): Equipment[] => {
        const user: Equipment[] = userEquipments.map((e) => ({
            ...e,
            source: SOURCE.USER,
        }));
        return [...masterEquipments, ...user].sort(sortBySourceAndOrder);
    },
);

const selectEquipmentMap = createSelector(
    [selectAllEquipments],
    (all: Equipment[]): Map<string, Equipment> =>
        new Map(all.map((e) => [e.id, e])),
);

/**
 * 装備・カテゴリ・要求カテゴリグループの参照用 `Map` 群をメモ化して返す。
 * `requirementCategoryGroups` には有効カテゴリを 1 件以上含むマスタグループのみが含まれる。
 */
export const selectRequirementLookup = createSelector(
    [selectEquipmentMap, selectCategoryMap, selectRequirementCategoryGroupMap],
    (
        equipments: Map<string, Equipment>,
        categories: Map<string, Category>,
        requirementCategoryGroups: Map<string, RequirementCategoryGroup>,
    ): RequirementLookup => ({
        equipments,
        categories,
        requirementCategoryGroups,
    }),
);

export const selectClearedMissionIdSet = createSelector(
    [(state: AppState) => state.clearedMissionIds],
    (ids: string[]): Set<string> => new Set(ids),
);

/** 全任務（マスタ + ユーザー）。実行時に `source` を付与し、`master → user`、`order` 昇順で返す。 */
export const selectAllMissions = createSelector(
    [(state: AppState) => state.userMissions],
    (userMissions: PersistedMission[]): Mission[] => {
        const user: Mission[] = userMissions.map((m) => ({
            ...m,
            source: SOURCE.USER,
        }));
        return [...masterMissions, ...user].sort(sortBySourceAndOrder);
    },
);

/** 任務IDから任務を取得するMap */
export const selectMissionMap = createSelector(
    [selectAllMissions],
    (all: Mission[]): Map<string, Mission> =>
        new Map(all.map((m) => [m.id, m])),
);

/** 選択中の全任務ID */
export const selectAllSelectedIds = createSelector(
    [
        (state: AppState) => state.baseMission,
        (state: AppState) => state.auxiliaryMissions,
    ],
    (
        baseMission: AppState['baseMission'],
        auxiliaryMissions: AppState['auxiliaryMissions'],
    ): string[] => {
        const ids: string[] = [];
        if (baseMission) ids.push(baseMission.missionId);
        for (const m of auxiliaryMissions) {
            ids.push(m.missionId);
        }
        return ids;
    },
);

/** 選択中の任務数 */
export const selectSelectedCount = (state: AppState): number => {
    return (state.baseMission ? 1 : 0) + state.auxiliaryMissions.length;
};

/**
 * 要求選択 UI 向けの選択肢一覧を返す。
 * - 並び順は `categoryGroup`（有効カテゴリを 1 件以上含むマスタのみ）→ `category` → `equipment`
 * - `label` は `categoryGroup` / `category` を `【名称】（種別不問）`、`equipment` を装備名そのままにする
 * - `group` はそれぞれ `'複合カテゴリ'` / `'カテゴリ'` / 所属カテゴリ名（未登録時は `'不明なカテゴリ'`）
 */
export const selectRequirementOptions = createSelector(
    [
        selectAllRequirementCategoryGroups,
        selectAllCategories,
        selectAllEquipments,
        selectGetCategoryName,
    ],
    (
        allRequirementCategoryGroups: RequirementCategoryGroup[],
        allCategories: Category[],
        allEquipments: Equipment[],
        getCategoryName: (id: string) => string,
    ): {
        kind: RequirementKind;
        id: string;
        label: string;
        group: string;
    }[] => {
        const categoryGroupOptions = allRequirementCategoryGroups.map(
            (group) => ({
                kind: REQUIREMENT_KIND.CATEGORY_GROUP,
                id: group.id,
                label: `【${group.name}】（種別不問）`,
                group: '複合カテゴリ',
            }),
        );

        const categoryOptions = allCategories.map((cat) => ({
            kind: REQUIREMENT_KIND.CATEGORY,
            id: cat.id,
            label: `【${cat.name}】（種別不問）`,
            group: 'カテゴリ',
        }));

        const equipmentOptions = allEquipments.map((eq) => ({
            kind: REQUIREMENT_KIND.EQUIPMENT,
            id: eq.id,
            label: eq.name,
            group: getCategoryName(eq.categoryId),
        }));

        return [
            ...categoryGroupOptions,
            ...categoryOptions,
            ...equipmentOptions,
        ];
    },
);

/**
 * 廃棄メモのカウント追加 UI 向けの選択肢一覧を返す。
 * `selectRequirementOptions` とは並び順とラベル形式が異なる。
 * - 並び順は `equipment` → `category` → `categoryGroup`
 * - `label` は `equipment` を装備名そのまま、`category` / `categoryGroup` を `formatMemoEntryLabel` 適用済み（`系装備` 付き）にする
 * - `group` は所属カテゴリ名 / `'カテゴリ'` / `'複合カテゴリ'`
 */
export const selectMemoEntryOptions = createSelector(
    [
        selectAllRequirementCategoryGroups,
        selectAllCategories,
        selectAllEquipments,
        selectGetCategoryName,
    ],
    (
        allRequirementCategoryGroups: RequirementCategoryGroup[],
        allCategories: Category[],
        allEquipments: Equipment[],
        getCategoryName: (id: string) => string,
    ): {
        kind: RequirementKind;
        id: string;
        label: string;
        group: string;
    }[] => {
        const equipmentOptions = allEquipments.map((eq) => ({
            kind: REQUIREMENT_KIND.EQUIPMENT,
            id: eq.id,
            label: eq.name,
            group: getCategoryName(eq.categoryId),
        }));

        const categoryOptions = allCategories.map((cat) => ({
            kind: REQUIREMENT_KIND.CATEGORY,
            id: cat.id,
            label: formatMemoEntryLabel(cat.name, REQUIREMENT_KIND.CATEGORY),
            group: 'カテゴリ',
        }));

        const categoryGroupOptions = allRequirementCategoryGroups.map(
            (group) => ({
                kind: REQUIREMENT_KIND.CATEGORY_GROUP,
                id: group.id,
                label: formatMemoEntryLabel(
                    group.name,
                    REQUIREMENT_KIND.CATEGORY_GROUP,
                ),
                group: '複合カテゴリ',
            }),
        );

        return [
            ...equipmentOptions,
            ...categoryOptions,
            ...categoryGroupOptions,
        ];
    },
);

export type { DataSlice } from './dataSlice';
export type { SelectionSlice } from './selectionSlice';
export type { UISlice } from './uiSlice';
