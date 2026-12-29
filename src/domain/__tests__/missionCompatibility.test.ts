import { describe, expect, it } from 'vitest';
import {
    collectSelectedRequirementTargets,
    isRequirementOverlapping,
    type RequirementLookup,
} from '../index';
import {
    REQUIREMENT_KIND,
    SOURCE,
    type Category,
    type Equipment,
    type Mission,
    type Requirement,
    type RequirementCategoryGroup,
} from '../../schema';

const catFighter: Category = {
    id: 'cat_fighter',
    name: '艦上戦闘機',
    order: 0,
    source: SOURCE.MASTER,
};
const catRadarSmall: Category = {
    id: 'cat_radar_s',
    name: '小型電探',
    order: 1,
    source: SOURCE.MASTER,
};
const catRadarLarge: Category = {
    id: 'cat_radar_l',
    name: '大型電探',
    order: 2,
    source: SOURCE.MASTER,
};
const catTorpedo: Category = {
    id: 'cat_torpedo',
    name: '魚雷',
    order: 3,
    source: SOURCE.MASTER,
};

const eq96Fighter: Equipment = {
    id: 'eq_96',
    name: '九六式艦戦',
    categoryId: catFighter.id,
    order: 0,
    source: SOURCE.MASTER,
};
const eq21Fighter: Equipment = {
    id: 'eq_21',
    name: '零式艦戦21型',
    categoryId: catFighter.id,
    order: 1,
    source: SOURCE.MASTER,
};
const eqSmallRadar: Equipment = {
    id: 'eq_radar_s',
    name: '13号対空電探',
    categoryId: catRadarSmall.id,
    order: 2,
    source: SOURCE.MASTER,
};
const eqTorpedo: Equipment = {
    id: 'eq_torpedo',
    name: '61cm三連装魚雷',
    categoryId: catTorpedo.id,
    order: 3,
    source: SOURCE.MASTER,
};

const groupRadar: RequirementCategoryGroup = {
    id: 'grp_radar',
    name: '電探系装備',
    order: 0,
    categoryIds: [catRadarSmall.id, catRadarLarge.id],
    source: SOURCE.MASTER,
};
const groupRadarAndFighter: RequirementCategoryGroup = {
    id: 'grp_radar_fighter',
    name: '電探艦戦複合',
    order: 1,
    categoryIds: [catRadarLarge.id, catFighter.id],
    source: SOURCE.MASTER,
};

const lookup: RequirementLookup = {
    categories: new Map([
        [catFighter.id, catFighter],
        [catRadarSmall.id, catRadarSmall],
        [catRadarLarge.id, catRadarLarge],
        [catTorpedo.id, catTorpedo],
    ]),
    equipments: new Map([
        [eq96Fighter.id, eq96Fighter],
        [eq21Fighter.id, eq21Fighter],
        [eqSmallRadar.id, eqSmallRadar],
        [eqTorpedo.id, eqTorpedo],
    ]),
    requirementCategoryGroups: new Map([
        [groupRadar.id, groupRadar],
        [groupRadarAndFighter.id, groupRadarAndFighter],
    ]),
};

function makeMission(id: string, reqs: Requirement[]): Mission {
    return {
        id,
        name: id,
        period: 'Weekly',
        order: 0,
        reqs,
        source: SOURCE.MASTER,
    };
}

