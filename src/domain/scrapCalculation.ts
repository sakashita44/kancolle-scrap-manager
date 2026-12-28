/**
 * 廃棄リスト計算ロジック
 * 選択された任務から必要最小限の廃棄装備リストを算出する純粋関数群
 */

import {
    LIMITS,
    REQUIREMENT_KIND,
    type RequirementKind,
    type Mission,
    type Category,
    type Equipment,
    type RequirementCategoryGroup,
    type SelectedMissionEntry,
} from '../schema';

// --- 出力型定義 ---

export interface CalcWarning {
    type: 'warning' | 'error';
    message: string;
    missionId?: string;
    missionName?: string;
}

export interface ScrapListItem {
    targetKind: RequirementKind;
    targetId: string;
    name: string;
    categoryName: string;
    count: number;
}

/**
 * ベース任務との比較結果を表示・出力用に表す 4 値ステータス。
 * - `insufficient`: ベース要求に対し補助の廃棄数が不足
 * - `exact`: ベース要求と補助の廃棄数が一致し過不足なし
 * - `surplus`: ベース要求に対し補助の廃棄数が上回り余剰が発生
 * - `excess`: ベース任務には要求されていない補助側の廃棄
 */
export type ComparisonDisplayStatus =
    | 'insufficient'
    | 'exact'
    | 'surplus'
    | 'excess';

export interface ComparisonItem extends ScrapListItem {
    baseCount: number;
    auxiliaryCount: number;
    difference: number;
    status: 'sufficient' | 'insufficient' | 'excess';
}

/**
 * `ComparisonItem` の 3 値 `status` を `ComparisonDisplayStatus` の 4 値へ変換する。
 * `status` が `'sufficient'` の場合は、`difference === 0` なら `'exact'`、それ以外（正の差分を前提）なら `'surplus'` を返す。
 */
export function classifyComparisonStatus(
    item: Pick<ComparisonItem, 'status' | 'difference'>,
): ComparisonDisplayStatus {
    if (item.status === 'insufficient') return 'insufficient';
    if (item.status === 'excess') return 'excess';
    return item.difference === 0 ? 'exact' : 'surplus';
}

function deduplicateWarnings(warnings: CalcWarning[]): CalcWarning[] {
    const seen = new Set<string>();
    const result: CalcWarning[] = [];
    for (const warning of warnings) {
        const key = `${warning.missionId ?? ''}:${warning.message}`;
        if (seen.has(key)) continue;
        seen.add(key);
        result.push(warning);
    }
    return result;
}

function buildScrapListFromRequirements(
    validRequirements: ExpandedRequirement[],
    equipmentMap: Map<string, Equipment>,
    categoryMap: Map<string, Category>,
    requirementCategoryGroupMap: Map<string, RequirementCategoryGroup>,
): ScrapListItem[] {
    if (validRequirements.length === 0) return [];
    const { equipmentReqs, categoryReqs, categoryGroupReqs } =
        groupByKind(validRequirements);
    const equipmentCountMap = aggregateByMax(equipmentReqs);
    const categoryCountMap = aggregateByMax(categoryReqs);
    const categoryGroupCountMap = aggregateByMax(categoryGroupReqs);
    resolveInclusion(
        equipmentCountMap,
        categoryCountMap,
        categoryGroupCountMap,
        equipmentMap,
        categoryMap,
        requirementCategoryGroupMap,
    );
    return generateScrapList(
        equipmentCountMap,
        categoryCountMap,
        categoryGroupCountMap,
        equipmentMap,
        categoryMap,
        requirementCategoryGroupMap,
    );
}

/**
 * 廃棄リスト・ベース任務との比較結果・警告一覧をまとめて算出する。
 * - 合計選択件数（`baseMission` を 1 件として合算）が `0` 件の場合は、すべて空配列を返す。
 * - 合計選択件数が `LIMITS.SELECTED_MISSIONS_MAX` 件を超える場合は、`scrapList` と `comparison` を空配列とし、`warnings` に `type: 'error'` の要素を 1 件返す。
 * - `selectedMissions.baseMission` が `null` の場合、`scrapList` は `auxiliaryMissions` のみを対象とし、`comparison` は空配列を返す。
 * - `baseMission` 指定時、`scrapList` は `baseMission` と `auxiliaryMissions` を統合した結果を返し、`comparison` は `baseMission` に対する `auxiliaryMissions` の過不足を返す。
 * - 警告は `missionId`（未指定は空文字扱い）と `message` の組で重複を除去する。
 */
