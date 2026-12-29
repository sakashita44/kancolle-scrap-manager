import type { Mission, Requirement, SelectedMissionEntry } from '../schema';
import {
    WarningCollector,
    buildScrapListFromRequirements,
    expandRequirements,
    validateRequirements,
    type RequirementLookup,
    type ScrapListItem,
} from './scrapCalculation';

export interface MissionCompatibility {
    missionId: string;
    additionalScrapCount: number;
    savedScrapCount: number;
    standaloneScrapCount: number;
}

export interface CompatibleMissionEntry {
    mission: Mission;
    compatibility: MissionCompatibility;
}

/**
 * 選択中任務から抽出した重複判定用の対象 ID 集合。
 * いずれの集合も有効な要求のみを含み、カテゴリ ID は `lookup.categories` に存在するものに限る。
 * - `selectedEquipmentIds`: 個別装備要求の装備 ID（個別装備同士の重複判定に使用）
 * - `selectedEquipmentCategoryIds`: 個別装備要求が属するカテゴリ ID（カテゴリ・カテゴリグループ要求との重複判定にのみ使用し、同カテゴリの別装備同士は重複とみなさない）
 * - `selectedAnyCategoryIds`: カテゴリ要求およびカテゴリグループ要求を展開したカテゴリ ID（全種別の重複判定に使用）
 */
export interface SelectedRequirementTargets {
    selectedEquipmentIds: ReadonlySet<string>;
    selectedEquipmentCategoryIds: ReadonlySet<string>;
    selectedAnyCategoryIds: ReadonlySet<string>;
}

function sumScrapCount(items: ScrapListItem[]): number {
    let total = 0;
    for (const item of items) {
        total += item.count;
    }
    return total;
}

/**
 * 各候補任務を現在の選択任務へ追加したときの相性指標を `missionId` をキーとする `Map` で返す。
 * 選択任務が 0 件の場合は空の `Map` を返す。すでに選択中の任務、`excludedMissionIds` に含まれる任務、および `allMissions` から要求を展開・検証した際に警告（`CalcWarning`）が 1 件以上発生した候補任務は評価対象から除外する。
 * 選択任務側で発生した警告は無視し、有効な要求のみを合算して比較する。
 */
export function evaluateMissionCompatibility(
    selectedMissions: {
        baseMission: SelectedMissionEntry | null;
        auxiliaryMissions: SelectedMissionEntry[];
    },
    candidateMissions: readonly Mission[],
    allMissions: readonly Mission[],
    lookup: RequirementLookup,
    excludedMissionIds?: ReadonlySet<string>,
): Map<string, MissionCompatibility> {
    const result = new Map<string, MissionCompatibility>();
    const selectedEntries: SelectedMissionEntry[] = [];
    if (selectedMissions.baseMission) {
        selectedEntries.push(selectedMissions.baseMission);
    }
    selectedEntries.push(...selectedMissions.auxiliaryMissions);

    if (selectedEntries.length === 0) return result;

    const selectedIdSet = new Set(selectedEntries.map((e) => e.missionId));
    const missionMap = new Map(allMissions.map((m) => [m.id, m]));

    const selectedCollector = new WarningCollector();
    const validSelectedReqs = validateRequirements(
        expandRequirements(selectedEntries, missionMap, selectedCollector),
        lookup,
        selectedCollector,
    );
    const currentTotal = sumScrapCount(
        buildScrapListFromRequirements(validSelectedReqs, lookup),
    );

    for (const candidate of candidateMissions) {
        if (selectedIdSet.has(candidate.id)) continue;
        if (excludedMissionIds?.has(candidate.id)) continue;

        const candidateCollector = new WarningCollector();
        const validCandidateReqs = validateRequirements(
            expandRequirements(
                [{ missionId: candidate.id }],
                missionMap,
                candidateCollector,
            ),
            lookup,
            candidateCollector,
        );

        if (candidateCollector.getAll().length > 0) continue;

        const standaloneScrapCount = sumScrapCount(
            buildScrapListFromRequirements(validCandidateReqs, lookup),
        );
        const combinedTotal = sumScrapCount(
            buildScrapListFromRequirements(
                [...validSelectedReqs, ...validCandidateReqs],
                lookup,
            ),
        );
        const additionalScrapCount = combinedTotal - currentTotal;
        const savedScrapCount = standaloneScrapCount - additionalScrapCount;

        result.set(candidate.id, {
            missionId: candidate.id,
            additionalScrapCount,
            savedScrapCount,
            standaloneScrapCount,
        });
    }

    return result;
}

/**
 * `compatibilityMap` に含まれ、`savedScrapCount > 0` の任務を抽出して新しい配列で返す。
 * `additionalScrapCount` の昇順、`savedScrapCount` の降順、`missions` での出現順で並べ替える。
 * `compatibilityMap` が空の場合は空配列を返す。
 */
