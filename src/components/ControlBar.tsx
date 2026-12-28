import { Plus, Search, RotateCcw } from 'lucide-react';
import { FILTER_ALL, PERIOD_ORDER, type Period } from '../schema';
import { useStore, selectAllCategories, type MissionSortMode } from '../store';

interface ClearedPeriodCount {
    period: Period;
    count: number;
}

interface ControlBarProps {
    filterText: string;
    filterCategory: string;
    filterPeriod: string;
    hideCleared: boolean;
    sortMode: MissionSortMode;
    hasSelectedMissions: boolean;
    clearedCount: number;
    clearedCountByPeriod: ClearedPeriodCount[];
    onFilterTextChange: (text: string) => void;
    onFilterCategoryChange: (categoryId: string) => void;
    onFilterPeriodChange: (period: string) => void;
    onHideClearedChange: (hide: boolean) => void;
    onSortModeChange: (mode: MissionSortMode) => void;
    onResetClearedByPeriod: (period: Period, count: number) => void;
    onEquipmentClick: () => void;
    onMissionClick: () => void;
}

export default function ControlBar({
    filterText,
    filterCategory,
    filterPeriod,
    hideCleared,
    sortMode,
    hasSelectedMissions,
    clearedCount,
    clearedCountByPeriod,
    onFilterTextChange,
    onFilterCategoryChange,
    onFilterPeriodChange,
    onHideClearedChange,
    onSortModeChange,
    onResetClearedByPeriod,
    onEquipmentClick,
    onMissionClick,
}: ControlBarProps) {
    const categories = useStore(selectAllCategories);

    return (
        <div className="bg-white p-3 rounded-xl shadow-sm space-y-2.5">
            <div className="flex flex-wrap gap-3">
                <div className="relative flex-1 min-w-[10rem]">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 transform -translate-y-1/2 text-slate-400" />
                    <input
                        id="filter-text"
                        type="text"
                        placeholder="任務名を検索..."
                        className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 outline-none"
                        value={filterText}
                        onChange={(e) => onFilterTextChange(e.target.value)}
                    />
                </div>
                <div className="flex gap-2 flex-1 min-w-[16rem]">
                    <select
                        id="filter-period"
                        className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-600 outline-none"
                        value={filterPeriod}
                        onChange={(e) => onFilterPeriodChange(e.target.value)}
                    >
                        <option value={FILTER_ALL}>全周期</option>
                        {PERIOD_ORDER.map((period) => (
                            <option key={period} value={period}>
                                {period}
                            </option>
                        ))}
                    </select>
                    <select
                        id="filter-category"
                        className="flex-1 min-w-0 px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-600 outline-none"
                        value={filterCategory}
                        onChange={(e) => onFilterCategoryChange(e.target.value)}
                    >
                        <option value={FILTER_ALL}>全種別</option>
                        {categories.map((c) => (
                            <option key={c.id} value={c.id}>
                                {c.name}
                            </option>
                        ))}
                    </select>
                </div>
                <div className="flex gap-2 flex-1 min-w-[14rem]">
                    <button
                        type="button"
                        onClick={onEquipmentClick}
                        className="flex-1 flex items-center justify-center gap-1 px-3 py-2 bg-teal-50 text-teal-700 rounded-lg hover:bg-teal-100 text-sm font-medium transition-colors whitespace-nowrap"
                    >
                        <Plus className="w-4 h-4" /> 装備管理
                    </button>
                    <button
                        type="button"
                        onClick={onMissionClick}
                        className="flex-1 flex items-center justify-center gap-1 px-3 py-2 bg-blue-50 text-blue-700 rounded-lg hover:bg-blue-100 text-sm font-medium transition-colors whitespace-nowrap"
                    >
                        <Plus className="w-4 h-4" /> 任務追加
                    </button>
                </div>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-2 border-t border-slate-100 text-xs text-slate-600">
                <div className="flex items-center gap-2">
                    <label htmlFor="sort-mode" className="text-slate-500">
                        並び順
                    </label>
                    <select
                        id="sort-mode"
                        value={sortMode}
                        onChange={(e) =>
                            onSortModeChange(e.target.value as MissionSortMode)
                        }
                        title={
                            hasSelectedMissions
                                ? undefined
                                : '任務を選択すると相性順が有効になります'
                        }
                        className="px-2 py-1 bg-slate-50 border border-slate-200 rounded text-xs text-slate-700 outline-none"
                    >
                        <option value="default">標準順</option>
                        <option value="compatibility">
                            相性順（追加廃棄が少ない順）
                        </option>
                    </select>
                    {sortMode === 'compatibility' && !hasSelectedMissions && (
                        <span className="text-slate-400">
                            任務を選択すると相性順で並び替えます
                        </span>
                    )}
                </div>

                <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                        id="filter-hide-cleared"
                        type="checkbox"
                        checked={hideCleared}
                        onChange={(e) => onHideClearedChange(e.target.checked)}
                        className="w-3.5 h-3.5 text-blue-600 rounded border-gray-300"
                    />
                    <span>
                        クリア済みを隠す
                        {clearedCount > 0 && ` (${clearedCount})`}
                    </span>
                </label>

                {clearedCountByPeriod.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-slate-400 inline-flex items-center gap-1">
                            <RotateCcw className="w-3 h-3" />
                            リセット:
                        </span>
                        {clearedCountByPeriod.map(({ period, count }) => (
                            <button
                                key={period}
                                type="button"
                                onClick={() =>
                                    onResetClearedByPeriod(period, count)
                                }
                                className="px-1.5 py-0.5 rounded border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 transition-colors tabular-nums"
                            >
                                {period} ({count})
                            </button>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}
