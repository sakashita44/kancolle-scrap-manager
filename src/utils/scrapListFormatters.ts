/**
 * 廃棄リストの変換ユーティリティ
 */

import { REQUIREMENT_KIND, type RequirementKind } from '../schema';
import type { ScrapListItem } from '../domain';
import { encodeRequirementKey } from './displayUtils';

export interface ScrapCategorySection {
    categoryName: string;
    totalCount: number;
    items: { id: string; name: string; count: number }[];
    remainder: number;
    remainderTarget?: { kind: RequirementKind; id: string; name: string };
}

/**
 * 廃棄リストをカテゴリごとにグループ化する。
 * 複合カテゴリ（`categoryGroup`）は同名の通常カテゴリと衝突させないため `encodeRequirementKey` をキーに別セクションへ分離する。
 * 同一セクション内に個別装備以外の要求が複数含まれた場合、`remainderTarget` は後勝ちで上書きされる（`calculateScrapList` の出力では通常カテゴリ当たり残余 1 件、複合カテゴリは ID 分離のため衝突しない）。
 */
export function groupScrapListByCategory(
    scrapList: ScrapListItem[],
): ScrapCategorySection[] {
    const map = new Map<string, ScrapCategorySection>();

    for (const item of scrapList) {
        const groupKey =
            item.targetKind === REQUIREMENT_KIND.CATEGORY_GROUP
                ? encodeRequirementKey(item.targetKind, item.targetId)
                : item.categoryName;

        if (!map.has(groupKey)) {
            map.set(groupKey, {
                categoryName: item.categoryName,
                totalCount: 0,
                items: [],
                remainder: 0,
            });
        }

        const group = map.get(groupKey)!;
        if (item.targetKind === REQUIREMENT_KIND.EQUIPMENT) {
            group.items.push({
                id: item.targetId,
                name: item.name,
                count: item.count,
            });
        } else {
            group.remainder += item.count;
            group.remainderTarget = {
                kind: item.targetKind,
                id: item.targetId,
                name: item.name,
            };
        }
        group.totalCount += item.count;
    }

    return Array.from(map.values());
}
