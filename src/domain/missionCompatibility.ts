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

function sumScrapCount(items: ScrapListItem[]): number {
    let total = 0;
    for (const item of items) {
        total += item.count;
    }
    return total;
}

/**
 * 各候補任務を現在の選択任務へ追加したときの相性指標を `missionId` をキーとする `Map` で返す。
 * 選択任務が 0 件の場合は空の `Map` を返す。すでに選択中の任務と `excludedMissionIds` に含まれる任務は評価対象から除外する。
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
 * 相性評価結果に基づいて任務を並び替えた新しい配列を返す。`compatibilityMap` が空の場合は入力順のまま返す。
 * 並び順は (1) 節約あり（`savedScrapCount > 0`）→ (2) 評価済みで節約なし → (3) 選択中 → (4) その他 の順。
 * (1)(2) 内は `additionalScrapCount` 昇順、(1) の同値時は `savedScrapCount` 降順とし、残りの同値および (3)(4) は元の配列順を維持する。
 */
export function sortMissionsByCompatibility(
    missions: readonly Mission[],
    compatibilityMap: ReadonlyMap<string, MissionCompatibility>,
    selectedIds: ReadonlySet<string>,
): Mission[] {
    if (compatibilityMap.size === 0) return [...missions];

    const getBucket = (missionId: string): number => {
        const comp = compatibilityMap.get(missionId);
        if (comp) {
            return comp.savedScrapCount > 0 ? 0 : 1;
        }
        return selectedIds.has(missionId) ? 2 : 3;
    };

    return missions
        .map((mission, index) => ({ mission, index }))
        .sort((a, b) => {
            const bucketA = getBucket(a.mission.id);
            const bucketB = getBucket(b.mission.id);
            if (bucketA !== bucketB) return bucketA - bucketB;

            if (bucketA === 0 || bucketA === 1) {
                const compA = compatibilityMap.get(a.mission.id)!;
                const compB = compatibilityMap.get(b.mission.id)!;
                if (compA.additionalScrapCount !== compB.additionalScrapCount) {
                    return (
                        compA.additionalScrapCount - compB.additionalScrapCount
                    );
                }
                if (
                    bucketA === 0 &&
                    compA.savedScrapCount !== compB.savedScrapCount
                ) {
                    return compB.savedScrapCount - compA.savedScrapCount;
                }
            }

            return a.index - b.index;
        })
        .map((entry) => entry.mission);
}
