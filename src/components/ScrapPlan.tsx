import { useEffect, useMemo, useState } from 'react';
import {
    ChevronRight,
    ChevronUp,
    ClipboardList,
    Flag,
    Layers3,
    NotebookPen,
    Plus,
    X,
} from 'lucide-react';
import { getAppBaseUrl } from '../browser';
import {
    buildSelectionUrl,
    calculateScrapList,
    calculateScrapOverview,
    classifyComparisonStatus,
    collectSelectedRequirementTargets,
    evaluateMissionCompatibility,
    getCompatibleMissions,
    type ComparisonDisplayStatus,
    type ComparisonItem,
} from '../domain';
import {
    LIMITS,
    PERIOD_ORDER,
    SOURCE,
    type Period,
    type RequirementKind,
} from '../schema';
import {
    selectAllMissions,
    selectAllSelectedIds,
    selectClearedMissionIdSet,
    selectMissionMap,
    selectRequirementLookup,
    useStore,
} from '../store';
import {
    buildScrapResultJson,
    cn,
    encodeRequirementKey,
    formatMemoEntryLabel,
    formatRequirementLabel,
    getPeriodLabel,
    groupScrapListByCategory,
} from '../utils';
import { Modal, PeriodLabel, Warnings, type Notify } from './Common';
import { EquipmentMark } from './EquipmentMark';
import { Requirements } from './MissionList';
import { useToast } from '../hooks';

const max = LIMITS.SELECTED_MISSIONS_MAX;

const STATUS_ORDER: Record<ComparisonDisplayStatus, number> = {
    insufficient: 0,
    exact: 1,
    surplus: 2,
    excess: 3,
};

function Candidates({ close }: { close: () => void }) {
    const [period, setPeriod] = useState<Period | ''>('');
    const baseMission = useStore((s) => s.baseMission);
    const auxiliaryMissions = useStore((s) => s.auxiliaryMissions);
    const selectAuxiliaryMission = useStore((s) => s.selectAuxiliaryMission);
    const all = useStore(selectAllMissions);
    const selected = useStore(selectAllSelectedIds);
    const cleared = useStore(selectClearedMissionIdSet);
    const lookup = useStore(selectRequirementLookup);

    const overlapTargets = useMemo(
        () =>
            collectSelectedRequirementTargets(
                { baseMission, auxiliaryMissions },
                all,
                lookup,
            ),
        [baseMission, auxiliaryMissions, all, lookup],
    );

    const entries = useMemo(
        () =>
            getCompatibleMissions(
                all,
                evaluateMissionCompatibility(
                    { baseMission, auxiliaryMissions },
                    all,
                    all,
                    lookup,
                    cleared,
                ),
            ),
        [baseMission, auxiliaryMissions, all, lookup, cleared],
    );

    const periodCounts = useMemo(() => {
        const counts = new Map<Period, number>();
        for (const entry of entries) {
            counts.set(
                entry.mission.period,
                (counts.get(entry.mission.period) ?? 0) + 1,
            );
        }
        return counts;
    }, [entries]);

    const effectivePeriod =
        period && (periodCounts.get(period) ?? 0) > 0 ? period : '';

    useEffect(() => {
        if (period && (periodCounts.get(period) ?? 0) === 0) {
            setPeriod('');
        }
    }, [period, periodCounts]);

    const visible = entries.filter(
        (e) => !effectivePeriod || e.mission.period === effectivePeriod,
    );
    const full = selected.length >= max;
    const { showToast, toastMessage } = useToast();

    return (
        <Modal title="同時に廃棄できる任務" close={close} wide>
            <div className="spread mb-2">
                <span className="muted">
                    選択中の任務と重複する装備を太字で表示
                </span>
                <strong className="tabular-nums">
                    選択中 {selected.length} / {max} 件
                </strong>
            </div>
            <div
                className="chip-filter mb-3"
                role="group"
                aria-label="候補の周期絞り込み"
            >
                <button
                    aria-pressed={effectivePeriod === ''}
                    onClick={() => setPeriod('')}
                >
                    すべて ({entries.length})
                </button>
                {PERIOD_ORDER.map((p) => {
                    const count = periodCounts.get(p) ?? 0;
                    if (count === 0) return null;
                    return (
                        <button
                            key={p}
                            aria-pressed={effectivePeriod === p}
                            onClick={() => setPeriod(p)}
                        >
                            {getPeriodLabel(p)} ({count})
                        </button>
                    );
                })}
            </div>
            {full && (
                <p className="limit mb-3">
                    選択上限の{max}
                    件に達しています。追加するには選択中の任務を解除してください。
                </p>
            )}
            <div role="status" aria-live="polite" aria-atomic="true">
                {toastMessage && <p className="feedback">{toastMessage}</p>}
            </div>
            {!visible.length && (
                <p className="empty">該当する任務はありません。</p>
            )}
            {visible.map(({ mission }) => (
                <article className="candidate" key={mission.id}>
                    <div className="candidate-main">
                        <div className="flex items-start gap-2">
                            <PeriodLabel period={mission.period} />
                            <h3>{mission.name}</h3>
                        </div>
                        <Requirements
                            mission={mission}
                            overlapTargets={overlapTargets}
                        />
                    </div>
                    <button
                        className="button small candidate-add"
                        disabled={full}
                        onClick={() => {
                            selectAuxiliaryMission(mission.id);
                            showToast(mission.name + 'を追加しました');
                        }}
                    >
                        <Plus />
                        追加
                    </button>
                </article>
            ))}
        </Modal>
    );
}