export function calculateScrapOverview(
    selectedMissions: {
        baseMission: SelectedMissionEntry | null;
        auxiliaryMissions: SelectedMissionEntry[];
    },
    allMissions: Mission[],
    equipmentMap: Map<string, Equipment>,
    categoryMap: Map<string, Category>,
    requirementCategoryGroupMap: Map<string, RequirementCategoryGroup>,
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
            equipmentMap,
            categoryMap,
            requirementCategoryGroupMap,
            collector,
        );

    const validAuxReqs = expandAndValidate(selectedMissions.auxiliaryMissions);

    if (!selectedMissions.baseMission) {
        return {
            scrapList: buildScrapListFromRequirements(
                validAuxReqs,
                equipmentMap,
                categoryMap,
                requirementCategoryGroupMap,
            ),
            comparison: [],
            warnings: deduplicateWarnings(collector.getAll()),
        };
    }

    const validBaseReqs = expandAndValidate([selectedMissions.baseMission]);
    const baseList = buildScrapListFromRequirements(
        validBaseReqs,
        equipmentMap,
        categoryMap,
        requirementCategoryGroupMap,
    );
    const auxList = buildScrapListFromRequirements(
        validAuxReqs,
        equipmentMap,
        categoryMap,
        requirementCategoryGroupMap,
    );
    const scrapList = buildScrapListFromRequirements(
        [...validBaseReqs, ...validAuxReqs],
        equipmentMap,
        categoryMap,
        requirementCategoryGroupMap,
    );
    const comparison = calculateDifference(
        baseList,
        auxList,
        equipmentMap,
        requirementCategoryGroupMap,
    );

    return {
        scrapList,
        comparison,
        warnings: deduplicateWarnings(collector.getAll()),
    };
}

// --- WarningCollector ---

class WarningCollector {
    private items: CalcWarning[] = [];

    addWarning(
        message: string,
        context?: { missionId?: string; missionName?: string },
    ): void {
        this.items.push({ type: 'warning', message, ...context });
    }

    addError(message: string): void {
        this.items.push({ type: 'error', message });
    }

    getAll(): CalcWarning[] {
        return this.items;
    }
}

// --- 内部型 ---

interface ExpandedRequirement {
    missionId: string;
    missionName: string;
    kind: RequirementKind;
    targetId: string;
    count: number;
}

// --- メイン計算 ---

export function calculateScrapList(
    selectedMissions: SelectedMissionEntry[],
    allMissions: Mission[],
    equipmentMap: Map<string, Equipment>,
    categoryMap: Map<string, Category>,
    requirementCategoryGroupMap: Map<string, RequirementCategoryGroup>,
): { scrapList: ScrapListItem[]; warnings: CalcWarning[] } {
    const collector = new WarningCollector();

    // フェーズ1: 事前チェック
    if (!selectedMissions || selectedMissions.length === 0) {
        return { scrapList: [], warnings: [] };
    }

    if (selectedMissions.length > LIMITS.SELECTED_MISSIONS_MAX) {
        collector.addError(
            `選択可能な任務数は最大${LIMITS.SELECTED_MISSIONS_MAX}件です`,
        );
        return { scrapList: [], warnings: collector.getAll() };
    }

    // フェーズ2: 要求装備の展開
    const missionMap = new Map(allMissions.map((m) => [m.id, m]));
    const allRequirements = expandRequirements(
        selectedMissions,
        missionMap,
        collector,
    );

    // フェーズ2.5: 整合性チェック
    const validRequirements = validateRequirements(
        allRequirements,
        equipmentMap,
        categoryMap,
        requirementCategoryGroupMap,
        collector,
    );

    const scrapList = buildScrapListFromRequirements(
        validRequirements,
        equipmentMap,
        categoryMap,
        requirementCategoryGroupMap,
    );

    return { scrapList, warnings: collector.getAll() };
}

// --- フェーズ2: 要求装備の展開 ---

