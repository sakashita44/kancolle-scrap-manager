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

export interface RequirementLookup {
    equipments: ReadonlyMap<string, Equipment>;
    categories: ReadonlyMap<string, Category>;
    requirementCategoryGroups: ReadonlyMap<string, RequirementCategoryGroup>;
}

export interface CalcWarning {
    type: 'warning' | 'error';
    message: string;
    missionId?: string;
    missionName?: string;
}

/**
 * 集計・包含解決後の廃棄リスト項目。
 * `count` は他要求との MAX 集計および包含差し引き後の残余廃棄数を表す。`name` には「（種別不問）」などの表示用装飾を含めない。
 */
export interface ScrapListItem {
    targetKind: RequirementKind;
    targetId: string;
    name: string;
    categoryName: string;
    count: number;
}

export interface ExpandedRequirement {
    missionId: string;
    missionName: string;
    kind: RequirementKind;
    targetId: string;
    count: number;
}

export class WarningCollector {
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

/**
 * `missionId`（未指定は空文字扱い）と `message` の組をキーに警告を重複排除し、先に出現した要素を残す。
 * `type` は判定キーに含めない。
 */
export function deduplicateWarnings(warnings: CalcWarning[]): CalcWarning[] {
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

/**
 * 選択任務の要求一覧を展開してフラットな配列にする。
 * `missionMap` に存在しない任務 ID は `collector` に警告を記録してスキップする。`reqs` が空の任務は警告なしでスキップし、選択任務 ID の重複排除は行わない。
 */
export function expandRequirements(
    selectedMissions: SelectedMissionEntry[],
    missionMap: ReadonlyMap<string, Mission>,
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

/**
 * 参照マスタに照らして有効な要求のみを返す。
 * `categoryGroup` は一部の `categoryIds` が無効でも有効な ID が 1 件以上あれば要求自体を残し、無効 ID について警告を記録する。有効な ID が 0 件の場合は要求を除外する。
 */
export function validateRequirements(
    reqs: ExpandedRequirement[],
    lookup: RequirementLookup,
    collector: WarningCollector,
): ExpandedRequirement[] {
    return reqs.filter((req) => {
        if (req.kind === REQUIREMENT_KIND.CATEGORY) {
            if (!lookup.categories.has(req.targetId)) {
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
            if (!lookup.equipments.has(req.targetId)) {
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
            const requirementCategoryGroup =
                lookup.requirementCategoryGroups.get(req.targetId);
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
                    (categoryId) => !lookup.categories.has(categoryId),
                );
            const hasValidCategoryId =
                requirementCategoryGroup.categoryIds.some((categoryId) =>
                    lookup.categories.has(categoryId),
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

function aggregateByMax(reqs: ExpandedRequirement[]): Map<string, number> {
    const countMap = new Map<string, number>();

    for (const req of reqs) {
        const current = countMap.get(req.targetId) ?? 0;
        countMap.set(req.targetId, Math.max(current, req.count));
    }

    return countMap;
}

// 引数の `categoryCountMap` と `categoryGroupCountMap` を直接更新する。
// 先にカテゴリ残数を個別装備分で減算し、その残数と個別装備分をグループ要求から差し引く順序を守らないと、個別装備分が二重差し引きされる。
function resolveInclusion(
    equipmentCountMap: Map<string, number>,
    categoryCountMap: Map<string, number>,
    categoryGroupCountMap: Map<string, number>,
    lookup: RequirementLookup,
): void {
    for (const [categoryId, categoryCount] of categoryCountMap) {
        let itemTotalInCategory = 0;
        for (const [eqId, eqCount] of equipmentCountMap) {
            const equipment = lookup.equipments.get(eqId);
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
            lookup.requirementCategoryGroups.get(categoryGroupId);
        if (!requirementCategoryGroup) {
            continue;
        }

        const categoryIds = new Set(
            requirementCategoryGroup.categoryIds.filter((categoryId) =>
                lookup.categories.has(categoryId),
            ),
        );
        if (categoryIds.size === 0) {
            categoryGroupCountMap.delete(categoryGroupId);
            continue;
        }
        let coveredCount = 0;

        for (const [eqId, eqCount] of equipmentCountMap) {
            const equipment = lookup.equipments.get(eqId);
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

function generateScrapList(
    equipmentCountMap: Map<string, number>,
    categoryCountMap: Map<string, number>,
    categoryGroupCountMap: Map<string, number>,
    lookup: RequirementLookup,
): ScrapListItem[] {
    const scrapList: ScrapListItem[] = [];

    for (const [eqId, count] of equipmentCountMap) {
        const equipment = lookup.equipments.get(eqId);
        if (equipment) {
            const category = lookup.categories.get(equipment.categoryId);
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
        const category = lookup.categories.get(categoryId);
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
            lookup.requirementCategoryGroups.get(categoryGroupId);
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

/**
 * 検証済みの要求一覧から、MAX 集計・一方向包含解決（`equipment` → `category` → `categoryGroup`）を経て廃棄リストを生成する。
 * `validRequirements` は `validateRequirements` 通過済みを前提とする。残余が 0 以下の要求は除外し、結果は `categoryName` の日本語ロケール昇順で返す。
 */
export function buildScrapListFromRequirements(
    validRequirements: ExpandedRequirement[],
    lookup: RequirementLookup,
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
        lookup,
    );
    return generateScrapList(
        equipmentCountMap,
        categoryCountMap,
        categoryGroupCountMap,
        lookup,
    );
}

/**
 * 選択任務から最小廃棄リストと警告一覧を算出する。
 * 0 件時は空の結果を返し、`LIMITS.SELECTED_MISSIONS_MAX` 件を超過した場合は空の `scrapList` と `type: 'error'` の警告 1 件を返す。警告の重複排除は行わない。
 */
export function calculateScrapList(
    selectedMissions: SelectedMissionEntry[],
    allMissions: Mission[],
    lookup: RequirementLookup,
): { scrapList: ScrapListItem[]; warnings: CalcWarning[] } {
    const collector = new WarningCollector();

    if (!selectedMissions || selectedMissions.length === 0) {
        return { scrapList: [], warnings: [] };
    }

    if (selectedMissions.length > LIMITS.SELECTED_MISSIONS_MAX) {
        collector.addError(
            `選択可能な任務数は最大${LIMITS.SELECTED_MISSIONS_MAX}件です`,
        );
        return { scrapList: [], warnings: collector.getAll() };
    }

    const missionMap = new Map(allMissions.map((m) => [m.id, m]));
    const allRequirements = expandRequirements(
        selectedMissions,
        missionMap,
        collector,
    );
    const validRequirements = validateRequirements(
        allRequirements,
        lookup,
        collector,
    );
    const scrapList = buildScrapListFromRequirements(validRequirements, lookup);

    return { scrapList, warnings: collector.getAll() };
}
