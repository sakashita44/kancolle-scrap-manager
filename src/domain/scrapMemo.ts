import {
    LIMITS,
    PERIOD_ORDER,
    REQUIREMENT_KIND,
    SOURCE,
    type MemoEntry,
    type Mission,
    type PersistedScrapMemo,
    type RequirementKind,
} from '../schema';
import type { RequirementLookup } from './scrapCalculation';

export interface MemoRequirementProgress {
    kind: RequirementKind;
    id: string;
    requiredCount: number;
    achievedCount: number;
    remainingCount: number;
    isCompleted: boolean;
    isMissing: boolean;
}

export interface MemoMissionProgress {
    missionId: string;
    requirements: MemoRequirementProgress[];
    isCompleted: boolean;
    hasMissingReference: boolean;
}

export type MemoDeletionTarget =
    | { kind: 'mission'; id: string }
    | { kind: 'equipment'; id: string }
    | { kind: 'category'; id: string; affectedEquipmentIds: string[] };

/**
 * 廃棄メモのカウント一覧（`entries`）から、指定任務の各要求に対する達成状況と残数を算出する。
 * - 一方向の包含関係（個別装備 → 所属カテゴリ・所属複合カテゴリ、カテゴリ → 所属複合カテゴリ）で合算し、上位種別から個別装備へは計上しない。
 * - 各要求は `entries` 全体から独立して合算する（`calculateScrapComparison` のような充当・差し引き消費は行わない）。
 * - 個別装備エントリーは `lookup.equipments` に存在する場合のみ計上し、欠損要求は `isMissing: true`・達成数 `0` 扱いとする。複合カテゴリ要求は `lookup.categories` に属する有効カテゴリが 0 件の場合も欠損扱いとする。
 * - `achievedCount` は要求数を超えても合算値のまま返し、`remainingCount` は `0` に丸める。
 * - 返却値の `isCompleted` は、参照切れがなく、要求が 1 件以上あり、全要求が達成済みのときにのみ `true` を返す。
 */