function expandRequirements(
    selectedMissions: SelectedMissionEntry[],
    missionMap: Map<string, Mission>,
    collector: WarningCollector,
): ExpandedRequirement[] {
    const result: ExpandedRequirement[] = [];

    for (const selected of selectedMissions) {
        const mission = missionMap.get(selected.missionId);

        if (!mission) {
            collector.addWarning(
                `任務ID "${selected.missionId}" が見つかりません`,
                { missionId: selected.missionId },
            );
            continue;
        }

        if (!mission.reqs || mission.reqs.length === 0) continue;

        for (const req of mission.reqs) {
            result.push({
                missionId: mission.id,
                missionName: mission.name,
                kind: req.kind,
                targetId: req.id,
                count: req.count,
            });
        }
    }

    return result;
}

// --- フェーズ2.5: 整合性チェック ---

function validateRequirements(
    reqs: ExpandedRequirement[],
    equipmentMap: Map<string, Equipment>,
    categoryMap: Map<string, Category>,
    requirementCategoryGroupMap: Map<string, RequirementCategoryGroup>,
    collector: WarningCollector,
): ExpandedRequirement[] {
    return reqs.filter((req) => {
        if (req.kind === REQUIREMENT_KIND.CATEGORY) {
            if (!categoryMap.has(req.targetId)) {
                collector.addWarning(
                    `カテゴリID "${req.targetId}" が存在しません`,
                    {
                        missionId: req.missionId,
                        missionName: req.missionName,
                    },
                );
                return false;
            }
        } else if (req.kind === REQUIREMENT_KIND.EQUIPMENT) {
            if (!equipmentMap.has(req.targetId)) {
                collector.addWarning(
                    `装備ID "${req.targetId}" が存在しません`,
                    {
                        missionId: req.missionId,
                        missionName: req.missionName,
                    },
                );
                return false;
            }
        } else {
            const requirementCategoryGroup = requirementCategoryGroupMap.get(
                req.targetId,
            );
            if (!requirementCategoryGroup) {
                collector.addWarning(
                    `要求カテゴリグループID "${req.targetId}" が存在しません`,
                    {
                        missionId: req.missionId,
                        missionName: req.missionName,
                    },
                );
                return false;
            }
            if (requirementCategoryGroup.categoryIds.length === 0) {
                collector.addWarning(
                    `要求カテゴリグループID "${req.targetId}" にカテゴリが含まれていません`,
                    {
                        missionId: req.missionId,
                        missionName: req.missionName,
                    },
                );
                return false;
            }

            const missingCategoryIds =
                requirementCategoryGroup.categoryIds.filter(
                    (categoryId) => !categoryMap.has(categoryId),
                );
            const hasValidCategoryId =
                requirementCategoryGroup.categoryIds.some((categoryId) =>
                    categoryMap.has(categoryId),
                );
            if (!hasValidCategoryId) {
                collector.addWarning(
                    `要求カテゴリグループID "${req.targetId}" のカテゴリIDがすべて無効です`,
                    {
                        missionId: req.missionId,
                        missionName: req.missionName,
                    },
                );
                return false;
            }

            if (missingCategoryIds.length > 0) {
                collector.addWarning(
                    `要求カテゴリグループID "${req.targetId}" に存在しないカテゴリIDが含まれています（無効IDは計算から除外）: ${missingCategoryIds.join(', ')}`,
                    {
                        missionId: req.missionId,
                        missionName: req.missionName,
                    },
                );
            }
        }
        return true;
    });
}

// --- フェーズ3: 種別ごとにグループ化 ---

function groupByKind(reqs: ExpandedRequirement[]): {
    equipmentReqs: ExpandedRequirement[];
    categoryReqs: ExpandedRequirement[];
    categoryGroupReqs: ExpandedRequirement[];
} {
    const equipmentReqs: ExpandedRequirement[] = [];
    const categoryReqs: ExpandedRequirement[] = [];
    const categoryGroupReqs: ExpandedRequirement[] = [];

    for (const req of reqs) {
        if (req.kind === REQUIREMENT_KIND.CATEGORY) {
            categoryReqs.push(req);
        } else if (req.kind === REQUIREMENT_KIND.CATEGORY_GROUP) {
            categoryGroupReqs.push(req);
        } else {
            equipmentReqs.push(req);
        }
    }

    return { equipmentReqs, categoryReqs, categoryGroupReqs };
}

