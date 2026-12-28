import { describe, it, expect } from 'vitest';
import { buildLlmsTxt } from '../aiContext';
import categoriesJson from '../../data/categories.json';
import groupsJson from '../../data/requirementCategoryGroups.json';
import equipmentsJson from '../../data/equipments.json';
import missionsJson from '../../data/missions.json';
import metadataJson from '../../data/masterDataMetadata.json';
import {
    REQUIREMENT_KIND,
    type PersistedCategory,
    type PersistedEquipment,
    type PersistedMission,
    type PersistedRequirementCategoryGroup,
} from '../../schema';

describe('aiContext', () => {
    it('buildLlmsTxtが装備・カテゴリ・複合カテゴリの名前解決と複合カテゴリ内訳を出力する', () => {
        const text = buildLlmsTxt({
            siteUrl: 'https://example.com/app/',
            updatedAt: '2026-12-28',
            categories: [
                { id: 'c_small', name: '小型電探', order: 1 },
                { id: 'c_large', name: '大型電探', order: 2 },
                { id: 'c_mg', name: '対空機銃', order: 3 },
            ],
            requirementCategoryGroups: [
                {
                    id: 'g_radar',
                    name: '電探系装備',
                    categoryIds: ['c_small', 'c_large'],
                    order: 1,
                },
            ],
            equipments: [
                {
                    id: 'e_25mm',
                    name: '25mm単装機銃',
                    categoryId: 'c_mg',
                    order: 100,
                },
            ],
            missions: [
                {
                    id: 'm_test',
                    name: 'テスト任務',
                    period: 'Weekly',
                    order: 0,
                    reqs: [
                        {
                            kind: REQUIREMENT_KIND.EQUIPMENT,
                            id: 'e_25mm',
                            count: 2,
                        },
                        {
                            kind: REQUIREMENT_KIND.CATEGORY,
                            id: 'c_mg',
                            count: 3,
                        },
                        {
                            kind: REQUIREMENT_KIND.CATEGORY_GROUP,
                            id: 'g_radar',
                            count: 1,
                        },
                    ],
                },
            ],
        });

        expect(text).toContain('https://example.com/app/');
        expect(text).toContain('2026-12-28');
        expect(text).toContain('- 電探系装備 (g_radar): 小型電探 / 大型電探');
        expect(text).toContain(
            '- m_test | テスト任務 | 25mm単装機銃[対空機銃]×2, 対空機銃(種別不問)×3, 電探系装備(複合カテゴリ・種別不問)×1',
        );
    });

    it('実マスタデータの全公式任務と複合カテゴリが漏れなく出力される', () => {
        const missions = missionsJson.missions as PersistedMission[];
        const groups =
            groupsJson.requirementCategoryGroups as PersistedRequirementCategoryGroup[];

        const text = buildLlmsTxt({
            siteUrl: 'https://app.sk44.jp/kancolle-scrap-manager/',
            updatedAt: metadataJson.updatedAt,
            categories: categoriesJson.categories as PersistedCategory[],
            requirementCategoryGroups: groups,
            equipments: equipmentsJson.equipments as PersistedEquipment[],
            missions,
        });

        expect(text).toContain(`${missions.length}件`);
        for (const group of groups) {
            expect(text).toContain(`${group.name} (${group.id}):`);
        }
        for (const mission of missions) {
            expect(text).toContain(`- ${mission.id} | ${mission.name} | `);
        }
    });
});