export function calculateMemoMissionProgress(
    mission: Mission,
    entries: readonly MemoEntry[],
    lookup: RequirementLookup,
): MemoMissionProgress {
    let hasMissingReference = false;

    const requirements: MemoRequirementProgress[] = mission.reqs.map((req) => {
        if (req.kind === REQUIREMENT_KIND.EQUIPMENT) {
            if (!lookup.equipments.has(req.id)) {
                hasMissingReference = true;
                return {
                    kind: req.kind,
                    id: req.id,
                    requiredCount: req.count,
                    achievedCount: 0,
                    remainingCount: req.count,
                    isCompleted: false,
                    isMissing: true,
                };
            }

            let achievedCount = 0;
            for (const entry of entries) {
                if (
                    entry.kind === REQUIREMENT_KIND.EQUIPMENT &&
                    entry.id === req.id &&
                    lookup.equipments.has(entry.id)
                ) {
                    achievedCount += entry.count;
                }
            }

            const remainingCount = Math.max(0, req.count - achievedCount);
            return {
                kind: req.kind,
                id: req.id,
                requiredCount: req.count,
                achievedCount,
                remainingCount,
                isCompleted: achievedCount >= req.count,
                isMissing: false,
            };
        }

        if (req.kind === REQUIREMENT_KIND.CATEGORY) {
            if (!lookup.categories.has(req.id)) {
                hasMissingReference = true;
                return {
                    kind: req.kind,
                    id: req.id,
                    requiredCount: req.count,
                    achievedCount: 0,
                    remainingCount: req.count,
                    isCompleted: false,
                    isMissing: true,
                };
            }

            let achievedCount = 0;
            for (const entry of entries) {
                if (
                    entry.kind === REQUIREMENT_KIND.CATEGORY &&
                    entry.id === req.id
                ) {
                    achievedCount += entry.count;
                } else if (entry.kind === REQUIREMENT_KIND.EQUIPMENT) {
                    const equipment = lookup.equipments.get(entry.id);
                    if (equipment && equipment.categoryId === req.id) {
                        achievedCount += entry.count;
                    }
                }
            }

            const remainingCount = Math.max(0, req.count - achievedCount);
            return {
                kind: req.kind,
                id: req.id,
                requiredCount: req.count,
                achievedCount,
                remainingCount,
                isCompleted: achievedCount >= req.count,
                isMissing: false,
            };
        }

        const group = lookup.requirementCategoryGroups.get(req.id);
        const validCategoryIds = new Set(
            (group?.categoryIds ?? []).filter((cid) =>
                lookup.categories.has(cid),
            ),
        );
        if (!group || validCategoryIds.size === 0) {
            hasMissingReference = true;
            return {
                kind: req.kind,
                id: req.id,
                requiredCount: req.count,
                achievedCount: 0,
                remainingCount: req.count,
                isCompleted: false,
                isMissing: true,
            };
        }

        let achievedCount = 0;
        for (const entry of entries) {
            if (
                entry.kind === REQUIREMENT_KIND.CATEGORY_GROUP &&
                entry.id === req.id
            ) {
                achievedCount += entry.count;
            } else if (
                entry.kind === REQUIREMENT_KIND.CATEGORY &&
                validCategoryIds.has(entry.id)
            ) {
                achievedCount += entry.count;
            } else if (entry.kind === REQUIREMENT_KIND.EQUIPMENT) {
                const equipment = lookup.equipments.get(entry.id);
                if (equipment && validCategoryIds.has(equipment.categoryId)) {
                    achievedCount += entry.count;
                }
            }
        }

        const remainingCount = Math.max(0, req.count - achievedCount);
        return {
            kind: req.kind,
            id: req.id,
            requiredCount: req.count,
            achievedCount,
            remainingCount,
            isCompleted: achievedCount >= req.count,
            isMissing: false,
        };
    });

    const isCompleted =
        !hasMissingReference &&
        requirements.length > 0 &&
        requirements.every((r) => r.isCompleted);

    return {
        missionId: mission.id,
        requirements,
        isCompleted,
        hasMissingReference,
    };
}

/**
 * `missionIds` に含まれる任務の要求から、実在する個別装備（`kind === 'equipment'`）の ID を出現順・重複排除で抽出する。
 * 存在しない任務 ID・削除済み装備・カテゴリ／複合カテゴリ要求は無視する。
 */
export function collectNamedEquipmentIdsFromMissions(
    missionIds: readonly string[],
    missionMap: ReadonlyMap<string, Mission>,
    lookup: RequirementLookup,
): string[] {
    const seen = new Set<string>();
    const result: string[] = [];

    for (const missionId of missionIds) {
        const mission = missionMap.get(missionId);
        if (!mission) continue;
        for (const req of mission.reqs) {
            if (req.kind !== REQUIREMENT_KIND.EQUIPMENT) continue;
            if (!lookup.equipments.has(req.id)) continue;
            if (seen.has(req.id)) continue;
            seen.add(req.id);
            result.push(req.id);
        }
    }

    return result;
}

/**
 * 既存の `existingEntries` を変更せず、未登録の `equipmentIds` のみを初期カウント `0` の個別装備エントリーとして末尾へ追加する。
 * 返却配列の長さが `maxEntries` に達した時点で追加を打ち切る（既に `existingEntries.length >= maxEntries` の場合も既存要素は切り詰めず `addedCount: 0` を返す）。`equipmentIds` 内の重複は排除する。
 */
export function mergeNamedEquipmentEntries(
    existingEntries: readonly MemoEntry[],
    equipmentIds: readonly string[],
    maxEntries: number = LIMITS.MEMO_ENTRIES_MAX,
): { entries: MemoEntry[]; addedCount: number } {
    const existingKeys = new Set(
        existingEntries.map((e) => `${e.kind}:${e.id}`),
    );
    const next = [...existingEntries];
    let addedCount = 0;

    for (const id of equipmentIds) {
        if (next.length >= maxEntries) break;
        const key = `${REQUIREMENT_KIND.EQUIPMENT}:${id}`;
        if (existingKeys.has(key)) continue;
        existingKeys.add(key);
        next.push({
            kind: REQUIREMENT_KIND.EQUIPMENT,
            id,
            count: 0,
        });
        addedCount += 1;
    }

    return { entries: next, addedCount };
}

