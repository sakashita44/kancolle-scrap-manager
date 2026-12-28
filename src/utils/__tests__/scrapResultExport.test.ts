import { describe, it, expect } from 'vitest';
import { buildScrapResultExport } from '../scrapResultExport';
import {
    REQUIREMENT_KIND,
    SOURCE,
    type Category,
    type Equipment,
    type Mission,
    type RequirementCategoryGroup,
} from '../../schema';

const categoryMap = new Map<string, Category>([
    [
        'm_cat_mg',
        { id: 'm_cat_mg', name: '対空機銃', order: 1, source: SOURCE.MASTER },
    ],
    [
        'm_cat_gun',
        {
            id: 'm_cat_gun',
            name: '小口径主砲',
            order: 2,
            source: SOURCE.MASTER,
        },
    ],
]);

const equipmentMap = new Map<string, Equipment>([
    [
        'm_eq_25mm',
        {
            id: 'm_eq_25mm',
            name: '25mm単装機銃',
            categoryId: 'm_cat_mg',
            order: 100,
            source: SOURCE.MASTER,
        },
    ],
]);

const groupMap = new Map<string, RequirementCategoryGroup>([
    [
        'm_rcg_radar',
        {
            id: 'm_rcg_radar',
            name: '電探系装備',
            categoryIds: [],
            order: 1,
            source: SOURCE.MASTER,
        },
    ],
]);

const masterMission: Mission = {
    id: 'm_ms_fw2',
    name: '対空機銃量産',
    period: 'Weekly',
    order: 0,
    source: SOURCE.MASTER,
    reqs: [{ kind: REQUIREMENT_KIND.CATEGORY, id: 'm_cat_mg', count: 6 }],
};

const userMission: Mission = {
    id: 'u_ms_custom',
    name: '独自任務',
    period: 'OneTime',
    order: 0,
    source: SOURCE.USER,
    reqs: [
        { kind: REQUIREMENT_KIND.EQUIPMENT, id: 'm_eq_25mm', count: 2 },
        { kind: REQUIREMENT_KIND.CATEGORY, id: 'm_cat_gun', count: 3 },
        { kind: REQUIREMENT_KIND.CATEGORY_GROUP, id: 'm_rcg_radar', count: 1 },
    ],
};

const missionMap = new Map<string, Mission>([
    [masterMission.id, masterMission],
    [userMission.id, userMission],
]);