function Comparison({
    items,
    baseName,
    hasWarning,
}: {
    items: ComparisonItem[];
    baseName: string;
    hasWarning: boolean;
}) {
    const lookup = useStore(selectRequirementLookup);
    const baseItems = useMemo(
        () =>
            items
                .filter((item) => classifyComparisonStatus(item) !== 'excess')
                .sort(
                    (a, b) =>
                        STATUS_ORDER[classifyComparisonStatus(a)] -
                        STATUS_ORDER[classifyComparisonStatus(b)],
                ),
        [items],
    );
    const excessItems = useMemo(
        () =>
            items.filter((item) => classifyComparisonStatus(item) === 'excess'),
        [items],
    );
    const shortage = baseItems.reduce(
        (sum, item) =>
            classifyComparisonStatus(item) === 'insufficient'
                ? sum + -item.difference
                : sum,
        0,
    );
    const isComplete = !hasWarning && baseItems.length > 0 && shortage === 0;

    return (
        <section className="comparison">
            <div className="spread">
                <h3>
                    <Flag />
                    ベース任務の達成状況
                </h3>
                {(hasWarning || baseItems.length > 0) && (
                    <span
                        className={cn(
                            'progress-badge',
                            hasWarning
                                ? 'warn'
                                : isComplete
                                  ? 'ok'
                                  : 'insufficient',
                        )}
                    >
                        {hasWarning
                            ? '判定不可'
                            : isComplete
                              ? '達成'
                              : `あと${shortage}個`}
                    </span>
                )}
            </div>
            <p className="comparison-base-name">{baseName}</p>
            <ul className="progress-list">
                {baseItems.map((item) => {
                    const status = classifyComparisonStatus(item);
                    const ratio =
                        item.baseCount > 0
                            ? Math.min(
                                  100,
                                  Math.round(
                                      (item.auxiliaryCount / item.baseCount) *
                                          100,
                                  ),
                              )
                            : 0;
                    const statusText =
                        status === 'insufficient'
                            ? `あと${-item.difference}`
                            : status === 'exact'
                              ? '達成'
                              : `+${item.difference}`;
                    const categoryId =
                        item.targetKind === 'equipment'
                            ? lookup.equipments.get(item.targetId)?.categoryId
                            : item.targetId;
                    return (
                        <li
                            key={item.targetKind + item.targetId}
                            className="progress-row"
                        >
                            <div className="spread progress-row-head">
                                <span className="progress-name">
                                    <EquipmentMark
                                        category={categoryId ?? ''}
                                        name={item.name}
                                    />
                                    <span>
                                        {formatRequirementLabel(
                                            item.name,
                                            item.targetKind,
                                        )}
                                    </span>
                                </span>
                                <span className="progress-meta tabular-nums">
                                    <span className="progress-ratio">
                                        {item.auxiliaryCount} / {item.baseCount}
                                    </span>
                                    <span
                                        className={'progress-state ' + status}
                                    >
                                        {statusText}
                                    </span>
                                </span>
                            </div>
                            <div className="progress-track" aria-hidden="true">
                                <div
                                    className={'progress-fill ' + status}
                                    style={{ width: `${ratio}%` }}
                                />
                            </div>
                        </li>
                    );
                })}
            </ul>
            {excessItems.length > 0 && (
                <p className="progress-excess">
                    <span>ベース外の廃棄: </span>
                    {excessItems
                        .map(
                            (item) =>
                                `${formatRequirementLabel(item.name, item.targetKind)}×${item.auxiliaryCount}`,
                        )
                        .join(' / ')}
                </p>
            )}
        </section>
    );
}

