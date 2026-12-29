import {
    REQUIREMENT_KIND,
    type Period,
    type Requirement,
    type RequirementKind,
} from '../schema';
import type { CategoryDeletionImpact, RequirementLookup } from '../domain';
import type { MemoEntry } from '../schema';

export const PERIOD_LABELS: Record<Period, string> = {
    Daily: 'デイリー',
    Weekly: 'ウィークリー',
    Monthly: 'マンスリー',
    Quarterly: 'クォータリー',
    Yearly: 'イヤーリー',
    OneTime: '単発',
};

export function getPeriodLabel(period: Period): string {
    return PERIOD_LABELS[period];
}

const DELETED_LABELS = {
    EQUIPMENT: '削除済み装備',
    CATEGORY: '削除済みカテゴリ',
    CATEGORY_GROUP: '削除済み複合カテゴリ',
} as const;

const REQUIREMENT_KEY_SEPARATOR = ':';

export function encodeRequirementKey(
    kind: RequirementKind,
    id: string,
): string {
    return `${kind}${REQUIREMENT_KEY_SEPARATOR}${id}`;
}

/**
 * `<kind>:<id>` 形式の文字列を分解して返す。
 * 最初の `:` で分割するため `id` 内に `:` を含められる。区切りがない場合や `kind` が未定義の値の場合は `null` を返す（`id` が空文字列かは検証しない）。
 */
export function decodeRequirementKey(
    compositeValue: string,
): { kind: RequirementKind; id: string } | null {
    const separatorIndex = compositeValue.indexOf(REQUIREMENT_KEY_SEPARATOR);
    if (separatorIndex === -1) return null;
    const kind = compositeValue.slice(0, separatorIndex);
    const id = compositeValue.slice(separatorIndex + 1);
    if (
        kind !== REQUIREMENT_KIND.EQUIPMENT &&
        kind !== REQUIREMENT_KIND.CATEGORY &&
        kind !== REQUIREMENT_KIND.CATEGORY_GROUP
    ) {
        return null;
    }
    return { kind, id };
}

/** `lookup` から要求対象の表示名を解決する。存在しない場合は種別ごとの削除済みラベルを返し、未知の `kind` では `'削除済み装備'` を返す。 */
export function getRequirementDisplayName(
    req: Pick<Requirement, 'kind' | 'id'>,
    lookup: RequirementLookup,
): string {
    if (req.kind === REQUIREMENT_KIND.CATEGORY) {
        const category = lookup.categories.get(req.id);
        return category ? category.name : DELETED_LABELS.CATEGORY;
    }

    if (req.kind === REQUIREMENT_KIND.CATEGORY_GROUP) {
        const requirementCategoryGroup = lookup.requirementCategoryGroups.get(
            req.id,
        );
        return requirementCategoryGroup
            ? requirementCategoryGroup.name
            : DELETED_LABELS.CATEGORY_GROUP;
    }

    if (req.kind === REQUIREMENT_KIND.EQUIPMENT) {
        const equipment = lookup.equipments.get(req.id);
        return equipment ? equipment.name : DELETED_LABELS.EQUIPMENT;
    }

    return DELETED_LABELS.EQUIPMENT;
}

/** `category` および `categoryGroup` 要求の名称にのみ `（種別不問）` を付与する。 */
export function formatRequirementLabel(
    name: string,
    kind: RequirementKind,
): string {
    return kind === REQUIREMENT_KIND.CATEGORY ||
        kind === REQUIREMENT_KIND.CATEGORY_GROUP
        ? `${name}（種別不問）`
        : name;
}

export function formatRequirementWithCount(
    req: Requirement,
    lookup: RequirementLookup,
): string {
    const name = getRequirementDisplayName(req, lookup);
    return `${formatRequirementLabel(name, req.kind)}×${req.count}`;
}

/** `category` および `categoryGroup` の名称に `系装備` を付与する（既に `系装備` で終わる場合は重複付与しない）。`equipment` はそのまま返す。 */
export function formatMemoEntryLabel(
    name: string,
    kind: RequirementKind,
): string {
    if (kind === REQUIREMENT_KIND.EQUIPMENT) return name;
    return name.endsWith('系装備') ? name : `${name}系装備`;
}

/**
 * `lookup` からメモ項目の表示ラベル・欠損状態・アイコン用 `categoryId` を解決する。
 * 欠損時は `isMissing: true`・`categoryId: ''`・種別ごとの削除済みラベルを返す。
 */
export function getMemoEntryDisplayLabel(
    entry: Pick<MemoEntry, 'kind' | 'id'>,
    lookup: RequirementLookup,
): { label: string; isMissing: boolean; categoryId: string } {
    if (entry.kind === REQUIREMENT_KIND.EQUIPMENT) {
        const equipment = lookup.equipments.get(entry.id);
        if (!equipment) {
            return {
                label: DELETED_LABELS.EQUIPMENT,
                isMissing: true,
                categoryId: '',
            };
        }
        return {
            label: equipment.name,
            isMissing: false,
            categoryId: equipment.categoryId,
        };
    }

    if (entry.kind === REQUIREMENT_KIND.CATEGORY) {
        const category = lookup.categories.get(entry.id);
        if (!category) {
            return {
                label: DELETED_LABELS.CATEGORY,
                isMissing: true,
                categoryId: '',
            };
        }
        return {
            label: formatMemoEntryLabel(category.name, entry.kind),
            isMissing: false,
            categoryId: category.id,
        };
    }

    const group = lookup.requirementCategoryGroups.get(entry.id);
    if (!group) {
        return {
            label: DELETED_LABELS.CATEGORY_GROUP,
            isMissing: true,
            categoryId: '',
        };
    }
    return {
        label: formatMemoEntryLabel(group.name, entry.kind),
        isMissing: false,
        categoryId: group.id,
    };
}

export function buildCategoryDeletionMessage(
    impact: CategoryDeletionImpact,
): string {
    const lines: string[] = [];

    lines.push(`カテゴリ「${impact.categoryName}」を削除しますか？`);

    if (impact.affectedEquipments.length > 0) {
        lines.push('');
        lines.push('このカテゴリに含まれる装備:');
        for (const eq of impact.affectedEquipments) {
            lines.push(`  - ${eq.name}`);
        }
        lines.push(`計${impact.affectedEquipments.length}件が削除されます。`);
    }

    if (impact.affectedMissions.length > 0) {
        lines.push('');
        lines.push('このカテゴリまたは配下の装備を参照する任務:');
        for (const ms of impact.affectedMissions) {
            lines.push(`  - ${ms.name}`);
        }
        lines.push(
            `計${impact.affectedMissions.length}件の任務で廃棄装備の再設定が必要です（任務は削除されません）。`,
        );
    }

    return lines.join('\n');
}
