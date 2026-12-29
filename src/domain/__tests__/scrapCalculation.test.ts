import { describe, it, expect } from 'vitest';
import {
    calculateScrapList,
    calculateScrapComparison,
    calculateScrapOverview,
    classifyComparisonStatus,
    evaluateMissionCompatibility,
    getCompatibleMissions,
    toggleClearedMissionId,
    resetClearedMissionIdsByPeriod,
    type RequirementLookup,
} from '../index';
import {
    REQUIREMENT_KIND,
    SOURCE,
    type Mission,
    type Equipment,
    type Category,
    type Period,
    type Requirement,
    type RequirementCategoryGroup,
} from '../../schema';

const catGun: Category = {
    id: 'cat_gun',
    name: '機銃',
    order: 0,
    source: SOURCE.MASTER,
};
const catTorpedo: Category = {
    id: 'cat_torpedo',
    name: '魚雷',
    order: 1,
    source: SOURCE.MASTER,
};
const catRadarSmall: Category = {
    id: 'cat_small_radar',
    name: '小型電探',
    order: 2,
    source: SOURCE.MASTER,
};
const catRadarLarge: Category = {
    id: 'cat_large_radar',
    name: '大型電探',
    order: 3,
    source: SOURCE.MASTER,
};

const eq1: Equipment = {
    id: 'eq_25mm_single',
    name: '25mm単装機銃',
    categoryId: catGun.id,
    order: 0,
    source: SOURCE.MASTER,
};
const eq2: Equipment = {
    id: 'eq_25mm_triple',
    name: '25mm三連装機銃',
    categoryId: catGun.id,
    order: 1,
    source: SOURCE.MASTER,
};
const eqTorpedo: Equipment = {
    id: 'eq_torpedo',
    name: '61cm三連装魚雷',
    categoryId: catTorpedo.id,
    order: 0,
    source: SOURCE.MASTER,
};
const eqRadarLarge: Equipment = {
    id: 'eq_radar_32',
    name: '32号対水上電探',
    categoryId: catRadarLarge.id,
    order: 0,
    source: SOURCE.MASTER,
};

const categoryMap = new Map(
    [catGun, catTorpedo, catRadarSmall, catRadarLarge].map((c) => [c.id, c]),
);
const equipmentMap = new Map(
    [eq1, eq2, eqTorpedo, eqRadarLarge].map((e) => [e.id, e]),
);
const gunGroup: RequirementCategoryGroup = {
    id: 'm_rcg_gun',
    name: '機銃系',
    categoryIds: [catGun.id],
    order: 1,
    source: SOURCE.MASTER,
};
const radarGroup: RequirementCategoryGroup = {
    id: 'm_rcg_radar',
    name: '電探系装備',
    categoryIds: [catRadarSmall.id, catRadarLarge.id],
    order: 2,
    source: SOURCE.MASTER,
};
const groupMap = new Map([gunGroup, radarGroup].map((g) => [g.id, g]));

const lookup: RequirementLookup = {
    equipments: equipmentMap,
    categories: categoryMap,
    requirementCategoryGroups: groupMap,
};

const eq = (id: string, count: number): Requirement => ({
    kind: REQUIREMENT_KIND.EQUIPMENT,
    id,
    count,
});
const cat = (id: string, count: number): Requirement => ({
    kind: REQUIREMENT_KIND.CATEGORY,
    id,
    count,
});
const grp = (id: string, count: number): Requirement => ({
    kind: REQUIREMENT_KIND.CATEGORY_GROUP,
    id,
    count,
});

function makeMission(
    id: string,
    reqs: Requirement[],
    period: Period = 'Daily',
): Mission {
    return {
        id,
        name: `任務${id}`,
        period,
        order: 0,
        reqs,
        source: SOURCE.MASTER,
    };
}

function calcList(
    missionReqs: Requirement[][],
    groups: ReadonlyMap<string, RequirementCategoryGroup> = groupMap,
) {
    const missions = missionReqs.map((reqs, i) => makeMission(`m${i}`, reqs));
    const selected = missions.map((m) => ({ missionId: m.id }));
    return calculateScrapList(selected, missions, {
        ...lookup,
        requirementCategoryGroups: groups,
    });
}

