import {
    LIMITS,
    REQUIREMENT_KIND,
    type Mission,
    type SelectedMissionEntry,
} from '../schema';
import {
    WarningCollector,
    buildScrapListFromRequirements,
    calculateScrapList,
    deduplicateWarnings,
    expandRequirements,
    validateRequirements,
    type CalcWarning,
    type RequirementLookup,
    type ScrapListItem,
} from './scrapCalculation';

export type ComparisonDisplayStatus =
    | 'insufficient'
    | 'exact'
    | 'surplus'
    | 'excess';

/**
 * ベース任務と補助任務群の比較結果項目。
 * `status === 'excess'` の場合、`baseCount` は `0` となり、`count` / `auxiliaryCount` / `difference` には元の補助要求数ではなくベース要求でカバーされた分を差し引いた残余が入る。
 */
export interface ComparisonItem extends ScrapListItem {
    baseCount: number;
    auxiliaryCount: number;
    difference: number;
    status: 'sufficient' | 'insufficient' | 'excess';
}

/** `status === 'sufficient'` を `difference === 0`（`'exact'`）と正値（`'surplus'`）に分類し、その他のステータスはそのまま返す。 */
export function classifyComparisonStatus(
    item: Pick<ComparisonItem, 'status' | 'difference'>,
): ComparisonDisplayStatus {
    if (item.status === 'insufficient') return 'insufficient';
    if (item.status === 'excess') return 'excess';
    return item.difference === 0 ? 'exact' : 'surplus';
}

/**
 * ベース任務と補助任務群から、統合廃棄リスト・比較結果・重複排除済み警告一覧を一括で算出する。
 * 合計件数が `LIMITS.SELECTED_MISSIONS_MAX` 件を超過した場合は空の `scrapList` / `comparison` と `error` 警告を返す。`baseMission` が `null` の場合は `comparison` を空配列で返す。
 */
export function calculateScrapOverview(
    selectedMissions: {
        baseMission: SelectedMissionEntry | null;
        auxiliaryMissions: SelectedMissionEntry[];
    },
    allMissions: Mission[],
    lookup: RequirementLookup,
): {
    scrapList: ScrapListItem[];
    comparison: ComparisonItem[];
    warnings: CalcWarning[];
} {
    const collector = new WarningCollector();
    const totalCount =
        (selectedMissions.baseMission ? 1 : 0) +
        selectedMissions.auxiliaryMissions.length;

    if (totalCount === 0) {
        return { scrapList: [], comparison: [], warnings: [] };
    }

    if (totalCount > LIMITS.SELECTED_MISSIONS_MAX) {
        collector.addError(
            `選択可能な任務数は最大${LIMITS.SELECTED_MISSIONS_MAX}件です`,
        );
        return {
            scrapList: [],
            comparison: [],
            warnings: deduplicateWarnings(collector.getAll()),
        };
    }

    const missionMap = new Map(allMissions.map((m) => [m.id, m]));
    const expandAndValidate = (entries: SelectedMissionEntry[]) =>
        validateRequirements(
            expandRequirements(entries, missionMap, collector),
            lookup,
            collector,
        );

    const validAuxReqs = expandAndValidate(selectedMissions.auxiliaryMissions);

    if (!selectedMissions.baseMission) {
        return {
            scrapList: buildScrapListFromRequirements(validAuxReqs, lookup),
            comparison: [],
            warnings: deduplicateWarnings(collector.getAll()),
        };
    }

    const validBaseReqs = expandAndValidate([selectedMissions.baseMission]);
    const baseList = buildScrapListFromRequirements(validBaseReqs, lookup);
    const auxList = buildScrapListFromRequirements(validAuxReqs, lookup);
    const scrapList = buildScrapListFromRequirements(
        [...validBaseReqs, ...validAuxReqs],
        lookup,
    );
    const comparison = calculateDifference(baseList, auxList, lookup);

    return {
        scrapList,
        comparison,
        warnings: deduplicateWarnings(collector.getAll()),
    };
}

/**
 * ベース任務と補助任務群を個別に `calculateScrapList` で算出し、その比較結果を返す。
 * ベース・補助それぞれの上限チェックのみ行い、合計件数の上限超過エラー判定や警告の重複排除は行わない。
 */
