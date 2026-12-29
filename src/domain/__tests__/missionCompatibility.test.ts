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
});
