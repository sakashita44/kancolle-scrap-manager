import { useState } from 'react';
import { ArrowDown, ArrowUp, Pencil, Plus, Trash2, X } from 'lucide-react';
import {
    analyzeCategoryDeletionImpact,
    analyzeMemoDeletionImpact,
} from '../domain';
import { useMissionForm, useToast } from '../hooks';
import {
    categoryFormSchema,
    equipmentFormSchema,
    missionFormSchema,
    LIMITS,
    PERIOD_ORDER,
    SOURCE,
    type Category,
    type Equipment,
    type Mission,
    type PersistedMission,
} from '../schema';
import {
    selectAllCategories,
    selectAllEquipments,
    selectAllMissions,
    selectGetCategoryName,
    selectRequirementOptions,
    useStore,
} from '../store';
import {
    buildCategoryDeletionMessage,
    encodeRequirementKey,
    getPeriodLabel,
} from '../utils';
import { Confirm, Modal, PeriodLabel, Warnings, type Notify } from './Common';
import { Requirements } from './MissionList';

function isMissionModified(
    initial: Mission,
    current: PersistedMission,
): boolean {
    if (initial.name !== current.name || initial.period !== current.period) {
        return true;
    }
    if (initial.reqs.length !== current.reqs.length) return true;
    return initial.reqs.some((req, index) => {
        const next = current.reqs[index];
        return (
            req.kind !== next.kind ||
            req.id !== next.id ||
            req.count !== next.count
        );
    });
}

/**
 * 自作任務の追加・編集モーダル。
 * `mission` が `null` のときは新規追加、非 `null` のときは編集として動作する。
 * 編集時は `mission` に編集開始時のスナップショットを渡すこと（ストアの最新値をそのまま渡すと競合検知が働かない）。
 * 編集中に別タブ同期などで対象任務が `userMissions` から削除された場合、または名前・周期・`reqs`（順序含む）が更新された場合は保存を無効化して警告を表示する。
 */