function usePlan() {
    const baseMission = useStore((s) => s.baseMission);
    const auxiliaryMissions = useStore((s) => s.auxiliaryMissions);
    const all = useStore(selectAllMissions);
    const lookup = useStore(selectRequirementLookup);
    return useMemo(() => {
        const selection = { baseMission, auxiliaryMissions };
        const result = baseMission
            ? calculateScrapOverview(selection, all, lookup)
            : {
                  ...calculateScrapList(auxiliaryMissions, all, lookup),
                  comparison: [],
              };
        const total = result.scrapList.reduce(
            (sum, item) => sum + item.count,
            0,
        );
        return {
            ...result,
            ...selection,
            total,
            sections: groupScrapListByCategory(result.scrapList),
        };
    }, [baseMission, auxiliaryMissions, all, lookup]);
}

function PlanContent({
    plan,
    notify,
}: {
    plan: ReturnType<typeof usePlan>;
    notify: Notify;
}) {
    const {
        baseMission,
        auxiliaryMissions,
        total,
        warnings,
        sections,
        comparison,
    } = plan;
    const missionMap = useStore(selectMissionMap);
    const lookup = useStore(selectRequirementLookup);
    const selected = useStore(selectAllSelectedIds);
    const cleared = useStore(selectClearedMissionIdSet);
    const selectBaseMission = useStore((s) => s.selectBaseMission);
    const deselectBaseMission = useStore((s) => s.deselectBaseMission);
    const deselectMission = useStore((s) => s.deselectMission);
    const clearSelection = useStore((s) => s.clearSelection);
    const scrapMemos = useStore((s) => s.scrapMemos);
    const activeMemoId = useStore((s) => s.activeMemoId);
    const setActiveMemoId = useStore((s) => s.setActiveMemoId);
    const setMemoDrawerOpen = useStore((s) => s.setMemoDrawerOpen);
    const createScrapMemo = useStore((s) => s.createScrapMemo);
    const replaceMemoMissions = useStore((s) => s.replaceMemoMissions);
    const addEntryToMemo = useStore((s) => s.addEntryToMemo);
    const [candidates, setCandidates] = useState(false);
    const [manual, setManual] = useState('');
    const [saveMemoModal, setSaveMemoModal] = useState(false);
    const count = selected.length;

    const activeMemo =
        scrapMemos.find((m) => m.id === activeMemoId) ?? scrapMemos[0] ?? null;
    const activeMemoEntryKeys = useMemo(
        () =>
            new Set(
                (activeMemo?.entries ?? []).map((e) =>
                    encodeRequirementKey(e.kind, e.id),
                ),
            ),
        [activeMemo],
    );

    useEffect(() => {
        if (count === 0) setCandidates(false);
    }, [count]);

    const categoryIdByName = useMemo(() => {
        const map = new Map<string, string>();
        for (const cat of lookup.categories.values()) {
            map.set(cat.name, cat.id);
        }
        for (const group of lookup.requirementCategoryGroups.values()) {
            map.set(group.name, group.id);
        }
        return map;
    }, [lookup]);

    const copy = async (json: boolean) => {
        const selectionUrl = buildSelectionUrl(getAppBaseUrl(), {
            baseMission,
            auxiliaryMissions,
        });
        const text = json
            ? buildScrapResultJson({ ...plan, missionMap, selectionUrl })
            : selectionUrl;
        try {
            await navigator.clipboard.writeText(text);
            notify(
                json
                    ? '計算結果（JSON）をコピーしました'
                    : '選択状態の URL をコピーしました',
            );
        } catch {
            setManual(text);
        }
    };

    const baseMissionName = baseMission
        ? (missionMap.get(baseMission.missionId)?.name ?? '')
        : '';

    const handleAddToMemo = (
        kind: RequirementKind,
        id: string,
        rawName: string,
    ) => {
        const displayLabel = formatMemoEntryLabel(rawName, kind);
        let targetMemo = activeMemo;
        if (!targetMemo) {
            const created = createScrapMemo();
            if (!created.memo) {
                notify(`メモは最大${LIMITS.MEMO_MAX}件までです`);
                return;
            }
            targetMemo = created.memo;
            setActiveMemoId(targetMemo.id);
        }
        const result = addEntryToMemo(targetMemo.id, { kind, id });
        if (result.status === 'added') {
            notify(
                result.saved
                    ? `「${targetMemo.title}」に${displayLabel}を追加しました`
                    : `「${targetMemo.title}」に${displayLabel}を追加しましたが、保存できませんでした`,
            );
        } else if (result.status === 'exists') {
            notify(`${displayLabel}は「${targetMemo.title}」に登録済みです`);
        } else if (result.status === 'limit') {
            notify(
                `1 つのメモに登録できる装備項目は最大${LIMITS.MEMO_ENTRIES_MAX}件までです`,
            );
        }
    };

    const createMemoFromSelection = () => {
        const result = createScrapMemo({ missionIds: selected });
        setSaveMemoModal(false);
        if (!result.memo) {
            notify(`メモは最大${LIMITS.MEMO_MAX}件までです`);
            return;
        }
        setActiveMemoId(result.memo.id);
        setMemoDrawerOpen(true);
        notify(
            result.saved
                ? `「${result.memo.title}」を作成し、選択中の任務を保存しました`
                : `「${result.memo.title}」を作成しましたが、保存できませんでした`,
        );
    };

    const overwriteMemoWithSelection = () => {
        if (!activeMemo) return;
        const result = replaceMemoMissions(activeMemo.id, selected);
        setSaveMemoModal(false);
        setActiveMemoId(activeMemo.id);
        setMemoDrawerOpen(true);
        const extra =
            result.addedEquipmentCount > 0
                ? `（名指し装備 ${result.addedEquipmentCount} 件を追加）`
                : '';
        notify(
            result.saved
                ? `「${activeMemo.title}」の任務を上書きしました${extra}`
                : `「${activeMemo.title}」を更新しましたが、保存できませんでした${extra}`,
        );
    };

    const handleSaveSelectionToMemo = () => {
        if (count === 0) return;
        if (!activeMemo) {
            createMemoFromSelection();
            return;
        }
        if (activeMemo.missionIds.length === 0) {
            overwriteMemoWithSelection();
            return;
        }
        setSaveMemoModal(true);
    };

    return (
        <div className="plan-stack">
            <section className="plan-card" aria-label="選択中の任務">
                <div className="plan-title">
                    <div className="spread">
                        <h2>
                            <ClipboardList />
                            選択中の任務
                        </h2>
                        <span className="selected-count" aria-live="polite">
                            <strong>{count}</strong> / {max} 件
                        </span>
                    </div>
                    <div className="slots" aria-hidden="true">
                        {Array.from({ length: max }, (_, i) => (
                            <span
                                key={i}
                                className={i < count ? 'filled' : ''}
                            />
                        ))}
                    </div>
                </div>
                {count > 0 ? (
                    <div className="selected-block">
                        <div className="selected-actions">
                            <span className="flag-hint">
                                <Flag aria-hidden="true" />
                                ベース任務に設定
                            </span>
                            <button
                                className="text-button"
                                onClick={clearSelection}
                            >
                                全解除
                            </button>
                        </div>
                        {selected.map((id) => {
                            const mission = missionMap.get(id);
                            if (!mission) return null;
                            const base = id === baseMission?.missionId;
                            const label = base
                                ? 'ベース任務を解除'
                                : 'ベース任務に設定';
                            return (
                                <div
                                    className={cn('picked', base && 'is-base')}
                                    key={id}
                                >
                                    <button
                                        className="icon-button flag"
                                        aria-pressed={base}
                                        title={label}
                                        aria-label={
                                            base
                                                ? mission.name +
                                                  'のベース任務を解除'
                                                : mission.name +
                                                  'をベース任務に設定'
                                        }
                                        onClick={() =>
                                            base
                                                ? deselectBaseMission()
                                                : selectBaseMission(id)
                                        }
                                    >
                                        <Flag />
                                    </button>
                                    <div className="picked-body">
                                        <div className="picked-title">
                                            {base && (
                                                <small className="tag-base">
                                                    ベース
                                                </small>
                                            )}
                                            {cleared.has(id) && (
                                                <small className="tag-cleared">
                                                    クリア済み
                                                </small>
                                            )}
                                            <span>{mission.name}</span>
                                        </div>
                                        <div className="picked-reqs">
                                            <Requirements mission={mission} />
                                        </div>
                                    </div>
                                    <button
                                        className="icon-button"
                                        aria-label={mission.name + 'を選択解除'}
                                        title="選択を解除"
                                        onClick={() => deselectMission(id)}
                                    >
                                        <X />
                                    </button>
                                </div>
                            );
                        })}
                        <button
                            className="button suggest"
                            onClick={() => setCandidates(true)}
                        >
                            <span>同時に廃棄できる任務</span>
                            <ChevronRight className="ml-auto" />
                        </button>
                        {candidates && (
                            <Candidates close={() => setCandidates(false)} />
                        )}
                    </div>
                ) : (
                    <p className="unselected">
                        任務一覧から最大 {max} 件まで選択できます
                    </p>
                )}
                <div className="selected-memo-bar">
                    <button
                        className="button memo-save-button"
                        disabled={!count}
                        onClick={handleSaveSelectionToMemo}
                    >
                        <NotebookPen />
                        <span>選択中の任務をメモへ保存</span>
                    </button>
                </div>
            </section>

            <section className="plan-card" aria-label="廃棄リスト">
                <div className="results-head spread">
                    <h2>
                        <Layers3 />
                        廃棄リスト
                    </h2>
                    <span className="total" aria-live="polite">
                        合計 <strong>{total}</strong> 個
                    </span>
                </div>
                <div className="results">
                    <Warnings
                        messages={warnings.map((w) =>
                            w.missionName
                                ? w.missionName + ' ― ' + w.message
                                : w.message,
                        )}
                    />
                    {!count && (
                        <p className="plan-empty">
                            任務を選択すると、重複を除いた廃棄リストが表示されます。
                        </p>
                    )}
                    {sections.map((section, i) => {
                        const sectionCategoryId =
                            categoryIdByName.get(section.categoryName) ?? '';
                        return (
                            <section className="result-group" key={i}>
                                <div className="spread">
                                    <h3>
                                        <EquipmentMark
                                            category={sectionCategoryId}
                                        />
                                        <span>{section.categoryName}</span>
                                    </h3>
                                    <strong className="tabular-nums">
                                        {section.totalCount} 個
                                    </strong>
                                </div>
                                {section.items.map((item) => {
                                    const entryKey = encodeRequirementKey(
                                        'equipment',
                                        item.id,
                                    );
                                    const inMemo =
                                        activeMemoEntryKeys.has(entryKey);
                                    const memoButtonLabel = inMemo
                                        ? item.name + 'はメモに登録済み'
                                        : item.name + 'をメモに追加';
                                    return (
                                        <div key={item.id} className="spread">
                                            <span className="result-item-name">
                                                <EquipmentMark
                                                    category={sectionCategoryId}
                                                    name={item.name}
                                                />
                                                <span>{item.name}</span>
                                            </span>
                                            <span className="result-item-tail">
                                                <button
                                                    className={cn(
                                                        'icon-button memo-quick-add',
                                                        inMemo && 'is-added',
                                                    )}
                                                    aria-label={memoButtonLabel}
                                                    aria-pressed={inMemo}
                                                    title={memoButtonLabel}
                                                    onClick={() =>
                                                        handleAddToMemo(
                                                            'equipment',
                                                            item.id,
                                                            item.name,
                                                        )
                                                    }
                                                >
                                                    <NotebookPen />
                                                </button>
                                                <b className="result-item-count tabular-nums">
                                                    ×{item.count}
                                                </b>
                                            </span>
                                        </div>
                                    );
                                })}
                                {section.remainder > 0 && (
                                    <div className="spread">
                                        <span className="result-item-name">
                                            <EquipmentMark
                                                category={sectionCategoryId}
                                            />
                                            <span>種別不問</span>
                                        </span>
                                        <span className="result-item-tail">
                                            {section.remainderTarget &&
                                                (() => {
                                                    const target =
                                                        section.remainderTarget;
                                                    const entryKey =
                                                        encodeRequirementKey(
                                                            target.kind,
                                                            target.id,
                                                        );
                                                    const inMemo =
                                                        activeMemoEntryKeys.has(
                                                            entryKey,
                                                        );
                                                    const label =
                                                        formatMemoEntryLabel(
                                                            target.name,
                                                            target.kind,
                                                        );
                                                    const memoButtonLabel =
                                                        inMemo
                                                            ? label +
                                                              'はメモに登録済み'
                                                            : label +
                                                              'をメモに追加';
                                                    return (
                                                        <button
                                                            className={cn(
                                                                'icon-button memo-quick-add',
                                                                inMemo &&
                                                                    'is-added',
                                                            )}
                                                            aria-label={
                                                                memoButtonLabel
                                                            }
                                                            aria-pressed={
                                                                inMemo
                                                            }
                                                            title={
                                                                memoButtonLabel
                                                            }
                                                            onClick={() =>
                                                                handleAddToMemo(
                                                                    target.kind,
                                                                    target.id,
                                                                    target.name,
                                                                )
                                                            }
                                                        >
                                                            <NotebookPen />
                                                        </button>
                                                    );
                                                })()}
                                            <b className="result-item-count tabular-nums">
                                                ×{section.remainder}
                                            </b>
                                        </span>
                                    </div>
                                )}
                            </section>
                        );
                    })}
                    {baseMission && (
                        <Comparison
                            items={comparison}
                            baseName={baseMissionName}
                            hasWarning={warnings.some(
                                (w) => w.missionId === baseMission.missionId,
                            )}
                        />
                    )}
                </div>
                <div className="export">
                    {selected.some(
                        (id) => missionMap.get(id)?.source === SOURCE.USER,
                    ) && (
                        <p className="muted">
                            自作任務を含む場合、復元先にも同じ ID
                            の任務が必要です。
                        </p>
                    )}
                    <button
                        className="button"
                        disabled={!count}
                        title="現在の選択状態を復元できる URL をコピーします（ブックマークや共有用）"
                        onClick={() => copy(false)}
                    >
                        選択状態をコピー
                    </button>
                    <button
                        className="button"
                        disabled={!count}
                        title="選択中の任務と廃棄リストを JSON 形式でコピーします（AI 相談や記録用）"
                        onClick={() => copy(true)}
                    >
                        計算結果をコピー
                    </button>
                </div>
            </section>

            {saveMemoModal && activeMemo && (
                <Modal title="メモへ保存" close={() => setSaveMemoModal(false)}>
                    <p>
                        「{activeMemo.title}」にはすでに{' '}
                        {activeMemo.missionIds.length}{' '}
                        件の任務が登録されています。上書きすると対象任務が置き換わります（入力済みのカウントは残ります）。
                    </p>
                    <div className="form-actions">
                        <button
                            className="button"
                            onClick={() => setSaveMemoModal(false)}
                        >
                            キャンセル
                        </button>
                        <button
                            className="button"
                            disabled={scrapMemos.length >= LIMITS.MEMO_MAX}
                            onClick={createMemoFromSelection}
                        >
                            新しいメモを作成
                        </button>
                        <button
                            className="button primary"
                            onClick={overwriteMemoWithSelection}
                        >
                            「{activeMemo.title}」の任務を上書き
                        </button>
                    </div>
                </Modal>
            )}
            {manual && (
                <Modal title="手動でコピー" close={() => setManual('')}>
                    <p>
                        クリップボードに書き込めませんでした。下の内容を選択してコピーしてください。
                    </p>
                    <textarea
                        aria-label="コピーする内容"
                        className="w-full mt-3"
                        readOnly
                        rows={6}
                        value={manual}
                        onFocus={(e) => e.target.select()}
                    />
                </Modal>
            )}
        </div>
    );
}

