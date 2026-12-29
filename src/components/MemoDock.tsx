import { useEffect, useMemo, useState } from 'react';
import {
    ArrowLeftToLine,
    ArrowRightToLine,
    ChevronDown,
    ChevronUp,
    NotebookPen,
    Pencil,
    Plus,
    RotateCcw,
    Trash2,
    X,
} from 'lucide-react';
import {
    calculateMemoMissionProgress,
    sortMemoEntries,
    sortMemoMissionIds,
    type MemoEntrySortOrder,
    type MemoMissionProgress,
    type MemoMissionSortOrder,
    type MemoRequirementProgress,
} from '../domain';
import {
    LIMITS,
    PERIOD_ORDER,
    persistedScrapMemoSchema,
    type MemoEntry,
    type PersistedScrapMemo,
    type RequirementKind,
} from '../schema';
import {
    selectAllMissions,
    selectAllSelectedIds,
    selectClearedMissionIdSet,
    selectMemoEntryOptions,
    selectMissionMap,
    selectRequirementLookup,
    useStore,
} from '../store';
import {
    cn,
    decodeRequirementKey,
    encodeRequirementKey,
    formatMemoEntryLabel,
    formatRequirementLabel,
    getMemoEntryDisplayLabel,
    getPeriodLabel,
    getRequirementDisplayName,
} from '../utils';
import { useToast } from '../hooks';
import { Confirm, Modal, PeriodLabel, type Notify } from './Common';
import { EquipmentMark } from './EquipmentMark';

function resolveActiveMemo(
    memos: readonly PersistedScrapMemo[],
    activeMemoId: string | null,
): PersistedScrapMemo | null {
    if (memos.length === 0) return null;
    return memos.find((m) => m.id === activeMemoId) ?? memos[0];
}

function MemoMissionProgressCard({
    missionId,
    progress,
    existingEntryKeys,
    onAddEntry,
    onRemove,
}: {
    missionId: string;
    progress: MemoMissionProgress | undefined;
    existingEntryKeys: ReadonlySet<string>;
    onAddEntry: (
        target: { kind: RequirementKind; id: string },
        rawName: string,
    ) => void;
    onRemove: () => void;
}) {
    const missionMap = useStore(selectMissionMap);
    const lookup = useStore(selectRequirementLookup);
    const cleared = useStore(selectClearedMissionIdSet);
    const mission = missionMap.get(missionId);

    if (!mission || !progress) {
        return (
            <article className="memo-mission-card is-missing">
                <div className="spread">
                    <span className="memo-missing-label">削除済み任務</span>
                    <button
                        className="icon-button"
                        aria-label="削除済み任務をメモから外す"
                        title="メモから外す"
                        onClick={onRemove}
                    >
                        <X />
                    </button>
                </div>
            </article>
        );
    }

    const badgeClass = progress.hasMissingReference
        ? 'warn'
        : progress.isCompleted
          ? 'ok'
          : 'insufficient';
    const badgeLabel = progress.hasMissingReference
        ? '判定不可'
        : progress.isCompleted
          ? '達成'
          : '進行中';

    return (
        <article className="memo-mission-card">
            <div className="memo-mission-head">
                <div className="memo-mission-title">
                    <PeriodLabel period={mission.period} />
                    <span className="memo-mission-name">{mission.name}</span>
                    {cleared.has(mission.id) && (
                        <small className="tag-cleared">クリア済み</small>
                    )}
                </div>
                <div className="memo-mission-actions">
                    <span className={cn('progress-badge', badgeClass)}>
                        {badgeLabel}
                    </span>
                    <button
                        className="icon-button"
                        aria-label={mission.name + 'をメモから外す'}
                        title="メモから外す"
                        onClick={onRemove}
                    >
                        <X />
                    </button>
                </div>
            </div>
            <ul className="progress-list">
                {progress.requirements.map((req: MemoRequirementProgress) => {
                    const status = req.isMissing
                        ? 'missing'
                        : req.isCompleted
                          ? 'exact'
                          : 'insufficient';
                    const ratio = req.isMissing
                        ? 0
                        : req.requiredCount > 0
                          ? Math.min(
                                100,
                                Math.round(
                                    (req.achievedCount / req.requiredCount) *
                                        100,
                                ),
                            )
                          : 0;
                    const name = getRequirementDisplayName(req, lookup);
                    const categoryId =
                        req.kind === 'equipment'
                            ? lookup.equipments.get(req.id)?.categoryId
                            : req.id;
                    const stateText = req.isMissing
                        ? '削除済み'
                        : req.isCompleted
                          ? '達成'
                          : `あと${req.remainingCount}`;
                    const entryKey = encodeRequirementKey(req.kind, req.id);
                    const inMemo = existingEntryKeys.has(entryKey);
                    const entryLabel = formatMemoEntryLabel(name, req.kind);
                    const addButtonLabel = inMemo
                        ? entryLabel + 'は廃棄カウントに登録済み'
                        : entryLabel + 'を廃棄カウントに追加';
                    return (
                        <li
                            key={`${req.kind}:${req.id}`}
                            className="progress-row"
                        >
                            <div className="spread progress-row-head">
                                <span className="progress-name">
                                    <EquipmentMark
                                        category={categoryId ?? ''}
                                        name={name}
                                    />
                                    <span>
                                        {formatRequirementLabel(name, req.kind)}
                                    </span>
                                </span>
                                <span className="progress-meta tabular-nums">
                                    {!req.isMissing && (
                                        <button
                                            className={cn(
                                                'icon-button memo-quick-add memo-req-add',
                                                inMemo && 'is-added',
                                            )}
                                            aria-label={addButtonLabel}
                                            aria-pressed={inMemo}
                                            title={addButtonLabel}
                                            onClick={() =>
                                                onAddEntry(
                                                    {
                                                        kind: req.kind,
                                                        id: req.id,
                                                    },
                                                    name,
                                                )
                                            }
                                        >
                                            <ArrowLeftToLine />
                                        </button>
                                    )}
                                    <span className="progress-ratio">
                                        {req.isMissing
                                            ? `- / ${req.requiredCount}`
                                            : `${req.achievedCount} / ${req.requiredCount}`}
                                    </span>
                                    <span
                                        className={cn('progress-state', status)}
                                    >
                                        {stateText}
                                    </span>
                                </span>
                            </div>
                            <div className="progress-track" aria-hidden="true">
                                <div
                                    className={cn('progress-fill', status)}
                                    style={{ width: `${ratio}%` }}
                                />
                            </div>
                        </li>
                    );
                })}
            </ul>
        </article>
    );
}