function calcComp(baseReqs: Requirement[], auxReqs: Requirement[]) {
    const missions = [
        makeMission('base', baseReqs),
        makeMission('aux', auxReqs),
    ];
    return calculateScrapComparison(
        {
            baseMission: { missionId: 'base' },
            auxiliaryMissions: [{ missionId: 'aux' }],
        },
        missions,
        lookup,
    );
}

describe('calculateScrapList', () => {
    it('MAX集計: 同一equipment・category・categoryGroupは後勝ちや合計ではなく最大値を採用する', () => {
        const { scrapList } = calcList([
            [eq(eq1.id, 5), cat(catTorpedo.id, 2), grp(radarGroup.id, 4)],
            [eq(eq1.id, 3), cat(catTorpedo.id, 6), grp(radarGroup.id, 2)],
        ]);

        expect(scrapList).toHaveLength(3);
        expect(scrapList.find((i) => i.targetId === eq1.id)?.count).toBe(5);
        expect(scrapList.find((i) => i.targetId === catTorpedo.id)?.count).toBe(
            6,
        );
        expect(scrapList.find((i) => i.targetId === radarGroup.id)?.count).toBe(
            4,
        );
    });

    it('3レイヤー包含: equipment→category→categoryGroupの順に差し引かれる', () => {
        const { scrapList } = calcList([
            [grp(gunGroup.id, 10)],
            [cat(catGun.id, 5)],
            [eq(eq1.id, 3)],
        ]);

        expect(scrapList).toHaveLength(3);
        expect(scrapList.find((i) => i.targetId === eq1.id)?.count).toBe(3);
        expect(scrapList.find((i) => i.targetId === catGun.id)?.count).toBe(2);
        expect(scrapList.find((i) => i.targetId === gunGroup.id)?.count).toBe(
            5,
        );
    });

    it('包含解決: 下位要求で残数がちょうど0になったcategoryおよびcategoryGroup行は消える', () => {
        const { scrapList } = calcList([
            [grp(gunGroup.id, 2), cat(catGun.id, 2)],
            [eq(eq1.id, 2)],
        ]);

        expect(scrapList).toHaveLength(1);
        expect(scrapList[0]).toMatchObject({ targetId: eq1.id, count: 2 });
    });

    it('categoryGroupのカテゴリIDがすべて無効な場合は除外し警告を返す', () => {
        const invalidGroups = new Map<string, RequirementCategoryGroup>([
            [
                'm_rcg_invalid',
                {
                    id: 'm_rcg_invalid',
                    name: '無効グループ',
                    categoryIds: ['cat_missing_1', 'cat_missing_2'],
                    order: 99,
                    source: SOURCE.MASTER,
                },
            ],
        ]);
        const { scrapList, warnings } = calcList(
            [[grp('m_rcg_invalid', 2)]],
            invalidGroups,
        );

        expect(scrapList).toHaveLength(0);
        expect(warnings).toHaveLength(1);
        expect(warnings[0]).toMatchObject({
            type: 'warning',
            missionId: 'm0',
            message: expect.stringContaining('m_rcg_invalid'),
        });
        expect(warnings[0].message).toContain('すべて無効');
    });

    it('categoryGroup内に無効カテゴリIDが一部含まれても有効カテゴリ分で包含解決する', () => {
        const partialGroups = new Map<string, RequirementCategoryGroup>([
            [
                'm_rcg_partial',
                {
                    id: 'm_rcg_partial',
                    name: '部分無効グループ',
                    categoryIds: [catGun.id, 'cat_missing_1', 'cat_missing_2'],
                    order: 100,
                    source: SOURCE.MASTER,
                },
            ],
        ]);
        const { scrapList, warnings } = calcList(
            [[grp('m_rcg_partial', 4)], [eq(eq1.id, 1)]],
            partialGroups,
        );

        expect(scrapList).toHaveLength(2);
        expect(
            scrapList.find((i) => i.targetId === 'm_rcg_partial')?.count,
        ).toBe(3);
        expect(warnings).toHaveLength(1);
        expect(warnings[0]).toMatchObject({
            type: 'warning',
            missionId: 'm0',
        });
        expect(warnings[0].message).toContain('m_rcg_partial');
        expect(warnings[0].message).toContain('cat_missing_1');
        expect(warnings[0].message).toContain('cat_missing_2');
        expect(warnings[0].message).not.toContain(catGun.id);
    });

    it('存在しない任務ID・装備ID・カテゴリIDを除外し有効要求のみ計算して警告を返す', () => {
        const mission = makeMission('valid', [
            eq('eq_missing', 2),
            cat('cat_missing', 3),
            cat(catGun.id, 1),
        ]);
        const { scrapList, warnings } = calculateScrapList(
            [{ missionId: 'ms_missing' }, { missionId: 'valid' }],
            [mission],
            lookup,
        );

        expect(scrapList).toHaveLength(1);
        expect(scrapList[0]).toMatchObject({ targetId: catGun.id, count: 1 });
        expect(warnings).toHaveLength(3);
        expect(warnings.every((w) => w.type === 'warning')).toBe(true);
        expect(warnings).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    missionId: 'ms_missing',
                    message: expect.stringContaining('ms_missing'),
                }),
                expect.objectContaining({
                    missionId: 'valid',
                    message: expect.stringContaining('eq_missing'),
                }),
                expect.objectContaining({
                    missionId: 'valid',
                    message: expect.stringContaining('cat_missing'),
                }),
            ]),
        );
    });
});