describe('collectSelectedRequirementTargets / isRequirementOverlapping', () => {
    it('選択0件時はすべての要求がfalseになる', () => {
        const missions = [
            makeMission('m1', [
                {
                    kind: REQUIREMENT_KIND.EQUIPMENT,
                    id: eq96Fighter.id,
                    count: 1,
                },
            ]),
        ];
        const targets = collectSelectedRequirementTargets(
            { baseMission: null, auxiliaryMissions: [] },
            missions,
            lookup,
        );

        expect(
            isRequirementOverlapping(
                {
                    kind: REQUIREMENT_KIND.EQUIPMENT,
                    id: eq96Fighter.id,
                    count: 1,
                },
                targets,
                lookup,
            ),
        ).toBe(false);
        expect(
            isRequirementOverlapping(
                {
                    kind: REQUIREMENT_KIND.CATEGORY,
                    id: catFighter.id,
                    count: 1,
                },
                targets,
                lookup,
            ),
        ).toBe(false);
        expect(
            isRequirementOverlapping(
                {
                    kind: REQUIREMENT_KIND.CATEGORY_GROUP,
                    id: groupRadar.id,
                    count: 1,
                },
                targets,
                lookup,
            ),
        ).toBe(false);
    });

    it('同カテゴリの別装備同士はfalse、同じ個別装備同士はtrueになる', () => {
        const missions = [
            makeMission('m_fighter_96', [
                {
                    kind: REQUIREMENT_KIND.EQUIPMENT,
                    id: eq96Fighter.id,
                    count: 2,
                },
            ]),
        ];
        const targets = collectSelectedRequirementTargets(
            {
                baseMission: null,
                auxiliaryMissions: [{ missionId: 'm_fighter_96' }],
            },
            missions,
            lookup,
        );

        expect(
            isRequirementOverlapping(
                {
                    kind: REQUIREMENT_KIND.EQUIPMENT,
                    id: eq21Fighter.id,
                    count: 2,
                },
                targets,
                lookup,
            ),
        ).toBe(false);
        expect(
            isRequirementOverlapping(
                {
                    kind: REQUIREMENT_KIND.EQUIPMENT,
                    id: eq96Fighter.id,
                    count: 1,
                },
                targets,
                lookup,
            ),
        ).toBe(true);
    });

    it('個別装備とカテゴリ種別不問の相互重複がtrueになる', () => {
        const eqSelected = collectSelectedRequirementTargets(
            {
                baseMission: { missionId: 'm_eq' },
                auxiliaryMissions: [],
            },
            [
                makeMission('m_eq', [
                    {
                        kind: REQUIREMENT_KIND.EQUIPMENT,
                        id: eq96Fighter.id,
                        count: 1,
                    },
                ]),
            ],
            lookup,
        );

        expect(
            isRequirementOverlapping(
                {
                    kind: REQUIREMENT_KIND.CATEGORY,
                    id: catFighter.id,
                    count: 3,
                },
                eqSelected,
                lookup,
            ),
        ).toBe(true);
        expect(
            isRequirementOverlapping(
                {
                    kind: REQUIREMENT_KIND.CATEGORY,
                    id: catTorpedo.id,
                    count: 1,
                },
                eqSelected,
                lookup,
            ),
        ).toBe(false);
        expect(
            isRequirementOverlapping(
                {
                    kind: REQUIREMENT_KIND.CATEGORY_GROUP,
                    id: groupRadar.id,
                    count: 1,
                },
                eqSelected,
                lookup,
            ),
        ).toBe(false);

        const catSelected = collectSelectedRequirementTargets(
            {
                baseMission: null,
                auxiliaryMissions: [{ missionId: 'm_cat' }],
            },
            [
                makeMission('m_cat', [
                    {
                        kind: REQUIREMENT_KIND.CATEGORY,
                        id: catFighter.id,
                        count: 3,
                    },
                ]),
            ],
            lookup,
        );

        expect(
            isRequirementOverlapping(
                {
                    kind: REQUIREMENT_KIND.EQUIPMENT,
                    id: eq21Fighter.id,
                    count: 1,
                },
                catSelected,
                lookup,
            ),
        ).toBe(true);
        expect(
            isRequirementOverlapping(
                {
                    kind: REQUIREMENT_KIND.EQUIPMENT,
                    id: eqTorpedo.id,
                    count: 1,
                },
                catSelected,
                lookup,
            ),
        ).toBe(false);
        expect(
            isRequirementOverlapping(
                {
                    kind: REQUIREMENT_KIND.CATEGORY_GROUP,
                    id: groupRadarAndFighter.id,
                    count: 1,
                },
                catSelected,
                lookup,
            ),
        ).toBe(true);
        expect(
            isRequirementOverlapping(
                {
                    kind: REQUIREMENT_KIND.CATEGORY_GROUP,
                    id: groupRadar.id,
                    count: 1,
                },
                catSelected,
                lookup,
            ),
        ).toBe(false);
    });

    it('複合カテゴリグループと個別装備・カテゴリの相互重複がtrueになる', () => {
        const groupSelected = collectSelectedRequirementTargets(
            {
                baseMission: null,
                auxiliaryMissions: [{ missionId: 'm_group' }],
            },
            [
                makeMission('m_group', [
                    {
                        kind: REQUIREMENT_KIND.CATEGORY_GROUP,
                        id: groupRadar.id,
                        count: 2,
                    },
                ]),
            ],
            lookup,
        );

        expect(
            isRequirementOverlapping(
                {
                    kind: REQUIREMENT_KIND.EQUIPMENT,
                    id: eqSmallRadar.id,
                    count: 1,
                },
                groupSelected,
                lookup,
            ),
        ).toBe(true);
        expect(
            isRequirementOverlapping(
                {
                    kind: REQUIREMENT_KIND.CATEGORY,
                    id: catRadarLarge.id,
                    count: 1,
                },
                groupSelected,
                lookup,
            ),
        ).toBe(true);
        expect(
            isRequirementOverlapping(
                {
                    kind: REQUIREMENT_KIND.CATEGORY_GROUP,
                    id: groupRadarAndFighter.id,
                    count: 1,
                },
                groupSelected,
                lookup,
            ),
        ).toBe(true);
        expect(
            isRequirementOverlapping(
                {
                    kind: REQUIREMENT_KIND.EQUIPMENT,
                    id: eqTorpedo.id,
                    count: 1,
                },
                groupSelected,
                lookup,
            ),
        ).toBe(false);
        expect(
            isRequirementOverlapping(
                {
                    kind: REQUIREMENT_KIND.CATEGORY,
                    id: catTorpedo.id,
                    count: 1,
                },
                groupSelected,
                lookup,
            ),
        ).toBe(false);

        const eqRadarSelected = collectSelectedRequirementTargets(
            {
                baseMission: null,
                auxiliaryMissions: [{ missionId: 'm_radar_eq' }],
            },
            [
                makeMission('m_radar_eq', [
                    {
                        kind: REQUIREMENT_KIND.EQUIPMENT,
                        id: eqSmallRadar.id,
                        count: 1,
                    },
                ]),
            ],
            lookup,
        );

        expect(
            isRequirementOverlapping(
                {
                    kind: REQUIREMENT_KIND.CATEGORY_GROUP,
                    id: groupRadar.id,
                    count: 1,
                },
                eqRadarSelected,
                lookup,
            ),
        ).toBe(true);
        expect(
            isRequirementOverlapping(
                {
                    kind: REQUIREMENT_KIND.CATEGORY_GROUP,
                    id: 'grp_unknown',
                    count: 1,
                },
                eqRadarSelected,
                lookup,
            ),
        ).toBe(false);
    });

    it('ベース任務と複数の補助任務の要求が統合されて判定される', () => {
        const targets = collectSelectedRequirementTargets(
            {
                baseMission: { missionId: 'm_base' },
                auxiliaryMissions: [
                    { missionId: 'm_aux_1' },
                    { missionId: 'm_aux_2' },
                ],
            },
            [
                makeMission('m_base', [
                    {
                        kind: REQUIREMENT_KIND.EQUIPMENT,
                        id: eq96Fighter.id,
                        count: 1,
                    },
                ]),
                makeMission('m_aux_1', [
                    {
                        kind: REQUIREMENT_KIND.CATEGORY,
                        id: catTorpedo.id,
                        count: 1,
                    },
                ]),
                makeMission('m_aux_2', [
                    {
                        kind: REQUIREMENT_KIND.CATEGORY_GROUP,
                        id: groupRadar.id,
                        count: 1,
                    },
                ]),
            ],
            lookup,
        );

        expect(
            isRequirementOverlapping(
                {
                    kind: REQUIREMENT_KIND.EQUIPMENT,
                    id: eq96Fighter.id,
                    count: 1,
                },
                targets,
                lookup,
            ),
        ).toBe(true);
        expect(
            isRequirementOverlapping(
                {
                    kind: REQUIREMENT_KIND.EQUIPMENT,
                    id: eqTorpedo.id,
                    count: 1,
                },
                targets,
                lookup,
            ),
        ).toBe(true);
        expect(
            isRequirementOverlapping(
                {
                    kind: REQUIREMENT_KIND.EQUIPMENT,
                    id: eqSmallRadar.id,
                    count: 1,
                },
                targets,
                lookup,
            ),
        ).toBe(true);
    });

    it('存在しない任務IDと未登録装備要求が選択に含まれても無視し有効な要求のみ収集する', () => {
        const targets = collectSelectedRequirementTargets(
            {
                baseMission: { missionId: 'm_missing_base' },
                auxiliaryMissions: [
                    { missionId: 'm_missing_aux' },
                    { missionId: 'm_existing' },
                ],
            },
            [
                makeMission('m_existing', [
                    {
                        kind: REQUIREMENT_KIND.EQUIPMENT,
                        id: eq96Fighter.id,
                        count: 1,
                    },
                    {
                        kind: REQUIREMENT_KIND.EQUIPMENT,
                        id: 'eq_missing',
                        count: 1,
                    },
                ]),
            ],
            lookup,
        );

        expect([...targets.selectedEquipmentIds]).toEqual([eq96Fighter.id]);
        expect([...targets.selectedEquipmentCategoryIds]).toEqual([
            catFighter.id,
        ]);
        expect(targets.selectedAnyCategoryIds.size).toBe(0);
        expect(
            isRequirementOverlapping(
                {
                    kind: REQUIREMENT_KIND.EQUIPMENT,
                    id: eq96Fighter.id,
                    count: 1,
                },
                targets,
                lookup,
            ),
        ).toBe(true);
        expect(
            isRequirementOverlapping(
                {
                    kind: REQUIREMENT_KIND.EQUIPMENT,
                    id: 'eq_missing',
                    count: 1,
                },
                targets,
                lookup,
            ),
        ).toBe(false);
    });

    it('複合カテゴリに未登録カテゴリが混在する場合でも有効カテゴリのみ収集し未登録IDは重複しない', () => {
        const groupPartial: RequirementCategoryGroup = {
            id: 'grp_partial',
            name: '部分有効複合',
            order: 2,
            categoryIds: [catRadarSmall.id, 'cat_missing'],
            source: SOURCE.MASTER,
        };
        const groupOnlyMissing: RequirementCategoryGroup = {
            id: 'grp_only_missing',
            name: '未登録のみ複合',
            order: 3,
            categoryIds: ['cat_missing'],
            source: SOURCE.MASTER,
        };
        const customLookup: RequirementLookup = {
            categories: lookup.categories,
            equipments: lookup.equipments,
            requirementCategoryGroups: new Map([
                [groupPartial.id, groupPartial],
                [groupOnlyMissing.id, groupOnlyMissing],
            ]),
        };

        const targets = collectSelectedRequirementTargets(
            {
                baseMission: null,
                auxiliaryMissions: [{ missionId: 'm_partial' }],
            },
            [
                makeMission('m_partial', [
                    {
                        kind: REQUIREMENT_KIND.CATEGORY_GROUP,
                        id: groupPartial.id,
                        count: 1,
                    },
                ]),
            ],
            customLookup,
        );

        expect([...targets.selectedAnyCategoryIds]).toEqual([catRadarSmall.id]);
        expect(
            isRequirementOverlapping(
                {
                    kind: REQUIREMENT_KIND.CATEGORY,
                    id: 'cat_missing',
                    count: 1,
                },
                targets,
                customLookup,
            ),
        ).toBe(false);
        expect(
            isRequirementOverlapping(
                {
                    kind: REQUIREMENT_KIND.CATEGORY_GROUP,
                    id: groupOnlyMissing.id,
                    count: 1,
                },
                targets,
                customLookup,
            ),
        ).toBe(false);
    });

    it('所属カテゴリが未登録の個別装備は装備IDのみ収集しカテゴリ重複にはならない', () => {
        const eqOrphan: Equipment = {
            id: 'eq_orphan',
            name: '孤立装備',
            categoryId: 'cat_unregistered',
            order: 9,
            source: SOURCE.MASTER,
        };
        const customLookup: RequirementLookup = {
            categories: lookup.categories,
            equipments: new Map([
                ...lookup.equipments.entries(),
                [eqOrphan.id, eqOrphan],
            ]),
            requirementCategoryGroups: lookup.requirementCategoryGroups,
        };

        const targets = collectSelectedRequirementTargets(
            {
                baseMission: null,
                auxiliaryMissions: [{ missionId: 'm_orphan' }],
            },
            [
                makeMission('m_orphan', [
                    {
                        kind: REQUIREMENT_KIND.EQUIPMENT,
                        id: eqOrphan.id,
                        count: 1,
                    },
                ]),
            ],
            customLookup,
        );

        expect([...targets.selectedEquipmentIds]).toEqual([eqOrphan.id]);
        expect(targets.selectedEquipmentCategoryIds.size).toBe(0);
        expect(
            isRequirementOverlapping(
                {
                    kind: REQUIREMENT_KIND.EQUIPMENT,
                    id: eqOrphan.id,
                    count: 1,
                },
                targets,
                customLookup,
            ),
        ).toBe(true);
        expect(
            isRequirementOverlapping(
                {
                    kind: REQUIREMENT_KIND.CATEGORY,
                    id: 'cat_unregistered',
                    count: 1,
                },
                targets,
                customLookup,
            ),
        ).toBe(false);
    });

    it('共通カテゴリを持たない複合カテゴリ同士はfalseになる', () => {
        const groupDisjoint: RequirementCategoryGroup = {
            id: 'grp_disjoint',
            name: '魚雷単独複合',
            order: 4,
            categoryIds: [catTorpedo.id],
            source: SOURCE.MASTER,
        };
        const customLookup: RequirementLookup = {
            categories: lookup.categories,
            equipments: lookup.equipments,
            requirementCategoryGroups: new Map([
                ...lookup.requirementCategoryGroups.entries(),
                [groupDisjoint.id, groupDisjoint],
            ]),
        };

        const targets = collectSelectedRequirementTargets(
            {
                baseMission: null,
                auxiliaryMissions: [{ missionId: 'm_radar' }],
            },
            [
                makeMission('m_radar', [
                    {
                        kind: REQUIREMENT_KIND.CATEGORY_GROUP,
                        id: groupRadar.id,
                        count: 1,
                    },
                ]),
            ],
            customLookup,
        );

        expect(
            isRequirementOverlapping(
                {
                    kind: REQUIREMENT_KIND.CATEGORY_GROUP,
                    id: groupDisjoint.id,
                    count: 1,
                },
                targets,
                customLookup,
            ),
        ).toBe(false);
    });

    it('入力の選択情報・任務配列・targets・lookupを変更しない', () => {
        const selectedMissions = {
            baseMission: { missionId: 'm_base' },
            auxiliaryMissions: [{ missionId: 'm_aux' }],
        };
        const allMissions = [
            makeMission('m_base', [
                {
                    kind: REQUIREMENT_KIND.EQUIPMENT,
                    id: eq96Fighter.id,
                    count: 1,
                },
            ]),
            makeMission('m_aux', [
                {
                    kind: REQUIREMENT_KIND.CATEGORY_GROUP,
                    id: groupRadar.id,
                    count: 1,
                },
            ]),
        ];
        const eqReq: Requirement = {
            kind: REQUIREMENT_KIND.EQUIPMENT,
            id: eq96Fighter.id,
            count: 1,
        };
        const catReq: Requirement = {
            kind: REQUIREMENT_KIND.CATEGORY,
            id: catTorpedo.id,
            count: 1,
        };
        const grpReq: Requirement = {
            kind: REQUIREMENT_KIND.CATEGORY_GROUP,
            id: groupRadar.id,
            count: 1,
        };
        const before = structuredClone({
            selectedMissions,
            allMissions,
            eqReq,
            catReq,
            grpReq,
            categories: [...lookup.categories.entries()],
            equipments: [...lookup.equipments.entries()],
            groups: [...lookup.requirementCategoryGroups.entries()],
        });

        const targets = collectSelectedRequirementTargets(
            selectedMissions,
            allMissions,
            lookup,
        );
        const targetsBefore = structuredClone({
            selectedEquipmentIds: [...targets.selectedEquipmentIds],
            selectedEquipmentCategoryIds: [
                ...targets.selectedEquipmentCategoryIds,
            ],
            selectedAnyCategoryIds: [...targets.selectedAnyCategoryIds],
        });

        isRequirementOverlapping(eqReq, targets, lookup);
        isRequirementOverlapping(catReq, targets, lookup);
        isRequirementOverlapping(grpReq, targets, lookup);

        expect({
            selectedEquipmentIds: [...targets.selectedEquipmentIds],
            selectedEquipmentCategoryIds: [
                ...targets.selectedEquipmentCategoryIds,
            ],
            selectedAnyCategoryIds: [...targets.selectedAnyCategoryIds],
        }).toEqual(targetsBefore);
        expect({
            selectedMissions,
            allMissions,
            eqReq,
            catReq,
            grpReq,
            categories: [...lookup.categories.entries()],
            equipments: [...lookup.equipments.entries()],
            groups: [...lookup.requirementCategoryGroups.entries()],
        }).toEqual(before);
    });
});