export function ScrapPlan({
    notify,
    onOpenMemo,
}: {
    notify: Notify;
    onOpenMemo: () => void;
}) {
    const plan = usePlan();
    const count = useStore(selectAllSelectedIds).length;
    const memoCount = useStore((s) => s.scrapMemos.length);
    const [open, setOpen] = useState(false);
    const { toastMessage, showToast } = useToast();
    return (
        <>
            <aside className="desktop-plan" aria-label="廃棄計画">
                <PlanContent plan={plan} notify={notify} />
            </aside>
            <div className="mobile-dock">
                <button className="mobile-plan" onClick={() => setOpen(true)}>
                    選択中 {count} / {max} 件
                    <span>
                        {plan.warnings.length ? '警告あり・' : ''}廃棄{' '}
                        {plan.total} 個
                    </span>
                    <ChevronUp />
                </button>
                <button className="mobile-memo" onClick={onOpenMemo}>
                    <NotebookPen />
                    <span>メモ ({memoCount})</span>
                    <ChevronUp />
                </button>
            </div>
            {open && (
                <Modal title="廃棄計画" close={() => setOpen(false)}>
                    <PlanContent plan={plan} notify={showToast} />
                    {/* HTML の <dialog>.showModal() はトップレイヤーに描画され、z-index を問わず App 側の .toast を覆うため、モーダル内に専用のトーストを描画する */}
                    <div
                        className="toast-region"
                        role="status"
                        aria-live="polite"
                        aria-atomic="true"
                    >
                        {toastMessage && (
                            <div className="toast">{toastMessage}</div>
                        )}
                    </div>
                </Modal>
            )}
        </>
    );
}