describe('calculateScrapComparison', () => {
    it('ベースのequipment・category・categoryGroup要求が補助要求で充足判定される（difference=0境界含む）', () => {
        const { comparison } = calcComp(
            [eq(eqTorpedo.id, 2), cat(catGun.id, 3), grp(radarGroup.id, 3)],
            [
                eq(eqTorpedo.id, 2),
                eq(eq1.id, 2),
                eq(eq2.id, 2),
                cat(catRadarSmall.id, 1),
                eq(eqRadarLarge.id, 2),
            ],
        );

        expect(comparison).toHaveLength(3);
        expect(
            comparison.find((c) => c.targetId === eqTorpedo.id),
        ).toMatchObject({
            status: 'sufficient',
            auxiliaryCount: 2,
            difference: 0,
        });
        expect(comparison.find((c) => c.targetId === catGun.id)).toMatchObject({
            status: 'sufficient',
            auxiliaryCount: 4,
            difference: 1,
        });
        expect(
            comparison.find((c) => c.targetId === radarGroup.id),
        ).toMatchObject({
            status: 'sufficient',
            auxiliaryCount: 3,
            difference: 0,
        });
    });

    it.each([
        ['個別装備→category', eq(eq1.id, 2), cat(catGun.id, 3), false],
        [
            '個別装備(2番目カテゴリ)→categoryGroup',
            eq(eqRadarLarge.id, 2),
            grp(radarGroup.id, 3),
            true,
        ],
        [
            'category→categoryGroup（逆方向包含なし）',
            cat(catRadarSmall.id, 2),
            grp(radarGroup.id, 3),
            false,
        ],
    ] as const)(
        '補助の余剰はベース充足分を差し引く (%s)',
        (_label, baseReq, auxReq, checkCombinedMatch) => {
            const { comparison } = calcComp([baseReq], [auxReq]);

            expect(comparison).toHaveLength(2);
            expect(
                comparison.find((i) => i.targetId === baseReq.id),
            ).toMatchObject({ auxiliaryCount: 0, status: 'insufficient' });
            const excess = comparison.find((i) => i.targetId === auxReq.id);
            expect(excess).toMatchObject({ status: 'excess', difference: 1 });

            if (checkCombinedMatch) {
                const { scrapList } = calcList([[baseReq], [auxReq]]);
                const combined = scrapList.find(
                    (i) =>
                        i.targetKind === excess?.targetKind &&
                        i.targetId === excess?.targetId,
                );
                expect(combined?.count).toBe(excess?.difference);
            }
        },
    );

    it('ベースが補助要求をすべて充足する場合は余剰行を出さない', () => {
        const { comparison } = calcComp(
            [eq(eqRadarLarge.id, 3)],
            [grp(radarGroup.id, 3)],
        );

        expect(comparison).toHaveLength(1);
        expect(
            comparison.some(
                (i) => i.targetKind === REQUIREMENT_KIND.CATEGORY_GROUP,
            ),
        ).toBe(false);
    });

    it('同一ベースが個別装備と所属カテゴリを要求するとき補助分を重複計上しない', () => {
        const insufficientCase = calcComp(
            [eq(eq1.id, 2), cat(catGun.id, 3)],
            [eq(eq1.id, 2)],
        );
        expect(
            insufficientCase.comparison.find((c) => c.targetId === eq1.id),
        ).toMatchObject({
            status: 'sufficient',
            baseCount: 2,
            auxiliaryCount: 2,
            difference: 0,
        });
        expect(
            insufficientCase.comparison.find((c) => c.targetId === catGun.id),
        ).toMatchObject({
            status: 'insufficient',
            baseCount: 1,
            auxiliaryCount: 0,
            difference: -1,
        });

        const surplusCase = calcComp(
            [eq(eq1.id, 2), cat(catGun.id, 3)],
            [eq(eq1.id, 4)],
        );
        expect(
            surplusCase.comparison.find((c) => c.targetId === eq1.id),
        ).toMatchObject({
            status: 'sufficient',
            baseCount: 2,
            auxiliaryCount: 3,
            difference: 1,
        });
        expect(
            surplusCase.comparison.find((c) => c.targetId === catGun.id),
        ).toMatchObject({
            status: 'sufficient',
            baseCount: 1,
            auxiliaryCount: 1,
            difference: 0,
        });
    });
});