/** `1` から始まる連番のうち、`existingTitles` に含まれない最小の `メモ <n>` を返す（欠番があれば最小の欠番を再利用する）。 */
export function getNextDefaultMemoTitle(
    existingTitles: readonly string[],
): string {
    const used = new Set(existingTitles);
    for (let i = 1; ; i++) {
        const candidate = `メモ ${i}`;
        if (!used.has(candidate)) return candidate;
    }
}

/**
 * 任務・装備・カテゴリの削除対象を参照しているメモを抽出する。
 * `category` 指定時は該当カテゴリそのものに加え、呼び出し元が渡した `affectedEquipmentIds` を参照するメモも含める。
 */
export function analyzeMemoDeletionImpact(
    target: MemoDeletionTarget,
    memos: readonly PersistedScrapMemo[],
): PersistedScrapMemo[] {
    if (target.kind === 'mission') {
        return memos.filter((memo) => memo.missionIds.includes(target.id));
    }

    if (target.kind === 'equipment') {
        return memos.filter((memo) =>
            memo.entries.some(
                (entry) =>
                    entry.kind === REQUIREMENT_KIND.EQUIPMENT &&
                    entry.id === target.id,
            ),
        );
    }

    const affectedEquipmentIdSet = new Set(target.affectedEquipmentIds);
    return memos.filter((memo) =>
        memo.entries.some(
            (entry) =>
                (entry.kind === REQUIREMENT_KIND.CATEGORY &&
                    entry.id === target.id) ||
                (entry.kind === REQUIREMENT_KIND.EQUIPMENT &&
                    affectedEquipmentIdSet.has(entry.id)),
        ),
    );
}

export type MemoEntrySortOrder = 'added' | 'category' | 'countDesc';
export type MemoMissionSortOrder = 'added' | 'incompleteFirst' | 'period';

function getEntryCategorySortKey(
    entry: MemoEntry,
    lookup: RequirementLookup,
): readonly [number, number, number, number, number, number] {
    if (entry.kind === REQUIREMENT_KIND.EQUIPMENT) {
        const equipment = lookup.equipments.get(entry.id);
        const category = equipment
            ? lookup.categories.get(equipment.categoryId)
            : undefined;
        if (!equipment || !category) {
            return [3, 0, 0, 0, 0, 0];
        }
        return [
            0,
            category.source === SOURCE.MASTER ? 0 : 1,
            category.order,
            0,
            equipment.source === SOURCE.MASTER ? 0 : 1,
            equipment.order,
        ];
    }

    if (entry.kind === REQUIREMENT_KIND.CATEGORY) {
        const category = lookup.categories.get(entry.id);
        if (!category) {
            return [3, 0, 0, 0, 0, 0];
        }
        return [
            0,
            category.source === SOURCE.MASTER ? 0 : 1,
            category.order,
            1,
            0,
            0,
        ];
    }

    const group = lookup.requirementCategoryGroups.get(entry.id);
    if (!group) {
        return [3, 0, 0, 0, 0, 0];
    }
    return [1, group.source === SOURCE.MASTER ? 0 : 1, group.order, 0, 0, 0];
}

function compareTuples(a: readonly number[], b: readonly number[]): number {
    for (let i = 0; i < a.length; i++) {
        if (a[i] !== b[i]) return a[i] - b[i];
    }
    return 0;
}