describe('scrapResultExport', () => {
    it('選択任務・廃棄リスト・比較4状態・警告・再現用URLを整形して出力する', () => {
        const exported = buildScrapResultExport({
            appVersion: '2.3.0',
            masterDataUpdatedAt: '2026-12-28',
            selectionUrl: 'https://example.com/?base=u_ms_custom&aux=m_ms_fw2',
            baseMission: { missionId: 'u_ms_custom' },
            auxiliaryMissions: [{ missionId: 'm_ms_fw2' }],
            missionMap,
            equipmentMap,
            categoryMap,
            requirementCategoryGroupMap: groupMap,
            scrapList: [
                {
                    targetKind: REQUIREMENT_KIND.EQUIPMENT,
                    targetId: 'm_eq_25mm',
                    name: '25mm単装機銃',
                    categoryName: '対空機銃',
                    count: 2,
                },
                {
                    targetKind: REQUIREMENT_KIND.CATEGORY,
                    targetId: 'm_cat_mg',
                    name: '対空機銃（種別不問）',
                    categoryName: '対空機銃',
                    count: 4,
                },
            ],
            comparison: [
                {
                    targetKind: REQUIREMENT_KIND.CATEGORY,
                    targetId: 'm_cat_mg',
                    name: '対空機銃（種別不問）',
                    categoryName: '対空機銃',
                    count: 6,
                    baseCount: 6,
                    auxiliaryCount: 2,
                    difference: -4,
                    status: 'insufficient',
                },
                {
                    targetKind: REQUIREMENT_KIND.EQUIPMENT,
                    targetId: 'm_eq_25mm',
                    name: '25mm単装機銃',
                    categoryName: '対空機銃',
                    count: 2,
                    baseCount: 2,
                    auxiliaryCount: 2,
                    difference: 0,
                    status: 'sufficient',
                },
                {
                    targetKind: REQUIREMENT_KIND.CATEGORY,
                    targetId: 'm_cat_gun',
                    name: '小口径主砲（種別不問）',
                    categoryName: '小口径主砲',
                    count: 2,
                    baseCount: 2,
                    auxiliaryCount: 4,
                    difference: 2,
                    status: 'sufficient',
                },
                {
                    targetKind: REQUIREMENT_KIND.CATEGORY_GROUP,
                    targetId: 'm_rcg_radar',
                    name: '電探系装備（種別不問）',
                    categoryName: '電探系装備',
                    count: 1,
                    baseCount: 0,
                    auxiliaryCount: 1,
                    difference: 1,
                    status: 'excess',
                },
            ],
            warnings: [
                { type: 'warning', message: '警告A' },
                { type: 'warning', message: '警告A' },
            ],
        });

        expect(exported).toEqual({
            appVersion: '2.3.0',
            masterDataUpdatedAt: '2026-12-28',
            selectionUrl: 'https://example.com/?base=u_ms_custom&aux=m_ms_fw2',
            selectedMissions: {
                base: {
                    id: 'u_ms_custom',
                    name: '独自任務',
                    period: 'OneTime',
                    source: SOURCE.USER,
                    reqs: [
                        {
                            kind: REQUIREMENT_KIND.EQUIPMENT,
                            id: 'm_eq_25mm',
                            name: '25mm単装機銃',
                            count: 2,
                        },
                        {
                            kind: REQUIREMENT_KIND.CATEGORY,
                            id: 'm_cat_gun',
                            name: '小口径主砲',
                            count: 3,
                        },
                        {
                            kind: REQUIREMENT_KIND.CATEGORY_GROUP,
                            id: 'm_rcg_radar',
                            name: '電探系装備',
                            count: 1,
                        },
                    ],
                },
                auxiliary: [
                    {
                        id: 'm_ms_fw2',
                        name: '対空機銃量産',
                        period: 'Weekly',
                        source: SOURCE.MASTER,
                    },
                ],
            },
            scrapList: [
                {
                    kind: REQUIREMENT_KIND.EQUIPMENT,
                    id: 'm_eq_25mm',
                    name: '25mm単装機銃',
                    category: '対空機銃',
                    count: 2,
                },
                {
                    kind: REQUIREMENT_KIND.CATEGORY,
                    id: 'm_cat_mg',
                    name: '対空機銃',
                    category: '対空機銃',
                    count: 4,
                },
            ],
            totalScrapCount: 6,
            baseComparison: [
                {
                    kind: REQUIREMENT_KIND.CATEGORY,
                    id: 'm_cat_mg',
                    name: '対空機銃',
                    baseCount: 6,
                    auxiliaryCount: 2,
                    difference: -4,
                    status: 'insufficient',
                },
                {
                    kind: REQUIREMENT_KIND.EQUIPMENT,
                    id: 'm_eq_25mm',
                    name: '25mm単装機銃',
                    baseCount: 2,
                    auxiliaryCount: 2,
                    difference: 0,
                    status: 'exact',
                },
                {
                    kind: REQUIREMENT_KIND.CATEGORY,
                    id: 'm_cat_gun',
                    name: '小口径主砲',
                    baseCount: 2,
                    auxiliaryCount: 4,
                    difference: 2,
                    status: 'surplus',
                },
                {
                    kind: REQUIREMENT_KIND.CATEGORY_GROUP,
                    id: 'm_rcg_radar',
                    name: '電探系装備',
                    baseCount: 0,
                    auxiliaryCount: 1,
                    difference: 1,
                    status: 'excess',
                },
            ],
            warnings: ['警告A'],
        });
    });

    it('ベース任務未選択時はbaseComparisonを省略する', () => {
        const exported = buildScrapResultExport({
            appVersion: '2.3.0',
            masterDataUpdatedAt: '2026-12-28',
            selectionUrl: 'https://example.com/?aux=m_ms_fw2',
            baseMission: null,
            auxiliaryMissions: [{ missionId: 'm_ms_fw2' }],
            missionMap,
            equipmentMap,
            categoryMap,
            requirementCategoryGroupMap: groupMap,
            scrapList: [],
            comparison: [],
            warnings: [],
        });

        expect(exported.baseComparison).toBeUndefined();
        expect(exported.selectedMissions.base).toBeNull();
        expect(exported.selectedMissions.auxiliary[0].reqs).toBeUndefined();
    });
});