describe('classifyComparisonStatus', () => {
    it.each([
        ['insufficient', -1, 'insufficient'],
        ['sufficient', 0, 'exact'],
        ['sufficient', 1, 'surplus'],
        ['excess', 1, 'excess'],
    ] as const)(
        'status=%s, difference=%d を %s と分類する',
        (status, difference, expected) => {
            expect(classifyComparisonStatus({ status, difference })).toBe(
                expected,
            );
        },
    );
});

describe('calculateScrapOverview', () => {
    it('ベース未指定時はcomparisonを空にし、指定時は統合リスト・比較・任務別警告を返す', () => {
        const base = makeMission('base', [
            eq(eqRadarLarge.id, 2),
            cat('cat_missing', 1),
        ]);
        const aux = makeMission('aux', [
            grp(radarGroup.id, 3),
            cat('cat_missing', 1),
        ]);
        const missions = [base, aux];

        const empty = calculateScrapOverview(
            { baseMission: null, auxiliaryMissions: [] },
            missions,
            lookup,
        );
        expect(empty).toEqual({ scrapList: [], comparison: [], warnings: [] });

        const auxOnly = calculateScrapOverview(
            { baseMission: null, auxiliaryMissions: [{ missionId: 'aux' }] },
            missions,
            lookup,
        );
        expect(auxOnly.comparison).toEqual([]);
        expect(auxOnly.scrapList).toHaveLength(1);
        expect(auxOnly.scrapList[0]).toMatchObject({
            targetId: radarGroup.id,
            count: 3,
        });
        expect(auxOnly.warnings).toHaveLength(1);

        const withBase = calculateScrapOverview(
            {
                baseMission: { missionId: 'base' },
                auxiliaryMissions: [{ missionId: 'aux' }, { missionId: 'aux' }],
            },
            missions,
            lookup,
        );
        expect(withBase.scrapList).toHaveLength(2);
        expect(
            withBase.scrapList.find((i) => i.targetId === eqRadarLarge.id)
                ?.count,
        ).toBe(2);
        expect(
            withBase.scrapList.find((i) => i.targetId === radarGroup.id)?.count,
        ).toBe(1);
        expect(withBase.comparison).toHaveLength(2);
        expect(
            withBase.comparison.find((c) => c.targetId === eqRadarLarge.id),
        ).toMatchObject({
            status: 'insufficient',
            baseCount: 2,
            auxiliaryCount: 0,
            difference: -2,
        });
        expect(
            withBase.comparison.find((c) => c.targetId === radarGroup.id),
        ).toMatchObject({
            status: 'excess',
            difference: 1,
        });
        expect(withBase.warnings).toHaveLength(2);
        expect(withBase.warnings.map((w) => w.missionId)).toEqual(
            expect.arrayContaining(['base', 'aux']),
        );
    });
});