/**
 * 廃棄カウント 1 行分の入力・削除 UI。
 * 入力中に空欄や未確定の数値表記がクランプ値や外部更新で書き戻されるのを防ぐため、フォーカス中は入力欄をローカル状態に保持する。
 * 有限の数値は入力中も都度 `onUpdateCount` へ通知される。フォーカス離脱時は、空欄なら `0`、無効値なら直前の `entry.count`、それ以外は整数化・範囲クランプした値で確定する。
 */
function MemoEntryRow({
    memoId,
    entry,
    onUpdateCount,
    onRemove,
}: {
    memoId: string;
    entry: MemoEntry;
    onUpdateCount: (
        memoId: string,
        target: { kind: RequirementKind; id: string },
        count: number,
    ) => void;
    onRemove: (
        memoId: string,
        target: { kind: RequirementKind; id: string },
    ) => void;
}) {
    const lookup = useStore(selectRequirementLookup);
    const [draft, setDraft] = useState(String(entry.count));
    const [focused, setFocused] = useState(false);

    useEffect(() => {
        if (!focused) {
            setDraft(String(entry.count));
        }
    }, [entry.count, focused]);

    const info = getMemoEntryDisplayLabel(entry, lookup);
    const target = { kind: entry.kind, id: entry.id };

    const handleChange = (rawValue: string) => {
        setDraft(rawValue);
        if (rawValue === '') return;
        const parsed = Number(rawValue);
        if (!Number.isFinite(parsed)) return;
        onUpdateCount(memoId, target, parsed);
    };

    const handleBlur = () => {
        setFocused(false);
        if (draft.trim() === '') {
            onUpdateCount(memoId, target, 0);
            setDraft('0');
            return;
        }
        const parsed = Number(draft);
        if (!Number.isFinite(parsed)) {
            setDraft(String(entry.count));
            return;
        }
        const clamped = Math.min(
            LIMITS.MEMO_COUNT_MAX,
            Math.max(LIMITS.MEMO_COUNT_MIN, Math.trunc(parsed)),
        );
        if (clamped !== entry.count) {
            onUpdateCount(memoId, target, clamped);
        }
        setDraft(String(clamped));
    };

    return (
        <li className={cn('memo-entry', info.isMissing && 'is-missing')}>
            <span className="memo-entry-name">
                <EquipmentMark category={info.categoryId} name={info.label} />
                <span>{info.label}</span>
            </span>
            <div className="memo-counter">
                <button
                    className="icon-button"
                    aria-label={info.label + 'を1減らす'}
                    disabled={entry.count <= LIMITS.MEMO_COUNT_MIN}
                    onClick={() =>
                        onUpdateCount(memoId, target, entry.count - 1)
                    }
                >
                    −
                </button>
                <input
                    type="number"
                    inputMode="numeric"
                    aria-label={info.label + 'の廃棄数'}
                    min={LIMITS.MEMO_COUNT_MIN}
                    max={LIMITS.MEMO_COUNT_MAX}
                    value={focused ? draft : String(entry.count)}
                    onFocus={() => {
                        setDraft(String(entry.count));
                        setFocused(true);
                    }}
                    onChange={(e) => handleChange(e.target.value)}
                    onBlur={handleBlur}
                />
                <button
                    className="icon-button"
                    aria-label={info.label + 'を1増やす'}
                    disabled={entry.count >= LIMITS.MEMO_COUNT_MAX}
                    onClick={() =>
                        onUpdateCount(memoId, target, entry.count + 1)
                    }
                >
                    +
                </button>
                <button
                    className="icon-button"
                    aria-label={info.label + 'をメモから削除'}
                    title="項目を削除"
                    onClick={() => onRemove(memoId, target)}
                >
                    <X />
                </button>
            </div>
        </li>
    );
}

