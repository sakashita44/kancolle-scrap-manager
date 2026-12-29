import { describe, expect, it } from 'vitest';
import type {
    Category,
    Equipment,
    MemoEntry,
    Mission,
    PersistedScrapMemo,
    RequirementCategoryGroup,
} from '../../schema';
import type { RequirementLookup } from '../scrapCalculation';
import {
    analyzeMemoDeletionImpact,
    calculateMemoMissionProgress,
    collectNamedEquipmentIdsFromMissions,
    getNextDefaultMemoTitle,
    mergeNamedEquipmentEntries,
    sortMemoEntries,
    sortMemoMissionIds,
    type MemoMissionProgress,
} from '../scrapMemo';

const categories: Category[] = [
    { id: 'c_small_radar', name: '小型電探', order: 1, source: 'master' },
    { id: 'c_large_radar', name: '大型電探', order: 2, source: 'master' },
    { id: 'c_gun', name: '小口径主砲', order: 3, source: 'master' },
];

const equipments: Equipment[] = [
    {
        id: 'eq_radar_22',
        name: '22号対水上電探',
        categoryId: 'c_small_radar',
        order: 1,
        source: 'master',
    },
    {
        id: 'eq_radar_13',
        name: '13号対空電探',
        categoryId: 'c_small_radar',
        order: 2,
        source: 'master',
    },
    {
        id: 'eq_radar_21',
        name: '21号対空電探',
        categoryId: 'c_large_radar',
        order: 3,
        source: 'master',
    },
    {
        id: 'eq_gun_127',
        name: '12.7cm連装砲',
        categoryId: 'c_gun',
        order: 4,
        source: 'master',
    },
];

const groups: RequirementCategoryGroup[] = [
    {
        id: 'rcg_radar',
        name: '電探系装備',
        categoryIds: ['c_small_radar', 'c_large_radar'],
        order: 1,
        source: 'master',
    },
    {
        id: 'rcg_other',
        name: 'その他系装備',
        categoryIds: ['c_gun'],
        order: 2,
        source: 'master',
    },
];

function createLookup(
    overrides?: Partial<RequirementLookup>,
): RequirementLookup {
    return {
        categories: new Map(categories.map((c) => [c.id, c])),
        equipments: new Map(equipments.map((e) => [e.id, e])),
        requirementCategoryGroups: new Map(groups.map((g) => [g.id, g])),
        ...overrides,
    };
}