describe('evaluateMissionCompatibility', () => {
    const base = makeMission('base', [eq(eq1.id, 3), cat(catGun.id, 4)]);
    const aux1 = makeMission('aux1', [eq(eqRadarLarge.id, 2)]);
    const aux2 = makeMission('aux2', [eq(eq2.id, 1)]);
    const freeRide = makeMission('free', [cat(catGun.id, 2)]);
    const partial = makeMission('partial', [
        grp(radarGroup.id, 3),
        eq(eqRadarLarge.id, 1),
    ]);
    const unrelated = makeMission('unrelated', [cat(catTorpedo.id, 4)]);
    const cleared = makeMission('cleared', [cat(catGun.id, 1)]);
    const allMissions = [
        base,
        aux1,
        aux2,
        freeRide,
        partial,
        unrelated,
        cleared,
    ];

    it('0件選択時は空Mapを返す', () => {
        const result = evaluateMissionCompatibility(
            { baseMission: null, auxiliaryMissions: [] },
            allMissions,
            allMissions,
            lookup,
        );
        expect(result.size).toBe(0);
    });

    it('ベース未指定・補助任務のみ選択時かつexcludedMissionIds省略時も算出できる', () => {
        const result = evaluateMissionCompatibility(
            { baseMission: null, auxiliaryMissions: [{ missionId: 'aux1' }] },
            [aux1, partial, cleared],
            allMissions,
            lookup,
        );

        expect(result.has('aux1')).toBe(false);
        expect(result.has('cleared')).toBe(true);
        expect(result.get('partial')).toEqual({
            missionId: 'partial',
            additionalScrapCount: 1,
            savedScrapCount: 2,
            standaloneScrapCount: 3,
        });
    });

    it('選択済み複数任務と除外対象を除き、部分集合の候補に対して包含解決込みの差分を返す', () => {
        const selected = {
            baseMission: { missionId: 'base' },
            auxiliaryMissions: [{ missionId: 'aux1' }, { missionId: 'aux2' }],
        };
        const candidateSubset = [
            base,
            aux2,
            freeRide,
            partial,
            unrelated,
            cleared,
        ];
        const result = evaluateMissionCompatibility(
            selected,
            candidateSubset,
            allMissions,
            lookup,
            new Set(['cleared']),
        );

        expect(result.has('base')).toBe(false);
        expect(result.has('aux1')).toBe(false);
        expect(result.has('aux2')).toBe(false);
        expect(result.has('cleared')).toBe(false);
        expect(result.size).toBe(3);

        const baseTotal = calculateScrapList(
            [
                { missionId: 'base' },
                { missionId: 'aux1' },
                { missionId: 'aux2' },
            ],
            allMissions,
            lookup,
        ).scrapList.reduce((sum, item) => sum + item.count, 0);

        for (const candidate of [freeRide, partial, unrelated]) {
            const combinedTotal = calculateScrapList(
                [
                    { missionId: 'base' },
                    { missionId: 'aux1' },
                    { missionId: 'aux2' },
                    { missionId: candidate.id },
                ],
                allMissions,
                lookup,
            ).scrapList.reduce((sum, item) => sum + item.count, 0);
            expect(result.get(candidate.id)?.additionalScrapCount).toBe(
                combinedTotal - baseTotal,
            );
        }

        expect(result.get('free')).toEqual({
            missionId: 'free',
            additionalScrapCount: 0,
            savedScrapCount: 2,
            standaloneScrapCount: 2,
        });
        expect(result.get('partial')).toEqual({
            missionId: 'partial',
            additionalScrapCount: 1,
            savedScrapCount: 2,
            standaloneScrapCount: 3,
        });
        expect(result.get('unrelated')).toEqual({
            missionId: 'unrelated',
            additionalScrapCount: 4,
            savedScrapCount: 0,
            standaloneScrapCount: 4,
        });
    });
});

