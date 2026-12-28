import { Trash2, Target, Edit2, Check, RotateCcw } from 'lucide-react';
import { SOURCE, type Mission } from '../schema';
import type { MissionCompatibility } from '../domain';
import { useStore, selectRequirementLookup } from '../store';
import { formatRequirementWithCount, cn } from '../utils';

interface MissionCardProps {
    mission: Mission;
    isSelected: boolean;
    isBaseMission?: boolean;
    isCleared?: boolean;
    isDisabled?: boolean;
    /** `savedScrapCount > 0` のときのみ相性バッジを表示し、`additionalScrapCount <= 0` は「追加廃棄なし」と表示する。 */
    compatibility?: MissionCompatibility;
    onToggle: (missionId: string) => void;
    onToggleCleared: (missionId: string) => void;
    onDelete: (missionId: string) => void;
    onEdit: (mission: Mission) => void;
}

export default function MissionCard({
    mission,
    isSelected,
    isBaseMission = false,
    isCleared = false,
    isDisabled = false,
    compatibility,
    onToggle,
    onToggleCleared,
    onDelete,
    onEdit,
}: MissionCardProps) {
    const requirementLookup = useStore(selectRequirementLookup);
    const isUserDefined = mission.source === SOURCE.USER;
    const checkboxId = `mission-select-${mission.id}`;

    const hasSavings =
        compatibility !== undefined && compatibility.savedScrapCount > 0;
    const isFreeRide = hasSavings && compatibility.additionalScrapCount <= 0;

    return (
        <div
            className={cn(
                'flex flex-col sm:flex-row sm:items-start gap-2 bg-white rounded-lg border shadow-sm transition-colors group relative sm:pr-3',
                isDisabled && 'border-slate-200 bg-slate-50 opacity-60',
                !isDisabled && isBaseMission && 'border-amber-400 bg-amber-50',
                !isDisabled &&
                    !isBaseMission &&
                    isSelected &&
                    'border-blue-400 bg-blue-50',
                !isDisabled &&
                    !isBaseMission &&
                    !isSelected &&
                    isCleared &&
                    'border-slate-200 bg-slate-50 opacity-75',
                !isDisabled &&
                    !isBaseMission &&
                    !isSelected &&
                    !isCleared &&
                    'border-slate-200 hover:border-blue-300',
            )}
        >
            <label
                htmlFor={checkboxId}
                className={cn(
                    'flex-1 min-w-0 p-4 pb-2 sm:pb-4 sm:pr-2 flex items-start gap-3',
                    isDisabled ? 'cursor-not-allowed' : 'cursor-pointer',
                )}
            >
                <div className="flex items-center gap-2">
                    <input
                        id={checkboxId}
                        type="checkbox"
                        className="mt-1 w-5 h-5 text-blue-600 rounded border-gray-300 disabled:opacity-50 disabled:cursor-not-allowed"
                        checked={isSelected}
                        disabled={isDisabled}
                        onChange={() => onToggle(mission.id)}
                    />
                </div>
                <div className="flex-1 min-w-0">
                    <div className="flex justify-between items-start gap-2">
                        <span
                            className={cn(
                                'font-bold',
                                isCleared ? 'text-slate-500' : 'text-slate-700',
                            )}
                        >
                            {isBaseMission && (
                                <span className="inline-flex items-center gap-0.5 align-middle mr-1.5 text-[10px] font-bold text-white bg-amber-500 px-1.5 py-0.5 rounded">
                                    <Target className="w-3 h-3" />
                                    ベース
                                </span>
                            )}
                            {isCleared && (
                                <span className="inline-flex items-center align-middle mr-1.5 text-[10px] font-bold text-slate-600 bg-slate-200 px-1.5 py-0.5 rounded">
                                    クリア済
                                </span>
                            )}
                            {mission.name}
                        </span>
                        <span className="flex-none text-xs bg-slate-100 text-slate-500 px-2 py-1 rounded">
                            {mission.period}
                        </span>
                    </div>
                    <div className="text-sm text-slate-500 mt-1 flex flex-wrap gap-2 items-center">
                        {hasSavings && (
                            <span
                                title={
                                    isFreeRide
                                        ? `現在の選択すべてに追加しても追加廃棄なし（単独より${compatibility.savedScrapCount}個節約）`
                                        : `現在の選択すべてに追加したときの追加廃棄数（単独より${compatibility.savedScrapCount}個節約）`
                                }
                                className={cn(
                                    'px-2 py-0.5 rounded text-xs font-semibold border tabular-nums',
                                    isFreeRide
                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                                        : 'bg-blue-50 text-blue-700 border-blue-200',
                                )}
                            >
                                {isFreeRide
                                    ? `追加廃棄なし（${compatibility.savedScrapCount}個節約）`
                                    : `あと+${compatibility.additionalScrapCount}個（${compatibility.savedScrapCount}個節約）`}
                            </span>
                        )}
                        {mission.reqs.map((req, i) => (
                            <span
                                key={i}
                                className="bg-slate-100 px-2 py-0.5 rounded text-xs border border-slate-200"
                            >
                                {formatRequirementWithCount(
                                    req,
                                    requirementLookup,
                                )}
                            </span>
                        ))}
                    </div>
                </div>
            </label>
            <div className="px-4 pb-3 sm:px-0 sm:pb-0 sm:pt-3.5 flex items-center justify-end gap-1.5 flex-none">
                <button
                    type="button"
                    onClick={() => onToggleCleared(mission.id)}
                    aria-label={
                        isCleared
                            ? `「${mission.name}」のクリア済みを解除`
                            : `「${mission.name}」をクリア済みにする`
                    }
                    className={cn(
                        'inline-flex items-center gap-1 px-2 py-1 rounded border text-xs font-medium transition-colors whitespace-nowrap',
                        isCleared
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            : 'border-slate-200 bg-white text-slate-600 hover:border-emerald-400 hover:text-emerald-700 hover:bg-emerald-50',
                    )}
                >
                    {isCleared ? (
                        <>
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>クリア解除</span>
                        </>
                    ) : (
                        <>
                            <Check className="w-3.5 h-3.5" />
                            <span>クリア済みにする</span>
                        </>
                    )}
                </button>
                {isUserDefined && (
                    <>
                        <button
                            type="button"
                            onClick={() => onEdit(mission)}
                            className="text-slate-300 hover:text-blue-500 p-1"
                            title="編集"
                            aria-label={`「${mission.name}」を編集`}
                        >
                            <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                            type="button"
                            onClick={() => onDelete(mission.id)}
                            className="text-slate-300 hover:text-red-500 p-1"
                            title="削除"
                            aria-label={`「${mission.name}」を削除`}
                        >
                            <Trash2 className="w-4 h-4" />
                        </button>
                    </>
                )}
            </div>
        </div>
    );
}