describe('calculateMemoMissionProgress', () => {
    it('個別装備→カテゴリ→複合カテゴリの順で合算し、無関係項目や逆方向は計上しない', () => {
        const lookup = createLookup();
        const mission: Mission = {
            id: 'm_1',
            name: '電探廃棄任務',
            period: 'Weekly',
            order: 1,
            source: 'master',
            reqs: [
                { kind: 'equipment', id: 'eq_radar_22', count: 1 },
                { kind: 'category', id: 'c_small_radar', count: 4 },
                { kind: 'categoryGroup', id: 'rcg_radar', count: 7 },
            ],
        };
        const entries: MemoEntry[] = [
            { kind: 'equipment', id: 'eq_radar_22', count: 1 },
            { kind: 'equipment', id: 'eq_radar_21', count: 1 },
            { kind: 'category', id: 'c_small_radar', count: 2 },
            { kind: 'category', id: 'c_large_radar', count: 1 },
            { kind: 'category', id: 'c_gun', count: 4 },
            { kind: 'categoryGroup', id: 'rcg_radar', count: 1 },
            { kind: 'categoryGroup', id: 'rcg_other', count: 3 },
            { kind: 'equipment', id: 'eq_gun_127', count: 5 },
        ];

        const progress = calculateMemoMissionProgress(mission, entries, lookup);

        expect(progress.missionId).toBe('m_1');
        expect(progress.hasMissingReference).toBe(false);
        expect(progress.isCompleted).toBe(false);
        expect(progress.requirements).toEqual([
            {
                kind: 'equipment',
                id: 'eq_radar_22',
                requiredCount: 1,
                achievedCount: 1,
                remainingCount: 0,
                isCompleted: true,
                isMissing: false,
            },
            {
                kind: 'category',
                id: 'c_small_radar',
                requiredCount: 4,
                achievedCount: 3,
                remainingCount: 1,
                isCompleted: false,
                isMissing: false,
            },
            {
                kind: 'categoryGroup',
                id: 'rcg_radar',
                requiredCount: 7,
                achievedCount: 6,
                remainingCount: 1,
                isCompleted: false,
                isMissing: false,
            },
        ]);
    });

    it('全要求が達成数以上なら任務完了となり超過時の残数は0で下限止めされる', () => {
        const lookup = createLookup();
        const mission: Mission = {
            id: 'm_done',
            name: '完了任務',
            period: 'Daily',
            order: 1,
            source: 'master',
            reqs: [
                { kind: 'equipment', id: 'eq_radar_22', count: 2 },
                { kind: 'category', id: 'c_small_radar', count: 2 },
                { kind: 'categoryGroup', id: 'rcg_radar', count: 2 },
            ],
        };
        const entries: MemoEntry[] = [
            { kind: 'equipment', id: 'eq_radar_22', count: 3 },
        ];

        const progress = calculateMemoMissionProgress(mission, entries, lookup);

        expect(progress.isCompleted).toBe(true);
        expect(progress.requirements[0]).toMatchObject({
            achievedCount: 3,
            remainingCount: 0,
            isCompleted: true,
        });
        expect(progress.requirements[1]).toMatchObject({
            achievedCount: 3,
            remainingCount: 0,
            isCompleted: true,
        });
        expect(progress.requirements[2]).toMatchObject({
            achievedCount: 3,
            remainingCount: 0,
            isCompleted: true,
        });
    });

    it('参照切れ要求（装備・カテゴリ・未登録複合カテゴリ）を含む任務は判定不可となり削除済みエントリは0扱いになる', () => {
        const lookup = createLookup({
            categories: new Map([['c_small_radar', categories[0]]]),
            equipments: new Map([['eq_radar_13', equipments[1]]]),
        });
        const mission: Mission = {
            id: 'm_missing',
            name: '参照切れ任務',
            period: 'OneTime',
            order: 1,
            source: 'user',
            reqs: [
                { kind: 'equipment', id: 'eq_radar_22', count: 1 },
                { kind: 'category', id: 'c_large_radar', count: 1 },
                { kind: 'categoryGroup', id: 'rcg_unknown', count: 1 },
                { kind: 'category', id: 'c_small_radar', count: 1 },
            ],
        };
        const entries: MemoEntry[] = [
            { kind: 'equipment', id: 'eq_radar_22', count: 5 },
            { kind: 'category', id: 'c_large_radar', count: 5 },
            { kind: 'categoryGroup', id: 'rcg_unknown', count: 5 },
            { kind: 'equipment', id: 'eq_radar_13', count: 1 },
        ];

        const progress = calculateMemoMissionProgress(mission, entries, lookup);

        expect(progress.hasMissingReference).toBe(true);
        expect(progress.isCompleted).toBe(false);
        expect(progress.requirements[0]).toMatchObject({
            isMissing: true,
            achievedCount: 0,
            remainingCount: 1,
            isCompleted: false,
        });
        expect(progress.requirements[1]).toMatchObject({
            isMissing: true,
            achievedCount: 0,
            remainingCount: 1,
            isCompleted: false,
        });
        expect(progress.requirements[2]).toMatchObject({
            isMissing: true,
            achievedCount: 0,
            remainingCount: 1,
            isCompleted: false,
        });
        expect(progress.requirements[3]).toMatchObject({
            isMissing: false,
            achievedCount: 1,
            remainingCount: 0,
            isCompleted: true,
        });
    });

    it('複合カテゴリ内の全カテゴリが無効な場合は参照切れ扱いになる', () => {
        const lookup = createLookup({
            categories: new Map([['c_gun', categories[2]]]),
        });
        const mission: Mission = {
            id: 'm_group_missing',
            name: 'グループ参照切れ',
            period: 'OneTime',
            order: 1,
            source: 'user',
            reqs: [{ kind: 'categoryGroup', id: 'rcg_radar', count: 2 }],
        };
        const entries: MemoEntry[] = [
            { kind: 'categoryGroup', id: 'rcg_radar', count: 10 },
        ];

        const progress = calculateMemoMissionProgress(mission, entries, lookup);

        expect(progress.hasMissingReference).toBe(true);
        expect(progress.isCompleted).toBe(false);
        expect(progress.requirements[0]).toMatchObject({
            isMissing: true,
            achievedCount: 0,
            remainingCount: 2,
            isCompleted: false,
        });
    });
});

