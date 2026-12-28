import { describe, it, expect } from 'vitest';
import {
    calculateScrapList,
    calculateScrapComparison,
    calculateScrapOverview,
    classifyComparisonStatus,
} from '../scrapCalculation';
import {
    REQUIREMENT_KIND,
    SOURCE,
    type Mission,
    type Equipment,
    type Category,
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

function makeMission(id: string, reqs: Requirement[]): Mission {
    return {
        id,
        name: `任務${id}`,
        period: 'Daily',
        order: 0,
        reqs,
        source: SOURCE.MASTER,
    };
}

function calcList(missionReqs: Requirement[][], groups = groupMap) {
    const missions = missionReqs.map((reqs, i) => makeMission(`m${i}`, reqs));
    const selected = missions.map((m) => ({ missionId: m.id }));
    return calculateScrapList(
        selected,
        missions,
        equipmentMap,
        categoryMap,
        groups,
    );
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
        equipmentMap,
        categoryMap,
        groupMap,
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
        expect(
            warnings.some((w) =>
                w.message.includes('カテゴリIDがすべて無効です'),
            ),
        ).toBe(true);
    });

    it('categoryGroup内に無効カテゴリIDが一部含まれても有効カテゴリ分で包含解決する', () => {
        const partialGroups = new Map<string, RequirementCategoryGroup>([
            [
                'm_rcg_partial',
                {
                    id: 'm_rcg_partial',
                    name: '部分無効グループ',
                    categoryIds: [catGun.id, 'cat_missing_1'],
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
        expect(
            warnings.some((w) =>
                w.message.includes('存在しないカテゴリIDが含まれています'),
            ),
        ).toBe(true);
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
            equipmentMap,
            categoryMap,
            groupMap,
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
            equipmentMap,
            categoryMap,
            groupMap,
        );
        expect(empty).toEqual({ scrapList: [], comparison: [], warnings: [] });

        const auxOnly = calculateScrapOverview(
            { baseMission: null, auxiliaryMissions: [{ missionId: 'aux' }] },
            missions,
            equipmentMap,
            categoryMap,
            groupMap,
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
            equipmentMap,
            categoryMap,
            groupMap,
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
