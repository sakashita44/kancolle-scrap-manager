/**
 * カテゴリ関連のドメインロジック（純粋関数）
 */

import { REQUIREMENT_KIND } from '../schema';
import type { Equipment, Mission } from '../schema';

export interface CategoryDeletionImpact {
    categoryName: string;
    affectedEquipments: Equipment[];
    affectedMissions: Mission[];
}

/**
 * カテゴリ削除の影響分析
 * 該当カテゴリに属する装備と、参照している任務を返す
 */
export function analyzeCategoryDeletionImpact(
    categoryId: string,
    allEquipments: Equipment[],
    allMissions: Mission[],
    getCategoryName: (id: string) => string,
): CategoryDeletionImpact {
    const affectedEquipments = allEquipments.filter(
        (eq) => eq.categoryId === categoryId,
    );

    const affectedMissions = allMissions.filter((mission) =>
        mission.reqs.some(
            (req) =>
                req.kind === REQUIREMENT_KIND.CATEGORY && req.id === categoryId,
        ),
    );

    return {
        categoryName: getCategoryName(categoryId),
        affectedEquipments,
        affectedMissions,
    };
}
