import type { Mission, Period, SelectedMissionEntry } from '../schema';
import {
    classifyComparisonStatus,
    type CalcWarning,
    type ComparisonDisplayStatus,
    type ComparisonItem,
    type ScrapListItem,
} from '../domain';
import { formatRequirementLabel } from './displayUtils';

export interface ExportedMission {
    id: string;
    name: string;
    period: Period;
}

export interface ExportedScrapItem {
    name: string;
    category: string;
    count: number;
}

export interface ExportedComparisonItem {
    name: string;
    baseCount: number;
    auxiliaryCount: number;
    difference: number;
    status: ComparisonDisplayStatus;
}

/** 廃棄計算結果のエクスポート形式。`baseComparison` は入力に `baseMission` が指定された場合のみ付与される。 */
export interface ScrapResultExport {
    selectionUrl: string;
    selectedMissions: {
        base: ExportedMission | null;
        auxiliary: ExportedMission[];
    };
    scrapList: ExportedScrapItem[];
    baseComparison?: ExportedComparisonItem[];
    warnings: string[];
}

export interface BuildScrapResultInput {
    selectionUrl: string;
    baseMission: SelectedMissionEntry | null;
    auxiliaryMissions: SelectedMissionEntry[];
    missionMap: ReadonlyMap<string, Mission>;
    scrapList: ScrapListItem[];
    comparison: ComparisonItem[];
    warnings: CalcWarning[];
}

function toExportedMission(
    entry: SelectedMissionEntry,
    missionMap: ReadonlyMap<string, Mission>,
): ExportedMission | null {
    const mission = missionMap.get(entry.missionId);
    if (!mission) return null;

    return {
        id: mission.id,
        name: mission.name,
        period: mission.period,
    };
}

/**
 * 計算結果からエクスポート用オブジェクトを構築する。
 * `missionMap` に存在しない任務 ID は `selectedMissions` から除外する。`scrapList` / `baseComparison` の `name` には `formatRequirementLabel` により `（種別不問）` を付与し、`warnings` は `message` のみを出現順で重複排除する。
 */
export function buildScrapResultExport(
    input: BuildScrapResultInput,
): ScrapResultExport {
    const base = input.baseMission
        ? toExportedMission(input.baseMission, input.missionMap)
        : null;

    const auxiliary = input.auxiliaryMissions
        .map((entry) => toExportedMission(entry, input.missionMap))
        .filter((item): item is ExportedMission => item !== null);

    const scrapList: ExportedScrapItem[] = input.scrapList.map((item) => ({
        name: formatRequirementLabel(item.name, item.targetKind),
        category: item.categoryName,
        count: item.count,
    }));

    const uniqueWarnings = Array.from(
        new Set(input.warnings.map((w) => w.message)),
    );

    const result: ScrapResultExport = {
        selectionUrl: input.selectionUrl,
        selectedMissions: {
            base,
            auxiliary,
        },
        scrapList,
        warnings: uniqueWarnings,
    };

    if (input.baseMission) {
        result.baseComparison = input.comparison.map((item) => ({
            name: formatRequirementLabel(item.name, item.targetKind),
            baseCount: item.baseCount,
            auxiliaryCount: item.auxiliaryCount,
            difference: item.difference,
            status: classifyComparisonStatus(item),
        }));
    }

    return result;
}

export function buildScrapResultJson(input: BuildScrapResultInput): string {
    return JSON.stringify(buildScrapResultExport(input), null, 2);
}