export function calculateScrapComparison(
    selectedMissions: {
        baseMission: SelectedMissionEntry | null;
        auxiliaryMissions: SelectedMissionEntry[];
    },
    allMissions: Mission[],
    lookup: RequirementLookup,
): {
    baseRequirements: ScrapListItem[];
    auxiliaryScrapList: ScrapListItem[];
    comparison: ComparisonItem[];
    warnings: CalcWarning[];
} {
    if (!selectedMissions.baseMission) {
        const auxResult = calculateScrapList(
            selectedMissions.auxiliaryMissions,
            allMissions,
            lookup,
        );
        return {
            baseRequirements: [],
            auxiliaryScrapList: auxResult.scrapList,
            comparison: [],
            warnings: auxResult.warnings,
        };
    }

    const baseResult = calculateScrapList(
        [selectedMissions.baseMission],
        allMissions,
        lookup,
    );

    const auxResult = calculateScrapList(
        selectedMissions.auxiliaryMissions,
        allMissions,
        lookup,
    );

    const comparison = calculateDifference(
        baseResult.scrapList,
        auxResult.scrapList,
        lookup,
    );

    return {
        baseRequirements: baseResult.scrapList,
        auxiliaryScrapList: auxResult.scrapList,
        comparison,
        warnings: [...baseResult.warnings, ...auxResult.warnings],
    };
}

function calculateDifference(
    baseReqs: ScrapListItem[],
    auxList: ScrapListItem[],
    lookup: RequirementLookup,
): ComparisonItem[] {
    const comparison: ComparisonItem[] = [];

    for (const baseReq of baseReqs) {
        let auxiliaryCount = 0;

        if (baseReq.targetKind === REQUIREMENT_KIND.EQUIPMENT) {
            const auxItem = auxList.find(
                (a) => a.targetId === baseReq.targetId,
            );
            if (auxItem) auxiliaryCount = auxItem.count;
        } else if (baseReq.targetKind === REQUIREMENT_KIND.CATEGORY) {
            const categoryId = baseReq.targetId;

            const auxCategory = auxList.find(
                (a) =>
                    a.targetKind === REQUIREMENT_KIND.CATEGORY &&
                    a.targetId === categoryId,
            );
            if (auxCategory) auxiliaryCount += auxCategory.count;

            for (const auxItem of auxList) {
                if (auxItem.targetKind === REQUIREMENT_KIND.EQUIPMENT) {
                    const eq = lookup.equipments.get(auxItem.targetId);
                    if (eq && eq.categoryId === categoryId) {
                        auxiliaryCount += auxItem.count;
                    }
                }
            }
        } else {
            const requirementCategoryGroup =
                lookup.requirementCategoryGroups.get(baseReq.targetId);

            if (!requirementCategoryGroup) {
                continue;
            }

            const categoryIdSet = new Set(requirementCategoryGroup.categoryIds);

            const auxCategoryGroup = auxList.find(
                (a) =>
                    a.targetKind === REQUIREMENT_KIND.CATEGORY_GROUP &&
                    a.targetId === baseReq.targetId,
            );
            if (auxCategoryGroup) auxiliaryCount += auxCategoryGroup.count;

            for (const auxItem of auxList) {
                if (auxItem.targetKind === REQUIREMENT_KIND.CATEGORY) {
                    if (categoryIdSet.has(auxItem.targetId)) {
                        auxiliaryCount += auxItem.count;
                    }
                } else if (auxItem.targetKind === REQUIREMENT_KIND.EQUIPMENT) {
                    const eq = lookup.equipments.get(auxItem.targetId);
                    if (eq && categoryIdSet.has(eq.categoryId)) {
                        auxiliaryCount += auxItem.count;
                    }
                }
            }
        }

        const difference = auxiliaryCount - baseReq.count;
        comparison.push({
            ...baseReq,
            baseCount: baseReq.count,
            auxiliaryCount,
            difference,
            status: difference >= 0 ? 'sufficient' : 'insufficient',
        });
    }

    for (const auxItem of auxList) {
        const existsInBase = baseReqs.some((b) => {
            if (
                b.targetKind === REQUIREMENT_KIND.EQUIPMENT &&
                auxItem.targetKind === REQUIREMENT_KIND.EQUIPMENT
            ) {
                return b.targetId === auxItem.targetId;
            }
            if (
                b.targetKind === REQUIREMENT_KIND.CATEGORY &&
                auxItem.targetKind === REQUIREMENT_KIND.CATEGORY
            ) {
                return b.targetId === auxItem.targetId;
            }
            if (
                b.targetKind === REQUIREMENT_KIND.CATEGORY &&
                auxItem.targetKind === REQUIREMENT_KIND.EQUIPMENT
            ) {
                const eq = lookup.equipments.get(auxItem.targetId);
                return eq !== undefined && eq.categoryId === b.targetId;
            }
            if (
                b.targetKind === REQUIREMENT_KIND.CATEGORY_GROUP &&
                auxItem.targetKind === REQUIREMENT_KIND.CATEGORY_GROUP
            ) {
                return b.targetId === auxItem.targetId;
            }
            if (
                b.targetKind === REQUIREMENT_KIND.CATEGORY_GROUP &&
                auxItem.targetKind === REQUIREMENT_KIND.CATEGORY
            ) {
                const requirementCategoryGroup =
                    lookup.requirementCategoryGroups.get(b.targetId);
                return requirementCategoryGroup
                    ? requirementCategoryGroup.categoryIds.includes(
                          auxItem.targetId,
                      )
                    : false;
            }
            if (
                b.targetKind === REQUIREMENT_KIND.CATEGORY_GROUP &&
                auxItem.targetKind === REQUIREMENT_KIND.EQUIPMENT
            ) {
                const requirementCategoryGroup =
                    lookup.requirementCategoryGroups.get(b.targetId);
                const eq = lookup.equipments.get(auxItem.targetId);
                return requirementCategoryGroup && eq
                    ? requirementCategoryGroup.categoryIds.includes(
                          eq.categoryId,
                      )
                    : false;
            }
            return false;
        });

        if (existsInBase) continue;

        const coveredByBase = countBaseCoveredBy(auxItem, baseReqs, lookup);
        const residual = auxItem.count - coveredByBase;
        if (residual <= 0) continue;

        comparison.push({
            ...auxItem,
            count: residual,
            baseCount: 0,
            auxiliaryCount: residual,
            difference: residual,
            status: 'excess',
        });
    }

    comparison.sort((a, b) =>
        a.categoryName.localeCompare(b.categoryName, 'ja'),
    );

    return comparison;
}