export function MissionEditor({
    mission,
    close,
    notify,
}: {
    mission: Mission | null;
    close: () => void;
    notify: Notify;
}) {
    const save = useStore((s) => s.saveMission);
    const options = useStore(selectRequirementOptions);
    const current = useStore((s) =>
        s.userMissions.find((m) => m.id === mission?.id),
    );
    const disappeared = mission && !current;
    const externallyModified = Boolean(
        mission && current && isMissionModified(mission, current),
    );
    const form = useMissionForm({
        editingMission: mission,
        onSave: (values, id) => {
            const saved = save({ ...values, name: values.name.trim() }, id);
            if (saved) {
                notify(id ? '任務を更新しました' : '任務を追加しました');
            } else {
                notify(
                    id
                        ? '任務を更新しましたが、保存できませんでした（再読み込みすると元に戻ります）'
                        : '任務を追加しましたが、保存できませんでした（再読み込みすると失われます）',
                );
            }
            close();
        },
    });
    const { register, watchedValues, errors, fields, groupedOptions } = form;
    const missing = watchedValues.reqs.map(
        (req) => !options.some((o) => o.kind === req.kind && o.id === req.id),
    );
    const valid =
        !disappeared &&
        !externallyModified &&
        form.isFormValid &&
        missionFormSchema.safeParse(watchedValues).success &&
        !missing.some(Boolean);
    const nameError =
        form.nameError ||
        (watchedValues.name && !watchedValues.name.trim()
            ? '任務名を入力してください'
            : '');
    return (
        <Modal
            title={mission ? '自作任務を編集' : '自作任務を追加'}
            wide
            close={close}
        >
            <form
                noValidate
                onSubmit={(e) => {
                    if (!valid) {
                        e.preventDefault();
                        return;
                    }
                    void form.handleSubmit(form.onFormSubmit)(e);
                }}
            >
                {disappeared && (
                    <Warnings
                        messages={[
                            '別のタブでこの任務が削除されました。保存できないため、閉じて一覧を確認してください。',
                        ]}
                    />
                )}
                {externallyModified && (
                    <Warnings
                        messages={[
                            '別のタブでこの任務が更新されました。上書きを防ぐため保存できません。閉じて最新の状態から編集し直してください。',
                        ]}
                    />
                )}
                <div className="form-pair">
                    <label className="field">
                        任務名
                        <input
                            {...register('name')}
                            placeholder="任務名を入力"
                            aria-invalid={!!nameError}
                        />
                        {nameError && (
                            <span className="error">{nameError}</span>
                        )}
                    </label>
                    <label className="field">
                        周期
                        <select {...register('period')}>
                            {PERIOD_ORDER.map((p) => (
                                <option key={p} value={p}>
                                    {getPeriodLabel(p)}
                                </option>
                            ))}
                        </select>
                        {errors.period && (
                            <span className="error">
                                {errors.period.message}
                            </span>
                        )}
                    </label>
                </div>
                <fieldset className="mt-5">
                    <legend className="font-bold mb-2">廃棄装備と必要数</legend>
                    {fields.map((field, i) => {
                        const req = watchedValues.reqs[i] ?? field;
                        const error = errors.reqs?.[i];
                        return (
                            <div className="req-row" key={field.fieldId}>
                                <div>
                                    <select
                                        aria-label={'廃棄装備 ' + (i + 1)}
                                        value={encodeRequirementKey(
                                            req.kind,
                                            req.id,
                                        )}
                                        onChange={(e) =>
                                            form.handleRequirementChange(
                                                i,
                                                e.target.value,
                                            )
                                        }
                                    >
                                        {missing[i] && (
                                            <option
                                                value={encodeRequirementKey(
                                                    req.kind,
                                                    req.id,
                                                )}
                                                disabled
                                            >
                                                削除済み
                                            </option>
                                        )}
                                        {[...groupedOptions].map(
                                            ([group, entries]) => (
                                                <optgroup
                                                    key={group}
                                                    label={group}
                                                >
                                                    {entries.map((o) => (
                                                        <option
                                                            key={o.id}
                                                            value={encodeRequirementKey(
                                                                o.kind,
                                                                o.id,
                                                            )}
                                                        >
                                                            {o.label}
                                                        </option>
                                                    ))}
                                                </optgroup>
                                            ),
                                        )}
                                    </select>
                                    {missing[i] && (
                                        <span className="error">
                                            装備を選び直してください
                                        </span>
                                    )}
                                    {error?.id && (
                                        <span className="error">
                                            {error.id.message}
                                        </span>
                                    )}
                                </div>
                                <div>
                                    <input
                                        type="number"
                                        inputMode="numeric"
                                        aria-label={'必要数 ' + (i + 1)}
                                        min={LIMITS.REQUIREMENT_COUNT_MIN}
                                        max={LIMITS.REQUIREMENT_COUNT_MAX}
                                        {...register(`reqs.${i}.count`, {
                                            valueAsNumber: true,
                                        })}
                                    />
                                    {error?.count && (
                                        <span className="error">
                                            {error.count.message}
                                        </span>
                                    )}
                                </div>
                                <button
                                    className="icon-button"
                                    type="button"
                                    aria-label={
                                        '廃棄装備 ' + (i + 1) + 'を削除'
                                    }
                                    disabled={fields.length === 1}
                                    onClick={() => form.removeReq(i)}
                                >
                                    <X />
                                </button>
                            </div>
                        );
                    })}
                    {form.reqsError && (
                        <p className="error">{form.reqsError}</p>
                    )}
                    <button
                        className="text-button mt-2"
                        type="button"
                        onClick={form.addReq}
                        disabled={
                            fields.length >= LIMITS.REQUIREMENTS_PER_MISSION_MAX
                        }
                    >
                        <Plus />
                        廃棄装備を追加
                    </button>
                </fieldset>
                <div className="form-actions">
                    <button className="button" type="button" onClick={close}>
                        キャンセル
                    </button>
                    <button className="button primary" disabled={!valid}>
                        保存
                    </button>
                </div>
            </form>
        </Modal>
    );
}