describe('collectNamedEquipmentIdsFromMissions / mergeNamedEquipmentEntries', () => {
    it('名指し指定の有効な装備IDのみを出現順・重複なしで抽出する', () => {
        const lookup = createLookup();
        const missionMap = new Map<string, Mission>([
            [
                'm1',
                {
                    id: 'm1',
                    name: '任務1',
                    period: 'Weekly',
                    order: 1,
                    source: 'master',
                    reqs: [
                        { kind: 'category', id: 'c_small_radar', count: 2 },
                        { kind: 'equipment', id: 'eq_radar_22', count: 1 },
                        { kind: 'equipment', id: 'eq_missing', count: 1 },
                        { kind: 'categoryGroup', id: 'rcg_radar', count: 3 },
                    ],
                },
            ],
            [
                'm2',
                {
                    id: 'm2',
                    name: '任務2',
                    period: 'Monthly',
                    order: 2,
                    source: 'master',
                    reqs: [
                        { kind: 'equipment', id: 'eq_radar_22', count: 2 },
                        { kind: 'equipment', id: 'eq_gun_127', count: 3 },
                    ],
                },
            ],
        ]);

        expect(
            collectNamedEquipmentIdsFromMissions(
                ['m1', 'unknown', 'm2'],
                missionMap,
                lookup,
            ),
        ).toEqual(['eq_radar_22', 'eq_gun_127']);
    });

    it('既存のカウント値を保持しつつ未登録の装備のみを重複なく上限まで0で追加する', () => {
        const existing: MemoEntry[] = [
            { kind: 'equipment', id: 'eq_radar_22', count: 4 },
            { kind: 'category', id: 'c_small_radar', count: 2 },
        ];

        const result = mergeNamedEquipmentEntries(
            existing,
            [
                'eq_radar_22',
                'eq_radar_13',
                'eq_radar_13',
                'eq_radar_21',
                'eq_gun_127',
            ],
            4,
        );

        expect(result).toEqual({
            entries: [
                { kind: 'equipment', id: 'eq_radar_22', count: 4 },
                { kind: 'category', id: 'c_small_radar', count: 2 },
                { kind: 'equipment', id: 'eq_radar_13', count: 0 },
                { kind: 'equipment', id: 'eq_radar_21', count: 0 },
            ],
            addedCount: 2,
        });

        expect(
            mergeNamedEquipmentEntries(result.entries, ['eq_gun_127'], 4),
        ).toEqual({
            entries: result.entries,
            addedCount: 0,
        });
    });
});

describe('getNextDefaultMemoTitle', () => {
    it('既存タイトルと衝突しない最小番号の既定名を返す', () => {
        expect(getNextDefaultMemoTitle([])).toBe('メモ 1');
        expect(getNextDefaultMemoTitle(['メモ 1', 'メモ 3'])).toBe('メモ 2');
        expect(getNextDefaultMemoTitle(['メモ 1', 'メモ 2'])).toBe('メモ 3');
    });
});

describe('analyzeMemoDeletionImpact', () => {
    const memos: PersistedScrapMemo[] = [
        {
            id: 'u_memo_1',
            title: '任務用',
            missionIds: ['u_ms_1'],
            entries: [{ kind: 'equipment', id: 'u_eq_1', count: 1 }],
        },
        {
            id: 'u_memo_2',
            title: 'カテゴリ用',
            missionIds: [],
            entries: [
                { kind: 'category', id: 'u_cat_1', count: 2 },
                { kind: 'equipment', id: 'u_eq_1', count: 1 },
            ],
        },
        {
            id: 'u_memo_3',
            title: '無関係',
            missionIds: ['m_ms_1'],
            entries: [{ kind: 'equipment', id: 'm_eq_1', count: 3 }],
        },
    ];

    it('任務・装備・カテゴリ（配下装備含む）それぞれを参照するメモを重複なく検出する', () => {
        expect(
            analyzeMemoDeletionImpact(
                { kind: 'mission', id: 'u_ms_1' },
                memos,
            ).map((m) => m.id),
        ).toEqual(['u_memo_1']);

        expect(
            analyzeMemoDeletionImpact(
                { kind: 'equipment', id: 'u_eq_1' },
                memos,
            ).map((m) => m.id),
        ).toEqual(['u_memo_1', 'u_memo_2']);

        expect(
            analyzeMemoDeletionImpact(
                {
                    kind: 'category',
                    id: 'u_cat_1',
                    affectedEquipmentIds: ['u_eq_1'],
                },
                memos,
            ).map((m) => m.id),
        ).toEqual(['u_memo_1', 'u_memo_2']);
    });
});