function MemoEditorContent({
    memo,
    notify,
    editingTitle,
    setEditingTitle,
}: {
    memo: PersistedScrapMemo;
    notify: Notify;
    editingTitle: boolean;
    setEditingTitle: (editing: boolean) => void;
}) {
    const [titleDraft, setTitleDraft] = useState(memo.title);
    const [selectedEntryKey, setSelectedEntryKey] = useState('');
    const [selectedMissionId, setSelectedMissionId] = useState('');
    const [confirming, setConfirming] = useState<
        'reset' | 'delete' | 'apply' | null
    >(null);

    const missions = useStore(selectAllMissions);
    const missionMap = useStore(selectMissionMap);
    const lookup = useStore(selectRequirementLookup);
    const entryOptions = useStore(selectMemoEntryOptions);
    const selectedIds = useStore(selectAllSelectedIds);
    const memoEntrySort = useStore((s) => s.memoEntrySort);
    const memoMissionSort = useStore((s) => s.memoMissionSort);
    const setMemoEntrySort = useStore((s) => s.setMemoEntrySort);
    const setMemoMissionSort = useStore((s) => s.setMemoMissionSort);

    const renameScrapMemo = useStore((s) => s.renameScrapMemo);
    const deleteScrapMemo = useStore((s) => s.deleteScrapMemo);
    const addMissionToMemo = useStore((s) => s.addMissionToMemo);
    const removeMissionFromMemo = useStore((s) => s.removeMissionFromMemo);
    const addEntryToMemo = useStore((s) => s.addEntryToMemo);
    const updateMemoEntryCount = useStore((s) => s.updateMemoEntryCount);
    const removeEntryFromMemo = useStore((s) => s.removeEntryFromMemo);
    const resetMemoCounts = useStore((s) => s.resetMemoCounts);
    const replaceSelection = useStore((s) => s.replaceSelection);

    useEffect(() => {
        setTitleDraft(memo.title);
        setEditingTitle(false);
        setConfirming(null);
    }, [memo.id, memo.title, setEditingTitle]);

    const groupedEntryOptions = useMemo(() => {
        const map = new Map<string, typeof entryOptions>();
        for (const option of entryOptions) {
            const list = map.get(option.group) ?? [];
            list.push(option);
            map.set(option.group, list);
        }
        return map;
    }, [entryOptions]);

    const groupedMissions = useMemo(() => {
        const map = new Map<string, typeof missions>();
        for (const period of PERIOD_ORDER) {
            const list = missions.filter((m) => m.period === period);
            if (list.length > 0) map.set(period, list);
        }
        return map;
    }, [missions]);

    const existingEntryKeys = useMemo(
        () =>
            new Set(
                memo.entries.map((e) => encodeRequirementKey(e.kind, e.id)),
            ),
        [memo.entries],
    );
    const sortedEntries = useMemo(
        () => sortMemoEntries(memo.entries, memoEntrySort, lookup),
        [memo.entries, memoEntrySort, lookup],
    );
    const progressMap = useMemo(() => {
        const map = new Map<string, MemoMissionProgress>();
        for (const missionId of memo.missionIds) {
            const mission = missionMap.get(missionId);
            if (mission) {
                map.set(
                    missionId,
                    calculateMemoMissionProgress(mission, memo.entries, lookup),
                );
            }
        }
        return map;
    }, [memo.missionIds, memo.entries, missionMap, lookup]);
    const sortedMissionIds = useMemo(
        () =>
            sortMemoMissionIds(
                memo.missionIds,
                memoMissionSort,
                missionMap,
                progressMap,
            ),
        [memo.missionIds, memoMissionSort, missionMap, progressMap],
    );
    const validMemoMissionIds = useMemo(
        () => memo.missionIds.filter((id) => missionMap.has(id)),
        [memo.missionIds, missionMap],
    );
    const hasMissingMission =
        validMemoMissionIds.length < memo.missionIds.length;
    const allCountsZero = memo.entries.every((e) => e.count === 0);

    const trimmedTitle = titleDraft.trim();
    const titleValidation =
        persistedScrapMemoSchema.shape.title.safeParse(trimmedTitle);
    const titleError = titleValidation.success
        ? ''
        : (titleValidation.error.issues[0]?.message ??
          'メモ名を入力してください');

    const saveTitle = () => {
        if (!titleValidation.success) return;
        const saved = renameScrapMemo(memo.id, trimmedTitle);
        setEditingTitle(false);
        notify(
            saved
                ? 'メモ名を更新しました'
                : 'メモ名を更新しましたが、保存できませんでした（再読み込みすると元に戻ります）',
        );
    };

    const handleAddEntry = () => {
        const decoded = decodeRequirementKey(selectedEntryKey);
        if (!decoded) return;
        const result = addEntryToMemo(memo.id, decoded);
        if (result.status === 'added') {
            setSelectedEntryKey('');
            notify(
                result.saved
                    ? '項目をメモに追加しました'
                    : '項目を追加しましたが、保存できませんでした（再読み込みすると失われます）',
            );
        } else if (result.status === 'exists') {
            notify('この項目はすでに登録されています');
        } else if (result.status === 'limit') {
            notify(
                `登録できる装備項目は最大${LIMITS.MEMO_ENTRIES_MAX}件までです`,
            );
        }
    };

    const handleAddEntryFromMission = (
        target: { kind: RequirementKind; id: string },
        rawName: string,
    ) => {
        const displayLabel = formatMemoEntryLabel(rawName, target.kind);
        const result = addEntryToMemo(memo.id, target);
        if (result.status === 'added') {
            notify(
                result.saved
                    ? `${displayLabel}を廃棄カウントへ追加しました`
                    : `${displayLabel}を廃棄カウントへ追加しましたが、保存できませんでした（再読み込みすると失われます）`,
            );
        } else if (result.status === 'exists') {
            notify(`${displayLabel}は廃棄カウントに登録済みです`);
        } else if (result.status === 'limit') {
            notify(
                `登録できる装備項目は最大${LIMITS.MEMO_ENTRIES_MAX}件までです`,
            );
        }
    };

    const handleAddMission = () => {
        if (!selectedMissionId) return;
        const result = addMissionToMemo(memo.id, selectedMissionId);
        if (result.status === 'added') {
            setSelectedMissionId('');
            const extra =
                result.addedEquipmentCount > 0
                    ? `（名指し装備 ${result.addedEquipmentCount} 件を追加）`
                    : '';
            notify(
                result.saved
                    ? `任務をメモに追加しました${extra}`
                    : `任務を追加しましたが、保存できませんでした${extra}`,
            );
        } else if (result.status === 'exists') {
            notify('この任務はすでにメモへ登録されています');
        } else if (result.status === 'limit') {
            notify(
                `1 つのメモに登録できる任務は最大${LIMITS.MEMO_MISSIONS_MAX}件までです`,
            );
        }
    };

    const applyToSelection = () => {
        const aux = validMemoMissionIds.map((missionId) => ({ missionId }));
        const saved = replaceSelection(null, aux);
        setConfirming(null);
        const missingNote = hasMissingMission
            ? '（削除済み任務は除外しました）'
            : '';
        notify(
            saved
                ? `メモの任務 ${validMemoMissionIds.length} 件を選択中へ反映しました${missingNote}`
                : `選択中へ反映しましたが、保存できませんでした${missingNote}`,
        );
    };

    const handleApplyClick = () => {
        if (validMemoMissionIds.length === 0) return;
        const isSameSelection =
            selectedIds.length === validMemoMissionIds.length &&
            validMemoMissionIds.every((id) => selectedIds.includes(id));
        if (selectedIds.length > 0 && !isSameSelection) {
            setConfirming('apply');
            return;
        }
        applyToSelection();
    };

    const handleRemoveEntry = (
        memoId: string,
        target: { kind: RequirementKind; id: string },
    ) => {
        const saved = removeEntryFromMemo(memoId, target);
        if (!saved) {
            notify(
                '項目を削除しましたが、保存できませんでした（再読み込みすると元に戻ります）',
            );
        }
    };

    const handleDeleteMemo = () => {
        const saved = deleteScrapMemo(memo.id);
        setConfirming(null);
        notify(
            saved
                ? 'メモを削除しました'
                : 'メモを削除しましたが、保存できませんでした（再読み込みすると元に戻ります）',
        );
    };

    return (
        <div className="memo-editor">
            <div className="memo-header">
                <div className="memo-title-area">
                    {editingTitle ? (
                        <form
                            className="memo-title-form"
                            onSubmit={(e) => {
                                e.preventDefault();
                                saveTitle();
                            }}
                        >
                            <input
                                value={titleDraft}
                                aria-label="メモ名"
                                maxLength={LIMITS.MEMO_TITLE_MAX}
                                autoFocus
                                onChange={(e) => setTitleDraft(e.target.value)}
                            />
                            <button
                                className="button primary small"
                                type="submit"
                                disabled={!titleValidation.success}
                            >
                                保存
                            </button>
                            <button
                                className="button small"
                                type="button"
                                onClick={() => {
                                    setTitleDraft(memo.title);
                                    setEditingTitle(false);
                                }}
                            >
                                キャンセル
                            </button>
                            {titleError && (
                                <span className="error">{titleError}</span>
                            )}
                        </form>
                    ) : (
                        <>
                            <h3>{memo.title}</h3>
                            <button
                                className="icon-button"
                                aria-label="メモ名を編集"
                                title="メモ名を編集"
                                onClick={() => setEditingTitle(true)}
                            >
                                <Pencil />
                            </button>
                        </>
                    )}
                </div>
                <div className="memo-toolbar-actions">
                    <button
                        className="button small"
                        disabled={validMemoMissionIds.length === 0}
                        title="このメモの任務をメイン画面の「選択中の任務」へ反映します"
                        onClick={handleApplyClick}
                    >
                        <ArrowRightToLine />
                        選択中へ反映
                    </button>
                    <button
                        className="button small"
                        disabled={memo.entries.length === 0 || allCountsZero}
                        title="このメモのカウントをすべて 0 に戻します"
                        onClick={() => setConfirming('reset')}
                    >
                        <RotateCcw />
                        リセット
                    </button>
                    <button
                        className="icon-button destructive"
                        aria-label="このメモを削除"
                        title="このメモを削除"
                        onClick={() => {
                            if (
                                memo.missionIds.length === 0 &&
                                memo.entries.length === 0
                            ) {
                                handleDeleteMemo();
                                return;
                            }
                            setConfirming('delete');
                        }}
                    >
                        <Trash2 />
                    </button>
                </div>
            </div>

            <div className="memo-panes">
                <section className="memo-pane" aria-label="廃棄カウント">
                    <div className="memo-pane-head spread">
                        <div className="memo-pane-title">
                            <h4>廃棄カウント</h4>
                            <span className="muted tabular-nums">
                                {memo.entries.length} /{' '}
                                {LIMITS.MEMO_ENTRIES_MAX}
                            </span>
                        </div>
                        <select
                            className="memo-sort-select"
                            aria-label="廃棄カウントの並び順"
                            value={memoEntrySort}
                            onChange={(e) =>
                                setMemoEntrySort(
                                    e.target.value as MemoEntrySortOrder,
                                )
                            }
                        >
                            <option value="added">登録順</option>
                            <option value="category">カテゴリ順</option>
                            <option value="countDesc">カウント多い順</option>
                        </select>
                    </div>
                    <form
                        className="memo-add-form"
                        onSubmit={(e) => {
                            e.preventDefault();
                            handleAddEntry();
                        }}
                    >
                        <select
                            aria-label="追加する装備またはカテゴリ"
                            value={selectedEntryKey}
                            disabled={
                                memo.entries.length >= LIMITS.MEMO_ENTRIES_MAX
                            }
                            onChange={(e) =>
                                setSelectedEntryKey(e.target.value)
                            }
                        >
                            <option value="">装備・カテゴリを選択</option>
                            {[...groupedEntryOptions].map(
                                ([group, options]) => (
                                    <optgroup key={group} label={group}>
                                        {options.map((option) => {
                                            const key = encodeRequirementKey(
                                                option.kind,
                                                option.id,
                                            );
                                            const registered =
                                                existingEntryKeys.has(key);
                                            return (
                                                <option
                                                    key={key}
                                                    value={key}
                                                    disabled={registered}
                                                >
                                                    {option.label}
                                                    {registered
                                                        ? '（登録済み）'
                                                        : ''}
                                                </option>
                                            );
                                        })}
                                    </optgroup>
                                ),
                            )}
                        </select>
                        <button
                            className="button small"
                            type="submit"
                            disabled={
                                !selectedEntryKey ||
                                memo.entries.length >= LIMITS.MEMO_ENTRIES_MAX
                            }
                        >
                            <Plus />
                            追加
                        </button>
                    </form>
                    {memo.entries.length === 0 ? (
                        <p className="memo-empty">
                            装備やカテゴリを追加して、廃棄した数を記録できます。廃棄リストのメモボタンからも追加できます。
                        </p>
                    ) : (
                        <ul className="memo-entry-list">
                            {sortedEntries.map((entry) => (
                                <MemoEntryRow
                                    key={encodeRequirementKey(
                                        entry.kind,
                                        entry.id,
                                    )}
                                    memoId={memo.id}
                                    entry={entry}
                                    onUpdateCount={updateMemoEntryCount}
                                    onRemove={handleRemoveEntry}
                                />
                            ))}
                        </ul>
                    )}
                </section>

                <section className="memo-pane" aria-label="対象任務と進捗">
                    <div className="memo-pane-head spread">
                        <div className="memo-pane-title">
                            <h4>対象任務と進捗</h4>
                            <span className="muted tabular-nums">
                                {memo.missionIds.length} /{' '}
                                {LIMITS.MEMO_MISSIONS_MAX}
                            </span>
                        </div>
                        <select
                            className="memo-sort-select"
                            aria-label="対象任務の並び順"
                            value={memoMissionSort}
                            onChange={(e) =>
                                setMemoMissionSort(
                                    e.target.value as MemoMissionSortOrder,
                                )
                            }
                        >
                            <option value="added">登録順</option>
                            <option value="incompleteFirst">
                                未達成を上に
                            </option>
                            <option value="period">周期順</option>
                        </select>
                    </div>
                    <form
                        className="memo-add-form"
                        onSubmit={(e) => {
                            e.preventDefault();
                            handleAddMission();
                        }}
                    >
                        <select
                            aria-label="追加する任務"
                            value={selectedMissionId}
                            disabled={
                                memo.missionIds.length >=
                                LIMITS.MEMO_MISSIONS_MAX
                            }
                            onChange={(e) =>
                                setSelectedMissionId(e.target.value)
                            }
                        >
                            <option value="">任務を選択</option>
                            {[...groupedMissions].map(([period, list]) => (
                                <optgroup
                                    key={period}
                                    label={getPeriodLabel(
                                        period as (typeof PERIOD_ORDER)[number],
                                    )}
                                >
                                    {list.map((mission) => {
                                        const added = memo.missionIds.includes(
                                            mission.id,
                                        );
                                        return (
                                            <option
                                                key={mission.id}
                                                value={mission.id}
                                                disabled={added}
                                            >
                                                {mission.name}
                                                {added ? '（登録済み）' : ''}
                                            </option>
                                        );
                                    })}
                                </optgroup>
                            ))}
                        </select>
                        <button
                            className="button small"
                            type="submit"
                            disabled={
                                !selectedMissionId ||
                                memo.missionIds.length >=
                                    LIMITS.MEMO_MISSIONS_MAX
                            }
                        >
                            <Plus />
                            追加
                        </button>
                    </form>
                    {memo.missionIds.length === 0 ? (
                        <p className="memo-empty">
                            任務を追加すると、廃棄カウントに応じた進捗バーを表示します。名指し指定された装備は自動でカウント欄に追加されます。
                        </p>
                    ) : (
                        <div className="memo-mission-list">
                            {sortedMissionIds.map((missionId) => (
                                <MemoMissionProgressCard
                                    key={missionId}
                                    missionId={missionId}
                                    progress={progressMap.get(missionId)}
                                    existingEntryKeys={existingEntryKeys}
                                    onAddEntry={handleAddEntryFromMission}
                                    onRemove={() => {
                                        const saved = removeMissionFromMemo(
                                            memo.id,
                                            missionId,
                                        );
                                        if (!saved) {
                                            notify(
                                                '任務を外しましたが、保存できませんでした（再読み込みすると元に戻ります）',
                                            );
                                        }
                                    }}
                                />
                            ))}
                        </div>
                    )}
                </section>
            </div>

            {confirming === 'reset' && (
                <Confirm
                    title="カウントをリセット"
                    action="0 に戻す"
                    message={`「${memo.title}」の廃棄カウントをすべて 0 に戻しますか？項目と対象任務は残ります。`}
                    close={() => setConfirming(null)}
                    accept={() => {
                        const saved = resetMemoCounts(memo.id);
                        setConfirming(null);
                        notify(
                            saved
                                ? 'カウントを 0 に戻しました'
                                : 'カウントをリセットしましたが、保存できませんでした（再読み込みすると元に戻ります）',
                        );
                    }}
                />
            )}
            {confirming === 'delete' && (
                <Confirm
                    title="メモを削除"
                    action="削除する"
                    message={`メモ「${memo.title}」を削除しますか？この操作は取り消せません。`}
                    close={() => setConfirming(null)}
                    accept={handleDeleteMemo}
                />
            )}
            {confirming === 'apply' && (
                <Confirm
                    title="選択中の任務を上書き"
                    action="上書きして反映"
                    message={`現在の選択中の任務（${selectedIds.length}件）を、「${memo.title}」の対象任務（${validMemoMissionIds.length}件）で上書きしますか？`}
                    close={() => setConfirming(null)}
                    accept={applyToSelection}
                />
            )}
        </div>
    );
}

