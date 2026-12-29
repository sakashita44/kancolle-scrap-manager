import { Fragment, useEffect, useMemo, useState } from 'react';
import { ArrowUp, Check, ChevronDown, Search, X } from 'lucide-react';
import { useToast } from '../hooks';
import {
    collectSelectedRequirementTargets,
    isRequirementOverlapping,
    matchesCategoryFilter,
    type SelectedRequirementTargets,
} from '../domain';
import {
    LIMITS,
    PERIOD_ORDER,
    SOURCE,
    type Mission,
    type Period,
} from '../schema';
import {
    selectAllCategories,
    selectAllMissions,
    selectAllSelectedIds,
    selectClearedMissionIdSet,
    selectRequirementLookup,
    useStore,
} from '../store';
import {
    cn,
    formatRequirementWithCount,
    getPeriodLabel,
    getRequirementDisplayName,
} from '../utils';
import { Modal, PeriodLabel, type Notify } from './Common';
import { EquipmentMark } from './EquipmentMark';

function toggled(values: Set<string>, id: string) {
    const next = new Set(values);
    if (!next.delete(id)) next.add(id);
    return next;
}

function PeriodReset({ close }: { close: () => void }) {
    const missions = useStore(selectAllMissions);
    const cleared = useStore(selectClearedMissionIdSet);
    const reset = useStore((s) => s.resetClearedByPeriod);
    const [confirming, setConfirming] = useState<Period | null>(null);
    const { toastMessage, showToast } = useToast();

    const stats = useMemo(
        () =>
            PERIOD_ORDER.map((period) => {
                const list = missions.filter((m) => m.period === period);
                return {
                    period,
                    total: list.length,
                    clearedCount: list.filter((m) => cleared.has(m.id)).length,
                };
            }),
        [missions, cleared],
    );

    return (
        <Modal
            title="クリア状況をリセット"
            close={close}
            anchor="top"
            toastMessage={toastMessage}
        >
            <p className="muted mb-4">
                周期ごとにクリア済みの任務を未クリアにします。選択中の任務はそのまま残ります。
            </p>
            <ul className="reset-list">
                {stats.map(({ period, total, clearedCount }) => (
                    <li key={period} className="reset-row">
                        {confirming === period ? (
                            <div className="reset-confirm">
                                <p>
                                    <PeriodLabel period={period} />{' '}
                                    <span>
                                        のクリア済み {clearedCount}{' '}
                                        件を未クリアにしますか？
                                    </span>
                                </p>
                                <div className="reset-confirm-actions">
                                    <button
                                        className="button small"
                                        onClick={() => setConfirming(null)}
                                    >
                                        キャンセル
                                    </button>
                                    <button
                                        className="button danger small"
                                        onClick={() => {
                                            const saved = reset(period);
                                            setConfirming(null);
                                            showToast(
                                                saved
                                                    ? `${getPeriodLabel(period)}の${clearedCount}件を未クリアにしました`
                                                    : `${getPeriodLabel(period)}の${clearedCount}件を未クリアにしましたが、保存できませんでした（再読み込みすると元に戻ります）`,
                                            );
                                        }}
                                    >
                                        未クリアにする
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <div className="spread">
                                <div className="flex items-center gap-3 min-w-0">
                                    <PeriodLabel period={period} />
                                    <span className="muted tabular-nums">
                                        クリア済み{' '}
                                        <strong>{clearedCount}</strong> /{' '}
                                        {total} 件
                                    </span>
                                </div>
                                <button
                                    className="button small"
                                    disabled={clearedCount === 0}
                                    onClick={() => setConfirming(period)}
                                >
                                    リセット
                                </button>
                            </div>
                        )}
                    </li>
                ))}
            </ul>
        </Modal>
    );
}

