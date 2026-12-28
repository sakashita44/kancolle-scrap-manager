import { useMemo } from 'react';
import MissionCard from './MissionCard';
import { LIMITS, type Mission } from '../schema';
import type { MissionCompatibility } from '../domain';
import {
    useStore,
    selectAllSelectedIds,
    selectClearedMissionIdSet,
    selectSelectedCount,
} from '../store';

interface MissionListProps {
    missions: Mission[];
    compatibilityMap: ReadonlyMap<string, MissionCompatibility>;
    onToggleCleared: (missionId: string) => void;
    onDelete: (missionId: string) => void;
    onEdit: (mission: Mission) => void;
}

export default function MissionList({
    missions,
    compatibilityMap,
    onToggleCleared,
    onDelete,
    onEdit,
}: MissionListProps) {
    const selectedIds = useStore(selectAllSelectedIds);
    const selectedCount = useStore(selectSelectedCount);
    const clearedMissionIdSet = useStore(selectClearedMissionIdSet);
    const baseMissionId = useStore((s) => s.baseMission?.missionId ?? null);
    const toggleMission = useStore((s) => s.toggleMission);

    const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
    const isMaxSelected = selectedCount >= LIMITS.SELECTED_MISSIONS_MAX;

    if (missions.length === 0) {
        return (
            <div className="text-center py-10 text-slate-400">
                条件に一致する任務がありません
            </div>
        );
    }

    return (
        <div className="space-y-2">
            {missions.map((mission) => {
                const isSelected = selectedIdSet.has(mission.id);
                const isDisabled = isMaxSelected && !isSelected;
                return (
                    <MissionCard
                        key={mission.id}
                        mission={mission}
                        isSelected={isSelected}
                        isBaseMission={mission.id === baseMissionId}
                        isCleared={clearedMissionIdSet.has(mission.id)}
                        isDisabled={isDisabled}
                        compatibility={compatibilityMap.get(mission.id)}
                        onToggle={toggleMission}
                        onToggleCleared={onToggleCleared}
                        onDelete={onDelete}
                        onEdit={onEdit}
                    />
                );
            })}
        </div>
    );
}