describe('getCompatibleMissions', () => {
    const missions = [
        makeMission('excluded', [cat(catGun.id, 1)]),
        makeMission('noSave', [cat(catTorpedo.id, 5)]),
        makeMission('negativeSave', [cat(catTorpedo.id, 2)]),
        makeMission('saveMoreAdditional', [cat(catGun.id, 6)]),
        makeMission('saveLow', [cat(catGun.id, 1)]),
        { ...makeMission('saveHighB', [cat(catGun.id, 3)]), order: 2 },
        { ...makeMission('saveHighA', [cat(catGun.id, 3)]), order: 1 },
    ];

    it('compatibilityMapが空なら空配列を返す', () => {
        expect(getCompatibleMissions(missions, new Map())).toEqual([]);
    });

    it('節約ありの任務のみ抽出し、追加昇順→節約降順→元配列順で返し、元配列を変更しない', () => {
        const originalIds = missions.map((m) => m.id);
        const compatibilityMap = new Map([
            [
                'noSave',
                {
                    missionId: 'noSave',
                    additionalScrapCount: 5,
                    savedScrapCount: 0,
                    standaloneScrapCount: 5,
                },
            ],
            [
                'negativeSave',
                {
                    missionId: 'negativeSave',
                    additionalScrapCount: 3,
                    savedScrapCount: -1,
                    standaloneScrapCount: 2,
                },
            ],
            [
                'saveMoreAdditional',
                {
                    missionId: 'saveMoreAdditional',
                    additionalScrapCount: 1,
                    savedScrapCount: 5,
                    standaloneScrapCount: 6,
                },
            ],
            [
                'saveLow',
                {
                    missionId: 'saveLow',
                    additionalScrapCount: 0,
                    savedScrapCount: 1,
                    standaloneScrapCount: 1,
                },
            ],
            [
                'saveHighA',
                {
                    missionId: 'saveHighA',
                    additionalScrapCount: 0,
                    savedScrapCount: 3,
                    standaloneScrapCount: 3,
                },
            ],
            [
                'saveHighB',
                {
                    missionId: 'saveHighB',
                    additionalScrapCount: 0,
                    savedScrapCount: 3,
                    standaloneScrapCount: 3,
                },
            ],
        ]);

        const result = getCompatibleMissions(missions, compatibilityMap);
        expect(missions.map((m) => m.id)).toEqual(originalIds);
        expect(result.map((entry) => entry.mission.id)).toEqual([
            'saveHighB',
            'saveHighA',
            'saveLow',
            'saveMoreAdditional',
        ]);
        expect(result.map((entry) => entry.compatibility)).toEqual([
            compatibilityMap.get('saveHighB'),
            compatibilityMap.get('saveHighA'),
            compatibilityMap.get('saveLow'),
            compatibilityMap.get('saveMoreAdditional'),
        ]);
    });
});

describe('cleared mission helpers', () => {
    it('toggleClearedMissionIdは元配列を変更せず追加と解除を切り替える', () => {
        const initial = ['m1'];
        const added = toggleClearedMissionId(initial, 'm2');
        expect(initial).toEqual(['m1']);
        expect(added).toEqual(['m1', 'm2']);

        const removed = toggleClearedMissionId(added, 'm1');
        expect(added).toEqual(['m1', 'm2']);
        expect(removed).toEqual(['m2']);
    });

    it('resetClearedMissionIdsByPeriodは指定周期のIDのみ除外し他周期と未登録IDを残す', () => {
        const allMissions = [
            makeMission('d1', [cat(catGun.id, 1)], 'Daily'),
            makeMission('w1', [cat(catGun.id, 1)], 'Weekly'),
            makeMission('d2', [cat(catGun.id, 1)], 'Daily'),
        ];
        const initial = ['d1', 'w1', 'd2', 'orphan'];

        expect(
            resetClearedMissionIdsByPeriod(initial, allMissions, 'Daily'),
        ).toEqual(['w1', 'orphan']);
        expect(
            resetClearedMissionIdsByPeriod(initial, allMissions, 'Weekly'),
        ).toEqual(['d1', 'd2', 'orphan']);
        expect(initial).toEqual(['d1', 'w1', 'd2', 'orphan']);
    });
});
