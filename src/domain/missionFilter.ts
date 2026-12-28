import {
    REQUIREMENT_KIND,
    type Mission,
    type Period,
    type Requirement,
} from '../schema';
import type { RequirementLookup } from './scrapCalculation';

/**
 * 任務の要求一覧のいずれかが `filterCategories` に該当するかを判定する（OR 条件）。
 * `filterCategories` が空の場合は常に `false` を返す（全件表示の判定は呼び出し側で行う）。`lookup` に存在しない装備・グループ要求は非該当として扱う。
 */
export function matchesCategoryFilter(
    reqs: Requirement[],
    filterCategories: Set<string>,
    lookup: Pick<RequirementLookup, 'equipments' | 'requirementCategoryGroups'>,
): boolean {
    return reqs.some((req) => {
        if (req.kind === REQUIREMENT_KIND.CATEGORY) {
            return filterCategories.has(req.id);
        }
        if (req.kind === REQUIREMENT_KIND.EQUIPMENT) {
            const equipment = lookup.equipments.get(req.id);
            return equipment
                ? filterCategories.has(equipment.categoryId)
                : false;
        }
        if (req.kind === REQUIREMENT_KIND.CATEGORY_GROUP) {
            const requirementCategoryGroup =
                lookup.requirementCategoryGroups.get(req.id);
            return requirementCategoryGroup
                ? requirementCategoryGroup.categoryIds.some((categoryId) =>
                      filterCategories.has(categoryId),
                  )
                : false;
        }
        return false;
    });
}

export function toggleClearedMissionId(
    clearedIds: readonly string[],
    missionId: string,
): string[] {
    if (clearedIds.includes(missionId)) {
        return clearedIds.filter((id) => id !== missionId);
    }
    return [...clearedIds, missionId];
}

/**
 * `allMissions` に存在し、かつ `period` が一致する任務 ID のみを `clearedIds` から除去した新しい配列を返す。
 * `allMissions` に存在しない ID はそのまま保持する。
 */
export function resetClearedMissionIdsByPeriod(
    clearedIds: readonly string[],
    allMissions: readonly Pick<Mission, 'id' | 'period'>[],
    period: Period,
): string[] {
    const periodMissionIds = new Set<string>();
    for (const mission of allMissions) {
        if (mission.period === period) {
            periodMissionIds.add(mission.id);
        }
    }
    return clearedIds.filter((id) => !periodMissionIds.has(id));
}