function CategoryPicker({ close }: { close: () => void }) {
    const categories = useStore(selectAllCategories);
    const current = useStore((s) => s.filterCategories);
    const setCategories = useStore((s) => s.setFilterCategories);
    const [draft, setDraft] = useState(current);
    return (
        <Modal title="装備カテゴリで絞り込み" close={close} wide>
            <div className="spread mb-3">
                <span className="muted">いずれかに該当する任務を表示</span>
                <button
                    className="text-button"
                    onClick={() => setDraft(new Set())}
                >
                    すべて解除
                </button>
            </div>
            <div className="category-grid">
                {categories.map((c) => (
                    <label key={c.id}>
                        <input
                            type="checkbox"
                            checked={draft.has(c.id)}
                            onChange={() => setDraft(toggled(draft, c.id))}
                        />
                        {c.name}
                    </label>
                ))}
            </div>
            <div className="form-actions">
                <button className="button" onClick={close}>
                    キャンセル
                </button>
                <button
                    className="button primary"
                    onClick={() => {
                        setCategories(draft);
                        close();
                    }}
                >
                    {draft.size
                        ? draft.size + '件を適用'
                        : 'カテゴリ指定を解除'}
                </button>
            </div>
        </Modal>
    );
}

/**
 * 任務の要求装備一覧をアイコン付きで描画する。
 * `overlapTargets` を渡した場合のみ、`isRequirementOverlapping` が `true` の要求へ `overlap` クラスを付与して強調する。
 */
export function Requirements({
    mission,
    overlapTargets,
}: {
    mission: Mission;
    overlapTargets?: SelectedRequirementTargets | null;
}) {
    const lookup = useStore(selectRequirementLookup);
    return (
        <span className="requirements">
            {mission.reqs.map((req, index) => {
                const category =
                    req.kind === 'equipment'
                        ? lookup.equipments.get(req.id)?.categoryId
                        : req.id;
                const displayName = getRequirementDisplayName(req, lookup);
                const label = formatRequirementWithCount(req, lookup);
                const overlaps = overlapTargets
                    ? isRequirementOverlapping(req, overlapTargets, lookup)
                    : false;
                return (
                    <Fragment key={req.kind + req.id}>
                        {index > 0 && (
                            <span className="req-sep" aria-hidden="true">
                                /
                            </span>
                        )}
                        <span
                            className={cn('requirement', overlaps && 'overlap')}
                        >
                            <EquipmentMark
                                category={category ?? ''}
                                name={displayName}
                            />
                            <span>{label}</span>
                        </span>
                    </Fragment>
                );
            })}
        </span>
    );
}

const normalize = (s: string) => s.normalize('NFKC').toLowerCase();