describe('sortMemoEntries', () => {
    it('登録順は元配列を変更せず順序を維持し、カウント降順は同数を登録順で保つ', () => {
        const lookup = createLookup();
        const entries: MemoEntry[] = [
            { kind: 'equipment', id: 'eq_radar_22', count: 2 },
            { kind: 'category', id: 'c_gun', count: 5 },
            { kind: 'equipment', id: 'eq_gun_127', count: 5 },
            { kind: 'equipment', id: 'eq_radar_13', count: 0 },
        ];
        const snapshot = [...entries];

        const added = sortMemoEntries(entries, 'added', lookup);
        expect(added).toEqual(snapshot);
        expect(added).not.toBe(entries);

        expect(sortMemoEntries(entries, 'countDesc', lookup)).toEqual([
            { kind: 'category', id: 'c_gun', count: 5 },
            { kind: 'equipment', id: 'eq_gun_127', count: 5 },
            { kind: 'equipment', id: 'eq_radar_22', count: 2 },
            { kind: 'equipment', id: 'eq_radar_13', count: 0 },
        ]);
        expect(entries).toEqual(snapshot);
    });

    it('カテゴリ順は通常カテゴリ→複合カテゴリ→削除済みの順で並び、master優先・個別装備→カテゴリ・元配列非破壊・安定ソートを守る', () => {
        const lookup = createLookup({
            categories: new Map([
                ['c_small_radar', categories[0]],
                ['c_gun', categories[2]],
                [
                    'c_user',
                    {
                        id: 'c_user',
                        name: '自作カテゴリ',
                        order: 0,
                        source: 'user',
                    },
                ],
            ]),
            equipments: new Map([
                ['eq_radar_22', equipments[0]],
                ['eq_radar_13', equipments[1]],
                ['eq_radar_21', equipments[2]],
                ['eq_gun_127', equipments[3]],
                [
                    'eq_user_radar',
                    {
                        id: 'eq_user_radar',
                        name: '自作電探',
                        categoryId: 'c_small_radar',
                        order: 0,
                        source: 'user',
                    },
                ],
                [
                    'eq_user_cat_eq',
                    {
                        id: 'eq_user_cat_eq',
                        name: '自作カテゴリ装備',
                        categoryId: 'c_user',
                        order: 1,
                        source: 'user',
                    },
                ],
            ]),
        });
        const entries: MemoEntry[] = [
            { kind: 'categoryGroup', id: 'rcg_missing', count: 1 },
            { kind: 'categoryGroup', id: 'rcg_other', count: 1 },
            { kind: 'category', id: 'c_small_radar', count: 1 },
            { kind: 'equipment', id: 'eq_user_radar', count: 1 },
            { kind: 'equipment', id: 'eq_gun_127', count: 1 },
            { kind: 'equipment', id: 'eq_radar_21', count: 1 },
            { kind: 'equipment', id: 'eq_radar_13', count: 1 },
            { kind: 'equipment', id: 'eq_missing', count: 1 },
            { kind: 'categoryGroup', id: 'rcg_radar', count: 1 },
            { kind: 'equipment', id: 'eq_user_cat_eq', count: 1 },
            { kind: 'category', id: 'c_missing', count: 1 },
            { kind: 'equipment', id: 'eq_radar_22', count: 1 },
        ];
        const snapshot = [...entries];

        expect(sortMemoEntries(entries, 'category', lookup)).toEqual([
            { kind: 'equipment', id: 'eq_radar_22', count: 1 },
            { kind: 'equipment', id: 'eq_radar_13', count: 1 },
            { kind: 'equipment', id: 'eq_user_radar', count: 1 },
            { kind: 'category', id: 'c_small_radar', count: 1 },
            { kind: 'equipment', id: 'eq_gun_127', count: 1 },
            { kind: 'equipment', id: 'eq_user_cat_eq', count: 1 },
            { kind: 'categoryGroup', id: 'rcg_radar', count: 1 },
            { kind: 'categoryGroup', id: 'rcg_other', count: 1 },
            { kind: 'categoryGroup', id: 'rcg_missing', count: 1 },
            { kind: 'equipment', id: 'eq_radar_21', count: 1 },
            { kind: 'equipment', id: 'eq_missing', count: 1 },
            { kind: 'category', id: 'c_missing', count: 1 },
        ]);
        expect(entries).toEqual(snapshot);
    });
});

