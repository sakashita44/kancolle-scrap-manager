import {
    REQUIREMENT_KIND,
    type Category,
    type Equipment,
    type Requirement,
    type RequirementCategoryGroup,
    type RequirementKind,
} from '../schema';
import type { CategoryDeletionImpact } from '../domain';

const DELETED_LABELS = {
    EQUIPMENT: '削除済み装備',
    CATEGORY: '削除済みカテゴリ',
    CATEGORY_GROUP: '削除済みカテゴリグループ',
} as const;

const REQUIREMENT_KEY_SEPARATOR = ':';

/**
 * 要求種別と ID を単一文字列キー（`<kind>:<id>`）へ連結する。
 * `kind` が `:` を含まない限り、`id` に `:` が含まれていても `decodeRequirementKey` で復元できる。
 */
export function encodeRequirementKey(
    kind: RequirementKind,
    id: string,
): string {
    return `${kind}${REQUIREMENT_KEY_SEPARATOR}${id}`;
}

/**
 * `encodeRequirementKey` が生成した文字列を先頭の `:` で `kind` と `id` に分割する。
 * `:` を含まない場合、または `kind` が `REQUIREMENT_KIND` のいずれでもない場合は `null` を返す。
 * `id` の空文字チェックやマスタ存在確認は行わない。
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

/**
 * 要求対象の表示名を対応するマスタ Map から取得する。
 * 対象 ID が存在しない場合は、`kind` に応じたフォールバック文字列（`削除済み装備` / `削除済みカテゴリ` / `削除済みカテゴリグループ`）を返す。
 */
export function getRequirementDisplayName(
    req: Pick<Requirement, 'kind' | 'id'>,
    categoryMap: Map<string, Category>,
    equipmentMap: Map<string, Equipment>,
    requirementCategoryGroupMap: Map<string, RequirementCategoryGroup>,
): string {
    if (req.kind === REQUIREMENT_KIND.CATEGORY) {
        const category = categoryMap.get(req.id);
        return category ? category.name : DELETED_LABELS.CATEGORY;
    }

    if (req.kind === REQUIREMENT_KIND.CATEGORY_GROUP) {
        const requirementCategoryGroup = requirementCategoryGroupMap.get(
            req.id,
        );
        return requirementCategoryGroup
            ? requirementCategoryGroup.name
            : DELETED_LABELS.CATEGORY_GROUP;
    }

    if (req.kind === REQUIREMENT_KIND.EQUIPMENT) {
        const equipment = equipmentMap.get(req.id);
        return equipment ? equipment.name : DELETED_LABELS.EQUIPMENT;
    }

    return DELETED_LABELS.EQUIPMENT;
}

/**
 * 要求対象の表示ラベルを整形する。
 * `kind` が `'category'` または `'categoryGroup'` の場合は末尾に `（種別不問）` を付与し、`'equipment'` の場合は `name` をそのまま返す。
 */
export function formatRequirementLabel(
    name: string,
    kind: RequirementKind,
): string {
    return kind === REQUIREMENT_KIND.CATEGORY ||
        kind === REQUIREMENT_KIND.CATEGORY_GROUP
        ? `${name}（種別不問）`
        : name;
}

/**
 * 要求対象を `<表示名>[（種別不問）]×<個数>` 形式で整形する。
 * 対象 ID がマスタに存在しない場合は `getRequirementDisplayName` のフォールバック文字列を用いる。
 */
export function formatRequirementWithCount(
    req: Requirement,
    categoryMap: Map<string, Category>,
    equipmentMap: Map<string, Equipment>,
    requirementCategoryGroupMap: Map<string, RequirementCategoryGroup>,
): string {
    const name = getRequirementDisplayName(
        req,
        categoryMap,
        equipmentMap,
        requirementCategoryGroupMap,
    );
    return `${formatRequirementLabel(name, req.kind)}×${req.count}`;
}

/**
 * カテゴリ削除の確認ダイアログに表示する改行区切りのメッセージ文字列を生成する。
 * 該当カテゴリに属する装備は削除対象、参照する任務は削除されず影響を受ける対象として列挙する。
 */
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
        lines.push(`計${impact.affectedEquipments.length}件が削除されます`);
    }

    if (impact.affectedMissions.length > 0) {
        lines.push('');
        lines.push('このカテゴリを参照する任務:');
        for (const ms of impact.affectedMissions) {
            lines.push(`  - ${ms.name}`);
        }
        lines.push(
            `計${impact.affectedMissions.length}件の任務に影響があります（任務は削除されません）`,
        );
    }

    return lines.join('\n');
}

/**
 * `window.location.origin` と Vite の `import.meta.env.BASE_URL` からアプリの絶対ベース URL を返す。
 * ブラウザ環境（`window.location.origin` が参照可能）を前提とし、末尾スラッシュの有無は `BASE_URL` の設定に従う。
 */
export function getAppBaseUrl(): string {
    return new URL(import.meta.env.BASE_URL, window.location.origin).toString();
}
