import type { Mission, SelectedMissionEntry } from '../schema';
import {
    WarningCollector,
    buildScrapListFromRequirements,
    expandRequirements,
    validateRequirements,
    type RequirementLookup,
    type ScrapListItem,
} from './scrapCalculation';

export interface MissionCompatibility {
    missionId: string;
    additionalScrapCount: number;
    savedScrapCount: number;
    standaloneScrapCount: number;
}

export interface CompatibleMissionEntry {
    mission: Mission;
    compatibility: MissionCompatibility;
}

function sumScrapCount(items: ScrapListItem[]): number {
    let total = 0;
    for (const item of items) {
        total += item.count;
    }
    return total;
}

/**
 * 各候補任務を現在の選択任務へ追加したときの相性指標を `missionId` をキーとする `Map` で返す。
 * 選択任務が 0 件の場合は空の `Map` を返す。すでに選択中の任務、`excludedMissionIds` に含まれる任務、および `allMissions` から要求を展開・検証した際に警告（`CalcWarning`）が 1 件以上発生した候補任務は評価対象から除外する。
 * 選択任務側で発生した警告は無視し、有効な要求のみを合算して比較する。
 */
export function evaluateMissionCompatibility(
    selectedMissions: {
        baseMission: SelectedMissionEntry | null;
        auxiliaryMissions: SelectedMissionEntry[];
    },
    candidateMissions: readonly Mission[],
    allMissions: readonly Mission[],
    lookup: RequirementLookup,
    excludedMissionIds?: ReadonlySet<string>,
): Map<string, MissionCompatibility> {
    const result = new Map<string, MissionCompatibility>();
    const selectedEntries: SelectedMissionEntry[] = [];
    if (selectedMissions.baseMission) {
        selectedEntries.push(selectedMissions.baseMission);
    }
    selectedEntries.push(...selectedMissions.auxiliaryMissions);

    if (selectedEntries.length === 0) return result;

    const selectedIdSet = new Set(selectedEntries.map((e) => e.missionId));
    const missionMap = new Map(allMissions.map((m) => [m.id, m]));

    const selectedCollector = new WarningCollector();
    const validSelectedReqs = validateRequirements(
        expandRequirements(selectedEntries, missionMap, selectedCollector),
        lookup,
        selectedCollector,
    );
    const currentTotal = sumScrapCount(
        buildScrapListFromRequirements(validSelectedReqs, lookup),
    );

    for (const candidate of candidateMissions) {
        if (selectedIdSet.has(candidate.id)) continue;
        if (excludedMissionIds?.has(candidate.id)) continue;

        const candidateCollector = new WarningCollector();
        const validCandidateReqs = validateRequirements(
            expandRequirements(
                [{ missionId: candidate.id }],
                missionMap,
                candidateCollector,
            ),
            lookup,
            candidateCollector,
        );

        if (candidateCollector.getAll().length > 0) continue;

        const standaloneScrapCount = sumScrapCount(
            buildScrapListFromRequirements(validCandidateReqs, lookup),
        );
        const combinedTotal = sumScrapCount(
            buildScrapListFromRequirements(
                [...validSelectedReqs, ...validCandidateReqs],
                lookup,
            ),
        );
        const additionalScrapCount = combinedTotal - currentTotal;
        const savedScrapCount = standaloneScrapCount - additionalScrapCount;

        result.set(candidate.id, {
            missionId: candidate.id,
            additionalScrapCount,
            savedScrapCount,
            standaloneScrapCount,
        });
    }

    return result;
}

/**
 * `compatibilityMap` に含まれ、`savedScrapCount > 0` の任務を抽出して新しい配列で返す。
 * `additionalScrapCount` の昇順、`savedScrapCount` の降順、`missions` での出現順で並べ替える。
 * `compatibilityMap` が空の場合は空配列を返す。
 */
export function getCompatibleMissions(
    missions: readonly Mission[],
    compatibilityMap: ReadonlyMap<string, MissionCompatibility>,
): CompatibleMissionEntry[] {
    if (compatibilityMap.size === 0) return [];

    const entries: { entry: CompatibleMissionEntry; index: number }[] = [];
    for (let index = 0; index < missions.length; index += 1) {
        const mission = missions[index];
        const compatibility = compatibilityMap.get(mission.id);
        if (!compatibility || compatibility.savedScrapCount <= 0) continue;
        entries.push({ entry: { mission, compatibility }, index });
    }

    entries.sort((a, b) => {
        if (
            a.entry.compatibility.additionalScrapCount !==
            b.entry.compatibility.additionalScrapCount
        ) {
            return (
                a.entry.compatibility.additionalScrapCount -
                b.entry.compatibility.additionalScrapCount
            );
        }
        if (
            a.entry.compatibility.savedScrapCount !==
            b.entry.compatibility.savedScrapCount
        ) {
            return (
                b.entry.compatibility.savedScrapCount -
                a.entry.compatibility.savedScrapCount
            );
        }
        return a.index - b.index;
    });

    return entries.map((item) => item.entry);
}
