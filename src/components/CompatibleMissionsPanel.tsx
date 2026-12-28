import { useEffect } from 'react';
import { ChevronRight, Plus, Sparkles, X } from 'lucide-react';
import { LIMITS } from '../schema';
import type { CompatibleMissionEntry } from '../domain';
import { useStore, selectRequirementLookup } from '../store';
import { cn, formatRequirementWithCount } from '../utils';

interface CompatibleMissionsTriggerProps {
    suggestionCount: number;
    /** 追加の廃棄なし（追加廃棄数が0以下）で達成できる候補任務の件数。0以下の場合はバッジを非表示にする。 */
    freeRideCount: number;
    selectedCount: number;
    isOpen: boolean;
    onToggle: () => void;
}

/**
 * 選択中の任務とあわせて消化しやすい候補任務の件数を表示し、詳細ドロワーの開閉を操作するトリガー。
 *
 * - `selectedCount` が `0` の場合は `null` を返して何も描画しない。
 * - `selectedCount > 0` かつ `suggestionCount === 0` の場合は開閉ボタンではなく重複任務なしの案内のみを描画し、`isOpen` と `onToggle` は作用しない。
 */
export function CompatibleMissionsTrigger({
    suggestionCount,
    freeRideCount,
    selectedCount,
    isOpen,
    onToggle,
}: CompatibleMissionsTriggerProps) {
    if (selectedCount === 0) return null;

    if (suggestionCount === 0) {
        return (
            <div className="border-t border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
                あわせて消化できる重複任務はありません
            </div>
        );
    }

    return (
        <div className="border-t border-emerald-200 bg-emerald-50/60">
            <button
                type="button"
                aria-expanded={isOpen}
                onClick={onToggle}
                className="w-full flex items-center gap-2 px-3 py-2.5 text-left hover:bg-emerald-100/70 transition-colors"
            >
                <Sparkles className="w-4 h-4 text-emerald-600 flex-none" />
                <span className="font-bold text-xs text-slate-700 truncate">
                    あわせて消化しやすい任務
                </span>
                <span className="flex-none text-[11px] bg-white border border-emerald-200 text-slate-600 px-1.5 py-0.5 rounded-full tabular-nums">
                    {suggestionCount}件
                </span>
                {freeRideCount > 0 && (
                    <span className="flex-none text-[11px] bg-emerald-100 text-emerald-800 font-semibold px-1.5 py-0.5 rounded-full tabular-nums">
                        追加なし {freeRideCount}件
                    </span>
                )}
                <span className="ml-auto flex-none inline-flex items-center gap-0.5 text-[11px] font-medium text-emerald-700 whitespace-nowrap">
                    {isOpen ? '閉じる' : '一覧を見る'}
                    <ChevronRight
                        className={cn(
                            'w-3.5 h-3.5 transition-transform',
                            isOpen && 'rotate-180',
                        )}
                    />
                </span>
            </button>
        </div>
    );
}

interface CompatibleMissionsDrawerProps {
    isOpen: boolean;
    /** フィルタリングや並び替えを行わずそのまま描画される候補任務一覧。見出し説明と整合させるには、未選択・未クリアの重複任務を追加廃棄数が少ない順で渡す必要がある。 */
    suggestions: CompatibleMissionEntry[];
    selectedCount: number;
    /** 見出しおよび空状態の文言へ「（ベース含む）」の表記を加えるかどうか。候補の絞り込みや集計には影響しない。 */
    hasBaseMission: boolean;
    /** 「選択に追加」ボタンの無効化フラグ。無効化時の `title` 文言には `LIMITS.SELECTED_MISSIONS_MAX` を用いるため、判定基準を同じ上限値に揃える必要がある。 */
    isMaxSelected: boolean;
    /** 他のモーダルやダイアログが前面に表示されている間、`Escape` キーで背面のドロワーまで閉じることを防ぐために `true` を指定する。既定値は `false`。 */
    disableEscapeClose?: boolean;
    /** 「選択に追加」ボタン押下時に呼ばれる。押下後にドロワーは自動で閉じない。上限チェックと選択状態の更新（重複追加の防止を含む）は呼び出し側が担う。 */
    onSelectMission: (missionId: string) => void;
    onClose: () => void;
}

/**
 * 選択中の任務とあわせて消化しやすい候補任務の一覧を表示するドロワー。
 *
 * - 内部で `useStore(selectRequirementLookup)` を参照して各任務の要求名を描画する。
 * - `selectedCount === 0` になっても呼び出し側の `isOpen` は変更しないため、再選択時の意図しない再表示を防ぐには呼び出し側で `isOpen` を `false` に戻す必要がある。
 * - `lg` 未満では背景クリックで `onClose` を呼び、`lg` 以上では背景幕を非表示にして右カラム領域への操作を透過する。
 * - フォーカストラップおよび `aria-modal` は備えていない。
 * - `Escape` キーによる閉じる操作は、`event.defaultPrevented` が `true` の場合、およびフォーカスが `INPUT` / `TEXTAREA` / `SELECT` / `contentEditable` 要素にある場合は無視する。
 */