function ItemForm({
    equipment,
    notify,
}: {
    equipment: boolean;
    notify: Notify;
}) {
    const [name, setName] = useState('');
    const [categoryId, setCategoryId] = useState('');
    const [touched, setTouched] = useState(false);
    const [picked, setPicked] = useState(false);
    const categories = useStore(selectAllCategories);
    const equipments = useStore(selectAllEquipments);
    const addUserCategory = useStore((s) => s.addUserCategory);
    const addUserEquipment = useStore((s) => s.addUserEquipment);
    const label = equipment ? '装備' : 'カテゴリ';
    const trimmed = name.trim();
    const schema = equipment ? equipmentFormSchema : categoryFormSchema;
    const result = schema.safeParse({ name: trimmed, categoryId });
    const duplicate = (equipment ? equipments : categories).some(
        (item) => item.name === trimmed,
    );
    const nameError = duplicate
        ? '同じ名前がすでに登録されています'
        : result.error?.issues.find((issue) => issue.path[0] === 'name')
              ?.message;
    const invalidCategory =
        equipment && !categories.some((c) => c.id === categoryId);
    const valid = result.success && !duplicate && !invalidCategory;
    return (
        <form
            className="item-form"
            onSubmit={(e) => {
                e.preventDefault();
                if (!valid) return;
                const saved = equipment
                    ? addUserEquipment(trimmed, categoryId)
                    : addUserCategory(trimmed);
                setTouched(false);
                setName('');
                notify(
                    saved
                        ? label + 'を追加しました'
                        : label +
                              'を追加しましたが、保存できませんでした（再読み込みすると失われます）',
                );
            }}
        >
            <label className="field">
                {label}名
                <input
                    value={name}
                    onChange={(e) => {
                        setTouched(true);
                        setName(e.target.value);
                    }}
                    onBlur={() => setTouched(true)}
                    placeholder={label + '名を入力'}
                />
                {touched && nameError && (
                    <span className="error">{nameError}</span>
                )}
            </label>
            {equipment && (
                <label className="field">
                    カテゴリ
                    <select
                        value={invalidCategory ? '' : categoryId}
                        onChange={(e) => {
                            setPicked(true);
                            setCategoryId(e.target.value);
                        }}
                        onBlur={() => setPicked(true)}
                    >
                        <option value="">選択してください</option>
                        {categories.map((c) => (
                            <option key={c.id} value={c.id}>
                                {c.name}
                            </option>
                        ))}
                    </select>
                    {invalidCategory && picked && (
                        <span className="error">
                            カテゴリを選択してください
                        </span>
                    )}
                </label>
            )}
            <button className="button primary" disabled={!valid}>
                <Plus />
                追加
            </button>
        </form>
    );
}

const tabs = ['任務', '装備', 'カテゴリ', '初期化'] as const;
type Tab = (typeof tabs)[number];