export function getCompatibleMissions(
    missions: readonly Mission[],
    compatibilityMap: ReadonlyMap<string, MissionCompatibility>,
): CompatibleMissionEntry[] {
    if (compatibilityMap.size === 0) return [];

    const entries: { entry: CompatibleMissionEntry; index: number }[] = [];
    for (let index = 0; index < missions.length; index += 1) {
        const mission = missions[index];
        const compatibility = compatibilityMap.get(mission.id);
        if (!compatibility || compatibility.savedScrapCount <= 0) continue;
        entries.push({ entry: { mission, compatibility }, index });
    }

    entries.sort((a, b) => {
        if (
            a.entry.compatibility.additionalScrapCount !==
            b.entry.compatibility.additionalScrapCount
        ) {
            return (
                a.entry.compatibility.additionalScrapCount -
                b.entry.compatibility.additionalScrapCount
            );
        }
        if (
            a.entry.compatibility.savedScrapCount !==
            b.entry.compatibility.savedScrapCount
        ) {
            return (
                b.entry.compatibility.savedScrapCount -
                a.entry.compatibility.savedScrapCount
            );
        }
        return a.index - b.index;
    });

    return entries.map((item) => item.entry);
}

/**
 * ベース任務と補助任務を合わせた選択任務から、要求の重複判定に使う対象集合を返す。
 * 選択任務が 0 件の場合はすべて空集合を返す。要求の展開・検証で発生した警告は無視し、有効な要求のみを集計する。
 * `categoryGroup` 要求はグループ ID ではなく、配下の有効な `categoryIds` へ展開して `selectedAnyCategoryIds` に格納する。
 */
export function collectSelectedRequirementTargets(
    selectedMissions: {
        baseMission: SelectedMissionEntry | null;
        auxiliaryMissions: SelectedMissionEntry[];
    },
    allMissions: readonly Mission[],
    lookup: RequirementLookup,
): SelectedRequirementTargets {
    const selectedEquipmentIds = new Set<string>();
    const selectedEquipmentCategoryIds = new Set<string>();
    const selectedAnyCategoryIds = new Set<string>();

    const selectedEntries: SelectedMissionEntry[] = [];
    if (selectedMissions.baseMission) {
        selectedEntries.push(selectedMissions.baseMission);
    }
    selectedEntries.push(...selectedMissions.auxiliaryMissions);
    if (selectedEntries.length === 0) {
        return {
            selectedEquipmentIds,
            selectedEquipmentCategoryIds,
            selectedAnyCategoryIds,
        };
    }

    const missionMap = new Map(allMissions.map((m) => [m.id, m]));
    const collector = new WarningCollector();
    const validSelectedReqs = validateRequirements(
        expandRequirements(selectedEntries, missionMap, collector),
        lookup,
        collector,
    );

    for (const req of validSelectedReqs) {
        if (req.kind === 'equipment') {
            selectedEquipmentIds.add(req.targetId);
            const eq = lookup.equipments.get(req.targetId);
            if (eq && lookup.categories.has(eq.categoryId)) {
                selectedEquipmentCategoryIds.add(eq.categoryId);
            }
        } else if (req.kind === 'category') {
            if (lookup.categories.has(req.targetId)) {
                selectedAnyCategoryIds.add(req.targetId);
            }
        } else if (req.kind === 'categoryGroup') {
            const group = lookup.requirementCategoryGroups.get(req.targetId);
            if (!group) continue;
            for (const categoryId of group.categoryIds) {
                if (lookup.categories.has(categoryId)) {
                    selectedAnyCategoryIds.add(categoryId);
                }
            }
        }
    }

    return {
        selectedEquipmentIds,
        selectedEquipmentCategoryIds,
        selectedAnyCategoryIds,
    };
}

/**
 * `req` が `targets`（選択中任務の要求集合）と重複するかを相互（対称）に判定する。
 * 廃棄計算における一方向の包含判定とは異なり、個別装備とカテゴリ／カテゴリグループ、およびカテゴリとカテゴリグループの間は双方向に `true` を返す。
 * - `equipment`: 同一装備 ID、または所属カテゴリが `selectedAnyCategoryIds` に含まれる場合に `true`（同カテゴリの別装備同士は `false`）
 * - `category`: `selectedAnyCategoryIds` または `selectedEquipmentCategoryIds` に含まれる場合に `true`
 * - `categoryGroup`: 配下の `categoryIds` のいずれかが上記 2 集合に含まれる場合に `true`
 * `lookup` に存在しない `categoryGroup`、および `selectedEquipmentIds` に含まれず `lookup` にも存在しない `equipment` は `false` を返す。
 */
export function isRequirementOverlapping(
    req: Requirement,
    targets: SelectedRequirementTargets,
    lookup: RequirementLookup,
): boolean {
    if (req.kind === 'equipment') {
        if (targets.selectedEquipmentIds.has(req.id)) return true;
        const eq = lookup.equipments.get(req.id);
        return eq ? targets.selectedAnyCategoryIds.has(eq.categoryId) : false;
    }

    if (req.kind === 'category') {
        return (
            targets.selectedAnyCategoryIds.has(req.id) ||
            targets.selectedEquipmentCategoryIds.has(req.id)
        );
    }

    const group = lookup.requirementCategoryGroups.get(req.id);
    if (!group) return false;
    return group.categoryIds.some(
        (categoryId) =>
            targets.selectedAnyCategoryIds.has(categoryId) ||
            targets.selectedEquipmentCategoryIds.has(categoryId),
    );
}