describe('sortMemoMissionIds', () => {
    const missions: Mission[] = [
        {
            id: 'ms_done_daily',
            name: '達成デイリー',
            period: 'Daily',
            order: 2,
            source: 'master',
            reqs: [{ kind: 'equipment', id: 'eq_radar_22', count: 1 }],
        },
        {
            id: 'ms_prog_weekly_user',
            name: '進行中ウィークリー自作',
            period: 'Weekly',
            order: 0,
            source: 'user',
            reqs: [{ kind: 'equipment', id: 'eq_radar_22', count: 2 }],
        },
        {
            id: 'ms_missing_ref',
            name: '判定不可',
            period: 'Weekly',
            order: 2,
            source: 'master',
            reqs: [{ kind: 'equipment', id: 'eq_missing', count: 1 }],
        },
        {
            id: 'ms_prog_monthly',
            name: '進行中マンスリー',
            period: 'Monthly',
            order: 1,
            source: 'master',
            reqs: [{ kind: 'equipment', id: 'eq_radar_22', count: 3 }],
        },
        {
            id: 'ms_daily_1',
            name: 'デイリー1',
            period: 'Daily',
            order: 1,
            source: 'master',
            reqs: [{ kind: 'equipment', id: 'eq_radar_22', count: 1 }],
        },
    ];
    const missionMap = new Map(missions.map((m) => [m.id, m]));
    const lookup = createLookup();
    const entries: MemoEntry[] = [
        { kind: 'equipment', id: 'eq_radar_22', count: 1 },
    ];
    const progressMap = new Map<string, MemoMissionProgress>(
        missions.map((m) => [
            m.id,
            calculateMemoMissionProgress(m, entries, lookup),
        ]),
    );

    it('登録順は別配列コピーで元順を保ち、未達成優先は進行中→判定不可→削除済み/進捗未算出→達成の順で安定ソートする', () => {
        const ids = [
            'ms_done_daily',
            'ms_no_progress',
            'ms_deleted',
            'ms_only_progress',
            'ms_missing_ref',
            'ms_prog_weekly_user',
            'ms_daily_1',
            'ms_prog_monthly',
        ];
        const snapshot = [...ids];
        const extMissionMap = new Map(missionMap);
        extMissionMap.set('ms_no_progress', {
            id: 'ms_no_progress',
            name: '進捗なし',
            period: 'OneTime',
            order: 9,
            source: 'user',
            reqs: [{ kind: 'equipment', id: 'eq_radar_22', count: 1 }],
        });
        const extProgressMap = new Map(progressMap);
        extProgressMap.set('ms_only_progress', {
            missionId: 'ms_only_progress',
            requirements: [],
            isCompleted: false,
            hasMissingReference: false,
        });

        const added = sortMemoMissionIds(
            ids,
            'added',
            extMissionMap,
            extProgressMap,
        );
        expect(added).toEqual(snapshot);
        expect(added).not.toBe(ids);

        expect(
            sortMemoMissionIds(
                ids,
                'incompleteFirst',
                extMissionMap,
                extProgressMap,
            ),
        ).toEqual([
            'ms_prog_weekly_user',
            'ms_prog_monthly',
            'ms_missing_ref',
            'ms_no_progress',
            'ms_deleted',
            'ms_only_progress',
            'ms_done_daily',
            'ms_daily_1',
        ]);
        expect(ids).toEqual(snapshot);
    });

    it('周期順は周期→マスタ優先→order昇順→削除済み末尾で安定ソートし元配列を変更しない', () => {
        const ids = [
            'ms_prog_monthly',
            'ms_deleted_b',
            'ms_prog_weekly_user',
            'ms_done_daily',
            'ms_deleted_a',
            'ms_missing_ref',
            'ms_daily_1',
        ];
        const snapshot = [...ids];

        expect(
            sortMemoMissionIds(ids, 'period', missionMap, progressMap),
        ).toEqual([
            'ms_daily_1',
            'ms_done_daily',
            'ms_missing_ref',
            'ms_prog_weekly_user',
            'ms_prog_monthly',
            'ms_deleted_b',
            'ms_deleted_a',
        ]);
        expect(ids).toEqual(snapshot);
    });
});