export function CompatibleMissionsDrawer({
    isOpen,
    suggestions,
    selectedCount,
    hasBaseMission,
    isMaxSelected,
    disableEscapeClose = false,
    onSelectMission,
    onClose,
}: CompatibleMissionsDrawerProps) {
    const requirementLookup = useStore(selectRequirementLookup);

    useEffect(() => {
        if (!isOpen || selectedCount === 0 || disableEscapeClose) return;
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape' || event.defaultPrevented) return;
            const target = event.target;
            if (
                target instanceof HTMLElement &&
                (target.tagName === 'INPUT' ||
                    target.tagName === 'TEXTAREA' ||
                    target.tagName === 'SELECT' ||
                    target.isContentEditable)
            ) {
                return;
            }
            onClose();
        };
        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, selectedCount, disableEscapeClose, onClose]);

    if (!isOpen || selectedCount === 0) return null;

    const targetLabel = `選択中の全${selectedCount}件${hasBaseMission ? '（ベース含む）' : ''}`;
    const freeRideCount = suggestions.filter(
        (entry) => entry.compatibility.additionalScrapCount <= 0,
    ).length;

    return (
        <div className="fixed inset-0 z-30 pointer-events-none">
            <div
                className="fixed inset-0 bg-slate-900/30 lg:hidden pointer-events-auto"
                onClick={onClose}
                aria-hidden="true"
            />
            <div className="h-full max-w-7xl mx-auto px-4 py-4 lg:grid lg:grid-cols-[minmax(0,1fr)_26rem] lg:gap-6">
                <section
                    role="dialog"
                    aria-label="あわせて消化しやすい任務"
                    className="lg:col-start-1 pointer-events-auto relative h-full max-h-[calc(100vh-2rem)] flex flex-col bg-white border border-emerald-300 rounded-xl shadow-xl overflow-hidden"
                >
                    <header className="flex-none flex items-start gap-2 px-4 py-3 bg-emerald-50/70 border-b border-emerald-200">
                        <div className="flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                                <Sparkles className="w-4 h-4 text-emerald-600 flex-none" />
                                <h2 className="font-bold text-sm text-slate-800">
                                    {targetLabel}とあわせて消化しやすい任務
                                </h2>
                                <span className="flex-none text-xs bg-white border border-emerald-200 text-slate-600 px-2 py-0.5 rounded-full tabular-nums">
                                    {suggestions.length}件
                                </span>
                                {freeRideCount > 0 && (
                                    <span className="flex-none text-xs bg-emerald-100 text-emerald-800 font-semibold px-2 py-0.5 rounded-full tabular-nums">
                                        追加廃棄なし {freeRideCount}件
                                    </span>
                                )}
                            </div>
                            <p className="mt-1 text-xs text-slate-500">
                                現在の選択すべてに追加したとき、要求が重複して廃棄数を減らせる未選択・未クリア任務です（追加廃棄が少ない順）。
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="あわせて消化しやすい任務パネルを閉じる"
                            className="flex-none inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 bg-white text-xs text-slate-600 hover:bg-slate-100 transition-colors whitespace-nowrap"
                        >
                            <X className="w-3.5 h-3.5" />
                            閉じる
                        </button>
                    </header>

                    <div className="flex-1 overflow-y-auto">
                        {suggestions.length === 0 ? (
                            <div className="px-4 py-8 text-center text-sm text-slate-500">
                                {targetLabel}
                                と重複する未選択・未クリア任務はありません
                            </div>
                        ) : (
                            <ul className="divide-y divide-slate-100">
                                {suggestions.map(
                                    ({ mission, compatibility }) => {
                                        const isFreeRide =
                                            compatibility.additionalScrapCount <=
                                            0;
                                        return (
                                            <li
                                                key={mission.id}
                                                className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center gap-2 hover:bg-slate-50/70 transition-colors"
                                            >
                                                <div className="flex-1 min-w-0 space-y-1">
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <span
                                                            className={cn(
                                                                'flex-none text-xs font-semibold px-2 py-0.5 rounded border tabular-nums',
                                                                isFreeRide
                                                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                                                                    : 'bg-blue-50 text-blue-700 border-blue-200',
                                                            )}
                                                        >
                                                            {isFreeRide
                                                                ? '追加廃棄なし'
                                                                : `追加廃棄 +${compatibility.additionalScrapCount}個`}
                                                        </span>
                                                        <span className="text-xs text-slate-500 tabular-nums">
                                                            {isFreeRide
                                                                ? `（単独${compatibility.standaloneScrapCount}個 → 追加0個）`
                                                                : `（${compatibility.savedScrapCount}個節約）`}
                                                        </span>
                                                        <span className="text-xs bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded flex-none">
                                                            {mission.period}
                                                        </span>
                                                    </div>
                                                    <div className="font-semibold text-sm text-slate-700">
                                                        {mission.name}
                                                    </div>
                                                    <div className="flex flex-wrap gap-1.5">
                                                        {mission.reqs.map(
                                                            (req, i) => (
                                                                <span
                                                                    key={i}
                                                                    className="bg-slate-50 px-1.5 py-0.5 rounded text-xs text-slate-500 border border-slate-200"
                                                                >
                                                                    {formatRequirementWithCount(
                                                                        req,
                                                                        requirementLookup,
                                                                    )}
                                                                </span>
                                                            ),
                                                        )}
                                                    </div>
                                                </div>
                                                <button
                                                    type="button"
                                                    disabled={isMaxSelected}
                                                    title={
                                                        isMaxSelected
                                                            ? `最大${LIMITS.SELECTED_MISSIONS_MAX}件選択中です`
                                                            : undefined
                                                    }
                                                    onClick={() =>
                                                        onSelectMission(
                                                            mission.id,
                                                        )
                                                    }
                                                    className="self-start sm:self-center flex-none inline-flex items-center gap-1 px-2.5 py-1.5 rounded border text-xs font-medium transition-colors whitespace-nowrap border-blue-300 bg-blue-50 text-blue-700 hover:bg-blue-100 disabled:opacity-50 disabled:cursor-not-allowed disabled:border-slate-200 disabled:bg-slate-100 disabled:text-slate-400"
                                                >
                                                    <Plus className="w-3.5 h-3.5" />
                                                    選択に追加
                                                </button>
                                            </li>
                                        );
                                    },
                                )}
                            </ul>
                        )}
                    </div>
                </section>
            </div>
        </div>
    );
}