/**
 * 廃棄カウント一覧（`entries`）を指定の並び順で並べ替えた新しい配列を返す。入力配列は変更しない（`'added'` 時も浅いコピーを返す）。
 * - `'added'`: 入力順（登録順）を維持する。
 * - `'category'`: 有効な通常カテゴリ系（個別装備・カテゴリ）→ 有効な複合カテゴリ → 参照切れ（個別装備・その所属カテゴリ・カテゴリ・複合カテゴリのいずれかが `lookup` に存在しない項目）の順。通常カテゴリ系は所属カテゴリ（`master` 優先、`order` 昇順）でまとめ、同一カテゴリ内は個別装備（`master` 優先、`order` 昇順）→ カテゴリ本体の順。複合カテゴリは `master` 優先、`order` 昇順。
 * - `'countDesc'`: `count` の降順。
 * - 同順位の要素はいずれの並び順でも元の順序（登録順）を維持する。
 */
export function sortMemoEntries(
    entries: readonly MemoEntry[],
    order: MemoEntrySortOrder,
    lookup: RequirementLookup,
): MemoEntry[] {
    if (order === 'added') return [...entries];
    const indexed = entries.map((entry, index) => ({ entry, index }));
    indexed.sort((a, b) => {
        if (order === 'countDesc') {
            const diff = b.entry.count - a.entry.count;
            return diff !== 0 ? diff : a.index - b.index;
        }
        const keyDiff = compareTuples(
            getEntryCategorySortKey(a.entry, lookup),
            getEntryCategorySortKey(b.entry, lookup),
        );
        return keyDiff !== 0 ? keyDiff : a.index - b.index;
    });
    return indexed.map((item) => item.entry);
}

function getMissionIncompleteRank(
    mission: Mission | undefined,
    progress: MemoMissionProgress | undefined,
): number {
    if (!mission || !progress) return 2;
    if (progress.hasMissingReference) return 1;
    return progress.isCompleted ? 3 : 0;
}

function getMissionPeriodSortKey(
    mission: Mission | undefined,
): readonly [number, number, number, number] {
    if (!mission) return [1, 0, 0, 0];
    return [
        0,
        PERIOD_ORDER.indexOf(mission.period),
        mission.source === SOURCE.MASTER ? 0 : 1,
        mission.order,
    ];
}

/**
 * メモに登録された任務 ID 一覧（`missionIds`）を指定の並び順で並べ替えた新しい配列を返す。入力配列は変更しない（`'added'` 時も浅いコピーを返す）。
 * - `'added'`: 入力順（登録順）を維持する。
 * - `'incompleteFirst'`: 進行中 → 判定不可（`hasMissingReference`）→ 削除済みまたは進捗未算出（`missionMap` / `progressMap` に未登録）→ 達成（`isCompleted`）の順。
 * - `'period'`: `PERIOD_ORDER` の順 → `master` 優先 → `order` 昇順。削除済み（`missionMap` に未登録）は末尾に置く。`progressMap` は参照しない。
 * - 同順位の要素はいずれの並び順でも元の順序（登録順）を維持する。
 */
export function sortMemoMissionIds(
    missionIds: readonly string[],
    order: MemoMissionSortOrder,
    missionMap: ReadonlyMap<string, Mission>,
    progressMap: ReadonlyMap<string, MemoMissionProgress>,
): string[] {
    if (order === 'added') return [...missionIds];
    const indexed = missionIds.map((id, index) => ({ id, index }));
    indexed.sort((a, b) => {
        if (order === 'incompleteFirst') {
            const rankDiff =
                getMissionIncompleteRank(
                    missionMap.get(a.id),
                    progressMap.get(a.id),
                ) -
                getMissionIncompleteRank(
                    missionMap.get(b.id),
                    progressMap.get(b.id),
                );
            return rankDiff !== 0 ? rankDiff : a.index - b.index;
        }
        const keyDiff = compareTuples(
            getMissionPeriodSortKey(missionMap.get(a.id)),
            getMissionPeriodSortKey(missionMap.get(b.id)),
        );
        return keyDiff !== 0 ? keyDiff : a.index - b.index;
    });
    return indexed.map((item) => item.id);
}