function countBaseCoveredBy(
    auxItem: ScrapListItem,
    baseReqs: ScrapListItem[],
    lookup: RequirementLookup,
): number {
    if (auxItem.targetKind === REQUIREMENT_KIND.EQUIPMENT) return 0;

    if (auxItem.targetKind === REQUIREMENT_KIND.CATEGORY) {
        let covered = 0;
        for (const baseReq of baseReqs) {
            if (baseReq.targetKind !== REQUIREMENT_KIND.EQUIPMENT) continue;
            const equipment = lookup.equipments.get(baseReq.targetId);
            if (equipment && equipment.categoryId === auxItem.targetId) {
                covered += baseReq.count;
            }
        }
        return covered;
    }

    const requirementCategoryGroup = lookup.requirementCategoryGroups.get(
        auxItem.targetId,
    );
    if (!requirementCategoryGroup) return 0;

    const categoryIdSet = new Set(requirementCategoryGroup.categoryIds);
    let covered = 0;
    for (const baseReq of baseReqs) {
        if (baseReq.targetKind === REQUIREMENT_KIND.EQUIPMENT) {
            const equipment = lookup.equipments.get(baseReq.targetId);
            if (equipment && categoryIdSet.has(equipment.categoryId)) {
                covered += baseReq.count;
            }
        } else if (baseReq.targetKind === REQUIREMENT_KIND.CATEGORY) {
            if (categoryIdSet.has(baseReq.targetId)) {
                covered += baseReq.count;
            }
        }
    }
    return covered;
}