export function MissionList({ notify }: { notify: Notify }) {
    const [dialog, setDialog] = useState<'categories' | 'reset' | null>(null);
    const [showTop, setShowTop] = useState(false);

    useEffect(() => {
        const handleScroll = () => setShowTop(window.scrollY > 300);
        handleScroll();
        window.addEventListener('scroll', handleScroll, { passive: true });
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    const missions = useStore(selectAllMissions);
    const lookup = useStore(selectRequirementLookup);
    const selected = useStore(selectAllSelectedIds);
    const baseMission = useStore((s) => s.baseMission);
    const auxiliaryMissions = useStore((s) => s.auxiliaryMissions);
    const cleared = useStore(selectClearedMissionIdSet);
    const filterText = useStore((s) => s.filterText);
    const filterPeriods = useStore((s) => s.filterPeriods);
    const filterCategories = useStore((s) => s.filterCategories);
    const hideCleared = useStore((s) => s.hideCleared);
    const setFilterText = useStore((s) => s.setFilterText);
    const setFilterPeriods = useStore((s) => s.setFilterPeriods);
    const setFilterCategories = useStore((s) => s.setFilterCategories);
    const setHideCleared = useStore((s) => s.setHideCleared);
    const resetFilters = useStore((s) => s.resetFilters);
    const toggleMission = useStore((s) => s.toggleMission);
    const toggleMissionCleared = useStore((s) => s.toggleMissionCleared);
    const categories = useStore(selectAllCategories);
    const ready = useStore((s) => s.selectionInitialized);

    // initData() 完了前は userCategories が lookup に未反映のため、初期化完了（ready）を待ってから削除済みカテゴリを除外する
    useEffect(() => {
        if (!ready || !filterCategories.size) return;
        const existing = new Set(
            [...filterCategories].filter((id) => lookup.categories.has(id)),
        );
        if (existing.size !== filterCategories.size)
            setFilterCategories(existing);
    }, [ready, filterCategories, lookup, setFilterCategories]);

    const overlapTargets = useMemo(() => {
        if (selected.length === 0) return null;
        return collectSelectedRequirementTargets(
            { baseMission, auxiliaryMissions },
            missions,
            lookup,
        );
    }, [selected.length, baseMission, auxiliaryMissions, missions, lookup]);

    const full = selected.length >= LIMITS.SELECTED_MISSIONS_MAX;
    const hasActiveFilter = Boolean(
        filterText || filterCategories.size > 0 || filterPeriods.size > 0,
    );
    const words = normalize(filterText).trim().split(/\s+/).filter(Boolean);
    const searches = words.map((word) => ({
        word,
        ids: new Set(
            categories
                .filter((c) => normalize(c.name).includes(word))
                .map((c) => c.id),
        ),
    }));
    const visible = missions.filter((m) => {
        if (hideCleared && cleared.has(m.id)) return false;
        if (filterPeriods.size && !filterPeriods.has(m.period)) return false;
        if (
            filterCategories.size &&
            !matchesCategoryFilter(m.reqs, filterCategories, lookup)
        )
            return false;
        return searches.every(
            ({ word, ids }) =>
                normalize(m.name).includes(word) ||
                m.reqs.some((req) =>
                    normalize(formatRequirementWithCount(req, lookup)).includes(
                        word,
                    ),
                ) ||
                matchesCategoryFilter(m.reqs, ids, lookup),
        );
    });
    const close = () => setDialog(null);

    return (
        <section className="catalog" aria-label="任務一覧">
            <div className="catalog-controls">
                <div className="spread list-title">
                    <h2>
                        任務一覧{' '}
                        <span className="count" aria-live="polite">
                            {visible.length} 件
                        </span>
                    </h2>
                    <button
                        className="subtle reset-button"
                        aria-label="クリア状況をリセット"
                        title="クリア状況をリセット"
                        onClick={() => setDialog('reset')}
                    >
                        クリア状況をリセット
                    </button>
                </div>
                <div className="toolbar">
                    <div className="search">
                        <Search />
                        <input
                            type="search"
                            aria-label="任務名・装備名・カテゴリで検索"
                            placeholder="任務名・装備名・カテゴリで検索"
                            value={filterText}
                            onChange={(e) => setFilterText(e.target.value)}
                        />
                    </div>
                    <button
                        className={cn(
                            'button filter-button',
                            !!filterCategories.size && 'active',
                        )}
                        onClick={() => setDialog('categories')}
                    >
                        装備カテゴリ
                        {filterCategories.size > 0 &&
                            ' (' + filterCategories.size + ')'}
                        <ChevronDown />
                    </button>
                    {/* 絞り込みの適用・解除で .search の幅や折り返しが変わらないよう、未適用時も非表示にせず disabled で常設する */}
                    <button
                        className="button filter-clear"
                        disabled={!hasActiveFilter}
                        title="検索・絞り込みを解除"
                        aria-label="検索・絞り込みを解除"
                        onClick={resetFilters}
                    >
                        <X />
                        <span>解除</span>
                    </button>
                    <label className="toggle">
                        <input
                            type="checkbox"
                            role="switch"
                            checked={hideCleared}
                            onChange={(e) => setHideCleared(e.target.checked)}
                        />
                        <span />
                        クリア済みを隠す
                    </label>
                </div>
            </div>
            <div className="list-panel">
                <div
                    className="periods"
                    role="group"
                    aria-label="周期で絞り込み（複数選択可）"
                >
                    <button
                        aria-pressed={!filterPeriods.size}
                        onClick={() => setFilterPeriods(new Set())}
                    >
                        すべて
                    </button>
                    {PERIOD_ORDER.map((period) => (
                        <button
                            key={period}
                            aria-pressed={filterPeriods.has(period)}
                            onClick={() =>
                                setFilterPeriods(toggled(filterPeriods, period))
                            }
                        >
                            {getPeriodLabel(period)}
                        </button>
                    ))}
                </div>
                {/* カテゴリ絞り込みチップの増減で .catalog-controls や .periods の位置が上下にずれないよう、.periods の直下に配置する */}
                {filterCategories.size > 0 && (
                    <div className="active-categories">
                        {[...filterCategories].map((id) => (
                            <button
                                key={id}
                                onClick={() =>
                                    setFilterCategories(
                                        toggled(filterCategories, id),
                                    )
                                }
                            >
                                {lookup.categories.get(id)?.name ??
                                    '削除済みカテゴリ'}
                                <X />
                            </button>
                        ))}
                    </div>
                )}
                <div className="row-head">
                    <span>選択</span>
                    <span>周期</span>
                    <span>任務名 / 廃棄装備</span>
                    <span>クリア</span>
                </div>
                {full && (
                    <p className="limit" role="status">
                        選択上限の{LIMITS.SELECTED_MISSIONS_MAX}
                        件に達しています。追加するには選択中の任務を解除してください。
                    </p>
                )}
                <ul>
                    {visible.map((m) => {
                        const checked = selected.includes(m.id);
                        const done = cleared.has(m.id);
                        const clearLabel =
                            m.name +
                            (done ? 'を未クリアにする' : 'をクリア済みにする');
                        return (
                            <li
                                key={m.id}
                                className={cn(
                                    'mission',
                                    checked && 'selected',
                                    done && 'cleared',
                                )}
                            >
                                <label className="mission-select">
                                    <input
                                        type="checkbox"
                                        checked={checked}
                                        disabled={!checked && full}
                                        aria-label={m.name + 'を選択'}
                                        onChange={() => toggleMission(m.id)}
                                    />
                                    <span className="check-box">
                                        <Check />
                                    </span>
                                    <PeriodLabel period={m.period} />
                                    <span className="mission-body">
                                        <span className="mission-name">
                                            <span className="mission-title-text">
                                                {m.name}
                                            </span>
                                            {m.source === SOURCE.USER && (
                                                <small className="tag-user">
                                                    自作
                                                </small>
                                            )}
                                            {done && (
                                                <small className="tag-cleared">
                                                    クリア済み
                                                </small>
                                            )}
                                        </span>
                                        <Requirements
                                            mission={m}
                                            overlapTargets={
                                                !checked ? overlapTargets : null
                                            }
                                        />
                                    </span>
                                </label>
                                <button
                                    className={cn('complete', done && 'done')}
                                    aria-label={clearLabel}
                                    title={clearLabel}
                                    aria-pressed={done}
                                    onClick={() => {
                                        const saved = toggleMissionCleared(
                                            m.id,
                                        );
                                        notify(
                                            saved
                                                ? done
                                                    ? '未クリアにしました'
                                                    : 'クリア済みにしました'
                                                : done
                                                  ? '未クリアにしましたが、保存できませんでした（再読み込みすると元に戻ります）'
                                                  : 'クリア済みにしましたが、保存できませんでした（再読み込みすると元に戻ります）',
                                        );
                                    }}
                                >
                                    {done && <Check />}
                                    <span>
                                        {done
                                            ? 'クリア済み'
                                            : 'クリア済みにする'}
                                    </span>
                                </button>
                            </li>
                        );
                    })}
                </ul>
                {!visible.length && (
                    <div className="empty">
                        <p>条件に合う任務がありません。</p>
                        <button
                            className="text-button mt-2"
                            onClick={() => {
                                resetFilters();
                                setHideCleared(false);
                            }}
                        >
                            すべての任務を表示
                        </button>
                    </div>
                )}
            </div>
            {showTop && (
                <button
                    className="back-to-top"
                    aria-label="ページ上部へ戻る"
                    onClick={() => {
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                >
                    <ArrowUp />
                    <span>トップへ</span>
                </button>
            )}
            {dialog === 'categories' && <CategoryPicker close={close} />}
            {dialog === 'reset' && <PeriodReset close={close} />}
        </section>
    );
}