// --- フェーズ4/5: MAX集計 ---

function aggregateByMax(reqs: ExpandedRequirement[]): Map<string, number> {
    const countMap = new Map<string, number>();

    for (const req of reqs) {
        const current = countMap.get(req.targetId) ?? 0;
        countMap.set(req.targetId, Math.max(current, req.count));
    }

    return countMap;
}

// --- フェーズ6: 包含関係の解決 ---

function resolveInclusion(
    equipmentCountMap: Map<string, number>,
    categoryCountMap: Map<string, number>,
    categoryGroupCountMap: Map<string, number>,
    equipmentMap: Map<string, Equipment>,
    categoryMap: Map<string, Category>,
    requirementCategoryGroupMap: Map<string, RequirementCategoryGroup>,
): void {
    for (const [categoryId, categoryCount] of categoryCountMap) {
        let itemTotalInCategory = 0;
        for (const [eqId, eqCount] of equipmentCountMap) {
            const equipment = equipmentMap.get(eqId);
            if (equipment && equipment.categoryId === categoryId) {
                itemTotalInCategory += eqCount;
            }
        }

        const remaining = categoryCount - itemTotalInCategory;
        if (remaining <= 0) {
            categoryCountMap.delete(categoryId);
        } else {
            categoryCountMap.set(categoryId, remaining);
        }
    }

    for (const [categoryGroupId, categoryGroupCount] of categoryGroupCountMap) {
        const requirementCategoryGroup =
            requirementCategoryGroupMap.get(categoryGroupId);
        if (!requirementCategoryGroup) {
            continue;
        }

        const categoryIds = new Set(
            requirementCategoryGroup.categoryIds.filter((categoryId) =>
                categoryMap.has(categoryId),
            ),
        );
        if (categoryIds.size === 0) {
            categoryGroupCountMap.delete(categoryGroupId);
            continue;
        }
        let coveredCount = 0;

        for (const [eqId, eqCount] of equipmentCountMap) {
            const equipment = equipmentMap.get(eqId);
            if (equipment && categoryIds.has(equipment.categoryId)) {
                coveredCount += eqCount;
            }
        }

        for (const [categoryId, categoryCount] of categoryCountMap) {
            if (categoryIds.has(categoryId)) {
                coveredCount += categoryCount;
            }
        }

        const remaining = categoryGroupCount - coveredCount;
        if (remaining <= 0) {
            categoryGroupCountMap.delete(categoryGroupId);
        } else {
            categoryGroupCountMap.set(categoryGroupId, remaining);
        }
    }
}

// --- フェーズ7: 廃棄リスト生成 ---

function generateScrapList(
    equipmentCountMap: Map<string, number>,
    categoryCountMap: Map<string, number>,
    categoryGroupCountMap: Map<string, number>,
    equipmentMap: Map<string, Equipment>,
    categoryMap: Map<string, Category>,
    requirementCategoryGroupMap: Map<string, RequirementCategoryGroup>,
): ScrapListItem[] {
    const scrapList: ScrapListItem[] = [];

    for (const [eqId, count] of equipmentCountMap) {
        const equipment = equipmentMap.get(eqId);
        if (equipment) {
            const category = categoryMap.get(equipment.categoryId);
            scrapList.push({
                targetKind: REQUIREMENT_KIND.EQUIPMENT,
                targetId: equipment.id,
                name: equipment.name,
                categoryName: category?.name ?? equipment.categoryId,
                count,
            });
        }
    }

    for (const [categoryId, count] of categoryCountMap) {
        const category = categoryMap.get(categoryId);
        if (category) {
            scrapList.push({
                targetKind: REQUIREMENT_KIND.CATEGORY,
                targetId: categoryId,
                name: category.name,
                categoryName: category.name,
                count,
            });
        }
    }

    for (const [categoryGroupId, count] of categoryGroupCountMap) {
        const requirementCategoryGroup =
            requirementCategoryGroupMap.get(categoryGroupId);
        if (requirementCategoryGroup) {
            scrapList.push({
                targetKind: REQUIREMENT_KIND.CATEGORY_GROUP,
                targetId: categoryGroupId,
                name: requirementCategoryGroup.name,
                categoryName: requirementCategoryGroup.name,
                count,
            });
        }
    }

    scrapList.sort((a, b) =>
        a.categoryName.localeCompare(b.categoryName, 'ja'),
    );

    return scrapList;
}