function MemoIndexTabs({
    memos,
    activeMemoId,
    isOpen,
    onSelect,
    onCreate,
}: {
    memos: readonly PersistedScrapMemo[];
    activeMemoId: string | null;
    isOpen: boolean;
    onSelect: (memoId: string) => void;
    onCreate: () => void;
}) {
    const canCreate = memos.length < LIMITS.MEMO_MAX;
    return (
        <div className="memo-tabs" role="tablist" aria-label="メモ一覧">
            {memos.map((memo) => {
                const active = memo.id === activeMemoId;
                return (
                    <button
                        key={memo.id}
                        role="tab"
                        aria-selected={active && isOpen}
                        className={cn(
                            'memo-tab',
                            active && 'is-active',
                            active && isOpen && 'is-open',
                        )}
                        title={memo.title}
                        onClick={() => onSelect(memo.id)}
                    >
                        <span className="memo-tab-title">{memo.title}</span>
                    </button>
                );
            })}
            <button
                className="memo-tab-add"
                disabled={!canCreate}
                title={
                    canCreate
                        ? '新しいメモを作成'
                        : `メモは最大${LIMITS.MEMO_MAX}件までです`
                }
                aria-label="新しいメモを作成"
                onClick={onCreate}
            >
                <Plus />
                <span>新規</span>
            </button>
        </div>
    );
}