export function DataManager({ close }: { close: () => void }) {
    const [tab, setTab] = useState<Tab>('任務');
    const [editor, setEditor] = useState<Mission | null | undefined>();
    const [removing, setRemoving] = useState<string | null>(null);
    const [reset, setReset] = useState(false);
    const { toastMessage, showToast } = useToast();
    const missions = useStore(selectAllMissions);
    const equipments = useStore(selectAllEquipments);
    const categories = useStore(selectAllCategories);
    const clearedMissionIds = useStore((s) => s.clearedMissionIds);
    const scrapMemos = useStore((s) => s.scrapMemos);
    const categoryName = useStore(selectGetCategoryName);
    const swapUserCategoryOrder = useStore((s) => s.swapUserCategoryOrder);
    const swapUserEquipmentOrder = useStore((s) => s.swapUserEquipmentOrder);
    const deleteUserEquipment = useStore((s) => s.deleteUserEquipment);
    const deleteUserMission = useStore((s) => s.deleteUserMission);
    const deleteCategoryWithDependents = useStore(
        (s) => s.deleteCategoryWithDependents,
    );
    const resetAllUserData = useStore((s) => s.resetAllUserData);
    const resetFilters = useStore((s) => s.resetFilters);
    const dataWarnings = useStore((s) => s.dataWarnings);

    const userMissionCount = missions.filter(
        (item) => item.source === SOURCE.USER,
    ).length;
    const userEquipmentCount = equipments.filter(
        (item) => item.source === SOURCE.USER,
    ).length;
    const userCategoryCount = categories.filter(
        (item) => item.source === SOURCE.USER,
    ).length;
    const records: (Mission | Equipment | Category)[] =
        tab === '任務'
            ? missions
            : tab === '装備'
              ? equipments
              : tab === 'カテゴリ'
                ? categories
                : [];
    const items = records.filter((item) => item.source === SOURCE.USER);
    const swap =
        tab === '装備' ? swapUserEquipmentOrder : swapUserCategoryOrder;
    const target = items.find((item) => item.id === removing);

    function formatAffectedMemos(
        memos: readonly { title: string }[],
        notice: string,
    ) {
        if (memos.length === 0) return '';
        return (
            '\n\n影響するメモ:\n' +
            memos.map((m) => `  - ${m.title}`).join('\n') +
            `\n${notice}`
        );
    }

    function deletionMessage(id: string, name: string) {
        const question = tab + '「' + name + '」を削除しますか？';
        if (tab === '任務') {
            const affectedMemos = analyzeMemoDeletionImpact(
                { kind: 'mission', id },
                scrapMemos,
            );
            return (
                question +
                '\nこの任務の選択状態とクリア状況も削除されます。' +
                formatAffectedMemos(
                    affectedMemos,
                    `計${affectedMemos.length}件のメモからもこの任務が外されます（廃棄カウントは残ります）。`,
                )
            );
        }
        const impact = analyzeCategoryDeletionImpact(
            id,
            equipments,
            missions,
            categoryName,
        );
        const ids = new Set(
            tab === '装備' ? [id] : impact.affectedEquipments.map((e) => e.id),
        );
        const linked = missions.filter((m) =>
            m.reqs.some((r) => r.kind === 'equipment' && ids.has(r.id)),
        );
        if (tab === 'カテゴリ') {
            const affectedMemos = analyzeMemoDeletionImpact(
                {
                    kind: 'category',
                    id,
                    affectedEquipmentIds: impact.affectedEquipments.map(
                        (e) => e.id,
                    ),
                },
                scrapMemos,
            );
            return (
                buildCategoryDeletionMessage({
                    ...impact,
                    affectedMissions: [
                        ...new Set([...impact.affectedMissions, ...linked]),
                    ],
                }) +
                formatAffectedMemos(
                    affectedMemos,
                    `計${affectedMemos.length}件のメモでは「削除済みカテゴリ」または「削除済み装備」として表示されます。`,
                )
            );
        }
        const affectedMemos = analyzeMemoDeletionImpact(
            { kind: 'equipment', id },
            scrapMemos,
        );
        return (
            question +
            (linked.length
                ? '\n\nこの装備を参照する任務:\n' +
                  linked.map((m) => `  - ${m.name}`).join('\n') +
                  `\n計${linked.length}件の任務で廃棄装備の再設定が必要です（任務は削除されません）。`
                : '') +
            formatAffectedMemos(
                affectedMemos,
                `計${affectedMemos.length}件のメモでは「削除済み装備」として表示されます。`,
            )
        );
    }

    return (
        <Modal title="データ管理" close={close} wide>
            <div className="manager-tabs">
                {tabs.map((t) => (
                    <button
                        key={t}
                        aria-pressed={t === tab}
                        onClick={() => setTab(t)}
                    >
                        {t}
                    </button>
                ))}
            </div>
            <Warnings messages={dataWarnings} />
            <div role="status" aria-live="polite" aria-atomic="true">
                {toastMessage && <p className="feedback">{toastMessage}</p>}
            </div>
            {tab === '初期化' ? (
                <div className="reset-panel">
                    <h3>ユーザーデータの初期化</h3>
                    <p className="muted">
                        ブラウザに保存されているユーザーデータを初期化します。公式のマスタデータは残ります。この操作は取り消せません。
                    </p>
                    <ul className="reset-targets">
                        <li>自作任務（{userMissionCount}件）</li>
                        <li>自作装備（{userEquipmentCount}件）</li>
                        <li>自作カテゴリ（{userCategoryCount}件）</li>
                        <li>クリア状況（{clearedMissionIds.length}件）</li>
                        <li>廃棄メモ（{scrapMemos.length}件）</li>
                        <li>選択中の任務・絞り込み設定</li>
                    </ul>
                    <div className="reset-panel-actions">
                        <button
                            className="button danger"
                            onClick={() => setReset(true)}
                        >
                            ユーザーデータをすべて初期化
                        </button>
                    </div>
                </div>
            ) : (
                <>
                    <div className="spread mb-4">
                        <h3>
                            自作{tab}（{items.length}件）
                        </h3>
                        {tab === '任務' && (
                            <button
                                className="button primary small"
                                onClick={() => setEditor(null)}
                            >
                                <Plus />
                                任務を追加
                            </button>
                        )}
                    </div>
                    {tab !== '任務' && (
                        <ItemForm
                            key={tab}
                            equipment={tab === '装備'}
                            notify={showToast}
                        />
                    )}
                    {!items.length && (
                        <p className="empty">
                            登録された自作{tab}はありません。
                        </p>
                    )}
                    {items.map((item, i) => (
                        <div className="managed" key={item.id}>
                            <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                    {'reqs' in item && (
                                        <PeriodLabel period={item.period} />
                                    )}
                                    <strong>{item.name}</strong>
                                </div>
                                {'reqs' in item && (
                                    <Requirements mission={item} />
                                )}
                                {'categoryId' in item && (
                                    <p className="muted">
                                        {categoryName(item.categoryId)}
                                    </p>
                                )}
                            </div>
                            {'reqs' in item ? (
                                <button
                                    className="icon-button"
                                    aria-label={item.name + 'を編集'}
                                    title="編集"
                                    onClick={() => setEditor(item)}
                                >
                                    <Pencil />
                                </button>
                            ) : (
                                <>
                                    <button
                                        className="icon-button"
                                        disabled={i === 0}
                                        aria-label={item.name + 'を上へ移動'}
                                        title="上へ移動"
                                        onClick={() =>
                                            swap(item.id, items[i - 1].id)
                                        }
                                    >
                                        <ArrowUp />
                                    </button>
                                    <button
                                        className="icon-button"
                                        disabled={i === items.length - 1}
                                        aria-label={item.name + 'を下へ移動'}
                                        title="下へ移動"
                                        onClick={() =>
                                            swap(item.id, items[i + 1].id)
                                        }
                                    >
                                        <ArrowDown />
                                    </button>
                                </>
                            )}
                            <button
                                className="icon-button destructive"
                                aria-label={item.name + 'を削除'}
                                title="削除"
                                onClick={() => setRemoving(item.id)}
                            >
                                <Trash2 />
                            </button>
                        </div>
                    ))}
                </>
            )}
            {editor !== undefined && (
                <MissionEditor
                    mission={editor}
                    close={() => setEditor(undefined)}
                    notify={showToast}
                />
            )}
            {target && tab !== '初期化' && (
                <Confirm
                    title={tab + 'を削除'}
                    message={deletionMessage(target.id, target.name)}
                    action="削除する"
                    close={() => setRemoving(null)}
                    accept={() => {
                        const saved =
                            tab === '任務'
                                ? deleteUserMission(target.id)
                                : tab === '装備'
                                  ? deleteUserEquipment(target.id)
                                  : deleteCategoryWithDependents(target.id);
                        setRemoving(null);
                        showToast(
                            saved
                                ? tab + 'を削除しました'
                                : tab +
                                      'を削除しましたが、保存できませんでした（再読み込みすると元に戻ります）',
                        );
                    }}
                />
            )}
            {reset && (
                <Confirm
                    title="ユーザーデータをすべて初期化"
                    action="初期化する"
                    message="自作の任務・装備・カテゴリ、すべてのクリア状況、および廃棄メモを削除し、選択状態と絞り込みを解除します。マスタデータは残ります。この操作は取り消せません。"
                    close={() => setReset(false)}
                    accept={() => {
                        const saved = resetAllUserData();
                        resetFilters();
                        setReset(false);
                        showToast(
                            saved
                                ? 'ユーザーデータを初期化しました'
                                : 'ユーザーデータを初期化しましたが、保存できませんでした（再読み込みすると元に戻ります）',
                        );
                    }}
                />
            )}
        </Modal>
    );
}