// --- 過不足計算 ---

export function calculateScrapComparison(
    selectedMissions: {
        baseMission: SelectedMissionEntry | null;
        auxiliaryMissions: SelectedMissionEntry[];
    },
    allMissions: Mission[],
    equipmentMap: Map<string, Equipment>,
    categoryMap: Map<string, Category>,
    requirementCategoryGroupMap: Map<string, RequirementCategoryGroup>,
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
            equipmentMap,
            categoryMap,
            requirementCategoryGroupMap,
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
        equipmentMap,
        categoryMap,
        requirementCategoryGroupMap,
    );

    const auxResult = calculateScrapList(
        selectedMissions.auxiliaryMissions,
        allMissions,
        equipmentMap,
        categoryMap,
        requirementCategoryGroupMap,
    );

    const comparison = calculateDifference(
        baseResult.scrapList,
        auxResult.scrapList,
        equipmentMap,
        requirementCategoryGroupMap,
    );

    return {
        baseRequirements: baseResult.scrapList,
        auxiliaryScrapList: auxResult.scrapList,
        comparison,
        warnings: [...baseResult.warnings, ...auxResult.warnings],
    };
}

// --- 過不足の詳細計算 ---

function calculateDifference(
    baseReqs: ScrapListItem[],
    auxList: ScrapListItem[],
    equipmentMap: Map<string, Equipment>,
    requirementCategoryGroupMap: Map<string, RequirementCategoryGroup>,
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
                    const eq = equipmentMap.get(auxItem.targetId);
                    if (eq && eq.categoryId === categoryId) {
                        auxiliaryCount += auxItem.count;
                    }
                }
            }
        } else {
            const requirementCategoryGroup = requirementCategoryGroupMap.get(
                baseReq.targetId,
            );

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
                    const eq = equipmentMap.get(auxItem.targetId);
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
                const eq = equipmentMap.get(auxItem.targetId);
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
                    requirementCategoryGroupMap.get(b.targetId);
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
                    requirementCategoryGroupMap.get(b.targetId);
                const eq = equipmentMap.get(auxItem.targetId);
                return requirementCategoryGroup && eq
                    ? requirementCategoryGroup.categoryIds.includes(
                          eq.categoryId,
                      )
                    : false;
            }
            return false;
        });

        if (existsInBase) continue;

        // ベース側の廃棄が補助要求の範囲に含まれる場合, その分だけ追加廃棄は不要になる
        const coveredByBase = countBaseCoveredBy(
            auxItem,
            baseReqs,
            equipmentMap,
            requirementCategoryGroupMap,
        );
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

/**
 * 補助要求の対象範囲に含まれるベース要求の合計数を求める
 * ベース側の廃棄リストは包含解決済みのため, 対象が重複して計上されることはない
 */
function countBaseCoveredBy(
    auxItem: ScrapListItem,
    baseReqs: ScrapListItem[],
    equipmentMap: Map<string, Equipment>,
    requirementCategoryGroupMap: Map<string, RequirementCategoryGroup>,
): number {
    if (auxItem.targetKind === REQUIREMENT_KIND.EQUIPMENT) return 0;

    if (auxItem.targetKind === REQUIREMENT_KIND.CATEGORY) {
        let covered = 0;
        for (const baseReq of baseReqs) {
            if (baseReq.targetKind !== REQUIREMENT_KIND.EQUIPMENT) continue;
            const equipment = equipmentMap.get(baseReq.targetId);
            if (equipment && equipment.categoryId === auxItem.targetId) {
                covered += baseReq.count;
            }
        }
        return covered;
    }

    const requirementCategoryGroup = requirementCategoryGroupMap.get(
        auxItem.targetId,
    );
    if (!requirementCategoryGroup) return 0;

    const categoryIdSet = new Set(requirementCategoryGroup.categoryIds);
    let covered = 0;
    for (const baseReq of baseReqs) {
        if (baseReq.targetKind === REQUIREMENT_KIND.EQUIPMENT) {
            const equipment = equipmentMap.get(baseReq.targetId);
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