/** PC 幅向けの画面下部固定メモドック（`1000px` 以下では CSS で非表示）。`activeMemoId` が無効・削除済みの場合は先頭メモまたは `null` へ正規化する。 */
export function MemoDock({ notify }: { notify: Notify }) {
    const scrapMemos = useStore((s) => s.scrapMemos);
    const activeMemoId = useStore((s) => s.activeMemoId);
    const memoDrawerOpen = useStore((s) => s.memoDrawerOpen);
    const setActiveMemoId = useStore((s) => s.setActiveMemoId);
    const setMemoDrawerOpen = useStore((s) => s.setMemoDrawerOpen);
    const createScrapMemo = useStore((s) => s.createScrapMemo);
    const [editingTitle, setEditingTitle] = useState(false);

    const activeMemo = resolveActiveMemo(scrapMemos, activeMemoId);

    useEffect(() => {
        if (activeMemo && activeMemo.id !== activeMemoId) {
            setActiveMemoId(activeMemo.id);
        } else if (!activeMemo && activeMemoId !== null) {
            setActiveMemoId(null);
        }
    }, [activeMemo, activeMemoId, setActiveMemoId]);

    useEffect(() => {
        if (!memoDrawerOpen) return;
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return;
            // 確認モーダル等の <dialog> が開いている間は、背面のメモドックまで Escape で同時に閉じないよう dialog 側の処理に委ねる
            if (document.querySelector('dialog[open]')) return;
            if (editingTitle) {
                setEditingTitle(false);
                return;
            }
            setMemoDrawerOpen(false);
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [memoDrawerOpen, editingTitle, setMemoDrawerOpen]);

    const handleCreate = () => {
        const result = createScrapMemo();
        if (!result.memo) {
            notify(`メモは最大${LIMITS.MEMO_MAX}件までです`);
            return;
        }
        setActiveMemoId(result.memo.id);
        setMemoDrawerOpen(true);
        notify(
            result.saved
                ? `「${result.memo.title}」を作成しました`
                : `「${result.memo.title}」を作成しましたが、保存できませんでした（再読み込みすると失われます）`,
        );
    };

    return (
        <section
            className={cn('memo-dock', memoDrawerOpen && 'open')}
            aria-label="廃棄メモ"
        >
            <div className="memo-index-bar">
                <button
                    className="memo-dock-label"
                    aria-expanded={memoDrawerOpen}
                    onClick={() => setMemoDrawerOpen(!memoDrawerOpen)}
                >
                    <NotebookPen />
                    <span>メモ</span>
                    <span className="memo-count tabular-nums">
                        {scrapMemos.length}
                    </span>
                </button>
                <MemoIndexTabs
                    memos={scrapMemos}
                    activeMemoId={activeMemo?.id ?? null}
                    isOpen={memoDrawerOpen}
                    onSelect={(memoId) => {
                        setActiveMemoId(memoId);
                        setMemoDrawerOpen(true);
                    }}
                    onCreate={handleCreate}
                />
                <button
                    className="memo-toggle"
                    aria-expanded={memoDrawerOpen}
                    onClick={() => setMemoDrawerOpen(!memoDrawerOpen)}
                >
                    <span>{memoDrawerOpen ? '閉じる' : '開く'}</span>
                    {memoDrawerOpen ? <ChevronDown /> : <ChevronUp />}
                </button>
            </div>
            {memoDrawerOpen && (
                <div className="memo-body">
                    {activeMemo ? (
                        <MemoEditorContent
                            memo={activeMemo}
                            notify={notify}
                            editingTitle={editingTitle}
                            setEditingTitle={setEditingTitle}
                        />
                    ) : (
                        <div className="memo-empty-dock">
                            <p className="muted">
                                メモはまだありません。任務ごとの廃棄進捗を記録できます。
                            </p>
                            <button
                                className="button primary small"
                                onClick={handleCreate}
                            >
                                <Plus />
                                最初のメモを作成
                            </button>
                        </div>
                    )}
                </div>
            )}
        </section>
    );
}

/** モバイル幅向けの廃棄メモモーダル。`MemoDock` と異なり、操作通知のトーストをモーダル内部に描画する。 */
export function MemoModal({ close }: { close: () => void }) {
    const scrapMemos = useStore((s) => s.scrapMemos);
    const activeMemoId = useStore((s) => s.activeMemoId);
    const setActiveMemoId = useStore((s) => s.setActiveMemoId);
    const createScrapMemo = useStore((s) => s.createScrapMemo);
    const [editingTitle, setEditingTitle] = useState(false);
    const { toastMessage, showToast } = useToast();

    const activeMemo = resolveActiveMemo(scrapMemos, activeMemoId);

    const handleCreate = () => {
        const result = createScrapMemo();
        if (!result.memo) {
            showToast(`メモは最大${LIMITS.MEMO_MAX}件までです`);
            return;
        }
        setActiveMemoId(result.memo.id);
        showToast(
            result.saved
                ? `「${result.memo.title}」を作成しました`
                : `「${result.memo.title}」を作成しましたが、保存できませんでした（再読み込みすると失われます）`,
        );
    };

    return (
        <Modal title="廃棄メモ" close={close} wide>
            <div className="memo-modal-tabs">
                <MemoIndexTabs
                    memos={scrapMemos}
                    activeMemoId={activeMemo?.id ?? null}
                    isOpen
                    onSelect={(memoId) => setActiveMemoId(memoId)}
                    onCreate={handleCreate}
                />
            </div>
            {activeMemo ? (
                <MemoEditorContent
                    memo={activeMemo}
                    notify={showToast}
                    editingTitle={editingTitle}
                    setEditingTitle={setEditingTitle}
                />
            ) : (
                <div className="memo-empty-dock">
                    <p className="muted">
                        メモはまだありません。任務ごとの廃棄進捗を記録できます。
                    </p>
                    <button
                        className="button primary small"
                        onClick={handleCreate}
                    >
                        <Plus />
                        最初のメモを作成
                    </button>
                </div>
            )}
            {/* HTML の <dialog>.showModal() はトップレイヤーに描画され、z-index を問わず App 側の .toast を覆うため、モーダル内に専用のトーストを描画する */}
            <div
                className="toast-region"
                role="status"
                aria-live="polite"
                aria-atomic="true"
            >
                {toastMessage && <div className="toast">{toastMessage}</div>}
            </div>
        </Modal>
    );
}
