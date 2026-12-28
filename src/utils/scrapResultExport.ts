import {
    REQUIREMENT_KIND,
    SOURCE,
    type Category,
    type Equipment,
    type Mission,
    type Period,
    type RequirementCategoryGroup,
    type RequirementKind,
    type SelectedMissionEntry,
    type Source,
} from '../schema';
import type { CalcWarning, ComparisonItem, ScrapListItem } from '../domain';
import { getRequirementDisplayName } from './displayUtils';

export interface ExportedMissionRequirement {
    kind: RequirementKind;
    id: string;
    name: string;
    count: number;
}

export interface ExportedMission {
    id: string;
    name: string;
    period: Period;
    source: Source;
    reqs?: ExportedMissionRequirement[];
}

export interface ExportedScrapItem {
    kind: RequirementKind;
    id: string;
    name: string;
    category: string;
    count: number;
}

export type ExportedComparisonStatus =
    | 'insufficient'
    | 'exact'
    | 'surplus'
    | 'excess';

export interface ExportedComparisonItem {
    kind: RequirementKind;
    id: string;
    name: string;
    baseCount: number;
    auxiliaryCount: number;
    difference: number;
    status: ExportedComparisonStatus;
}

export interface ScrapResultExport {
    appVersion: string;
    masterDataUpdatedAt: string;
    selectionUrl: string;
    selectedMissions: {
        base: ExportedMission | null;
        auxiliary: ExportedMission[];
    };
    scrapList: ExportedScrapItem[];
    totalScrapCount: number;
    baseComparison?: ExportedComparisonItem[];
    warnings: string[];
}

export interface BuildScrapResultInput {
    appVersion: string;
    masterDataUpdatedAt: string;
    selectionUrl: string;
    baseMission: SelectedMissionEntry | null;
    auxiliaryMissions: SelectedMissionEntry[];
    missionMap: Map<string, Mission>;
    equipmentMap: Map<string, Equipment>;
    categoryMap: Map<string, Category>;
    requirementCategoryGroupMap: Map<string, RequirementCategoryGroup>;
    scrapList: ScrapListItem[];
    comparison: ComparisonItem[];
    warnings: CalcWarning[];
}

function toExportedMission(
    entry: SelectedMissionEntry,
    missionMap: Map<string, Mission>,
    categoryMap: Map<string, Category>,
    equipmentMap: Map<string, Equipment>,
    requirementCategoryGroupMap: Map<string, RequirementCategoryGroup>,
): ExportedMission | null {
    const mission = missionMap.get(entry.missionId);
    if (!mission) return null;

    const base: ExportedMission = {
        id: mission.id,
        name: mission.name,
        period: mission.period,
        source: mission.source,
    };

    if (mission.source === SOURCE.USER) {
        base.reqs = mission.reqs.map((req) => ({
            kind: req.kind,
            id: req.id,
            name: getRequirementDisplayName(
                req,
                categoryMap,
                equipmentMap,
                requirementCategoryGroupMap,
            ),
            count: req.count,
        }));
    }

    return base;
}

function toComparisonStatus(item: ComparisonItem): ExportedComparisonStatus {
    if (item.status === 'insufficient') return 'insufficient';
    if (item.status === 'excess') return 'excess';
    return item.difference === 0 ? 'exact' : 'surplus';
}

/**
 * 計算結果の共有・参照用オブジェクトを生成する（永続化データではなくスナップショット出力）。
 *
 * - ユーザー定義任務（`source === 'user'`）のみ `reqs` を含め、公式マスタ任務では省略する
 * - `baseMission` が `null` の場合は `baseComparison` を省略する
 * - `baseComparison` の `status` は `ComparisonItem` の `sufficient` を `difference === 0` かどうかで `exact` / `surplus` へ分けた4値で出力する
 * - `warnings` はメッセージ文字列のみを抽出し重複を除去する
 */
export function buildScrapResultExport(
    input: BuildScrapResultInput,
): ScrapResultExport {
    const base = input.baseMission
        ? toExportedMission(
              input.baseMission,
              input.missionMap,
              input.categoryMap,
              input.equipmentMap,
              input.requirementCategoryGroupMap,
          )
        : null;

    const auxiliary = input.auxiliaryMissions
        .map((entry) =>
            toExportedMission(
                entry,
                input.missionMap,
                input.categoryMap,
                input.equipmentMap,
                input.requirementCategoryGroupMap,
            ),
        )
        .filter((item): item is ExportedMission => item !== null);

    const scrapList: ExportedScrapItem[] = input.scrapList.map((item) => ({
        kind: item.targetKind,
        id: item.targetId,
        name:
            item.targetKind === REQUIREMENT_KIND.EQUIPMENT
                ? item.name
                : item.categoryName,
        category: item.categoryName,
        count: item.count,
    }));

    const totalScrapCount = scrapList.reduce(
        (sum, item) => sum + item.count,
        0,
    );

    const uniqueWarnings = Array.from(
        new Set(input.warnings.map((w) => w.message)),
    );

    const result: ScrapResultExport = {
        appVersion: input.appVersion,
        masterDataUpdatedAt: input.masterDataUpdatedAt,
        selectionUrl: input.selectionUrl,
        selectedMissions: {
            base,
            auxiliary,
        },
        scrapList,
        totalScrapCount,
        warnings: uniqueWarnings,
    };

    if (input.baseMission) {
        result.baseComparison = input.comparison.map((item) => ({
            kind: item.targetKind,
            id: item.targetId,
            name:
                item.targetKind === REQUIREMENT_KIND.EQUIPMENT
                    ? item.name
                    : item.categoryName,
            baseCount: item.baseCount,
            auxiliaryCount: item.auxiliaryCount,
            difference: item.difference,
            status: toComparisonStatus(item),
        }));
    }

    return result;
}

export function buildScrapResultJson(input: BuildScrapResultInput): string {
    return JSON.stringify(buildScrapResultExport(input), null, 2);
}
