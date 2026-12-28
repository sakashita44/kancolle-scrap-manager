import { describe, it, expect } from 'vitest';
import {
    categoriesDataSchema,
    equipmentsDataSchema,
    missionsDataSchema,
    requirementCategoryGroupsDataSchema,
    noticesDataSchema,
} from '../../schema';
import { validateMasterDataIntegrity, type MasterData } from '../integrity';
import categoriesJson from '../categories.json';
import equipmentsJson from '../equipments.json';
import missionsJson from '../missions.json';
import requirementCategoryGroupsJson from '../requirementCategoryGroups.json';
import noticesJson from '../notices.json';

describe('同梱データの整合性', () => {
    it('マスタ4ファイルがZodスキーマを通過する', () => {
        expect(() => categoriesDataSchema.parse(categoriesJson)).not.toThrow();
        expect(() => equipmentsDataSchema.parse(equipmentsJson)).not.toThrow();
        expect(() => missionsDataSchema.parse(missionsJson)).not.toThrow();
        expect(() =>
            requirementCategoryGroupsDataSchema.parse(
                requirementCategoryGroupsJson,
            ),
        ).not.toThrow();
    });

    it('マスタ4ファイルに参照整合性・ID一意性の違反が存在しない', () => {
        const masterData: MasterData = {
            categories: categoriesJson.categories,
            equipments: equipmentsJson.equipments,
            missions: missionsJson.missions as MasterData['missions'],
            requirementCategoryGroups:
                requirementCategoryGroupsJson.requirementCategoryGroups,
        };
        expect(validateMasterDataIntegrity(masterData)).toEqual([]);
    });

    it('notices.jsonがZodスキーマを通過する', () => {
        expect(() => noticesDataSchema.parse(noticesJson)).not.toThrow();
    });

    it.each([
        [
            'ID重複',
            {
                categories: [{ id: 'm_cat_a' }, { id: 'm_cat_a' }],
                equipments: [],
                missions: [],
                requirementCategoryGroups: [],
            },
            ['m_cat_a'],
        ],
        [
            '装備の未登録カテゴリ参照',
            {
                categories: [{ id: 'm_cat_a' }],
                equipments: [{ id: 'm_eq_1', categoryId: 'm_cat_missing' }],
                missions: [],
                requirementCategoryGroups: [],
            },
            ['m_cat_missing'],
        ],
        [
            '要求カテゴリグループの未登録カテゴリ参照',
            {
                categories: [{ id: 'm_cat_a' }],
                equipments: [],
                missions: [],
                requirementCategoryGroups: [
                    { id: 'm_rcg_1', categoryIds: ['m_cat_missing'] },
                ],
            },
            ['m_cat_missing'],
        ],
        [
            '任務の未登録要求参照（3種別）',
            {
                categories: [{ id: 'm_cat_a' }],
                equipments: [{ id: 'm_eq_1', categoryId: 'm_cat_a' }],
                missions: [
                    {
                        id: 'm_ms_1',
                        name: 'テスト任務',
                        reqs: [
                            { kind: 'equipment', id: 'm_eq_missing' },
                            { kind: 'category', id: 'm_cat_missing' },
                            { kind: 'categoryGroup', id: 'm_rcg_missing' },
                        ],
                    },
                ],
                requirementCategoryGroups: [],
            },
            ['m_eq_missing', 'm_cat_missing', 'm_rcg_missing'],
        ],
    ] satisfies [string, MasterData, string[]][])(
        'validateMasterDataIntegrityが%sを検出する',
        (_label, invalidData, expectedTokens) => {
            const errors = validateMasterDataIntegrity(invalidData);
            const joined = errors.join(' ');
            for (const token of expectedTokens) {
                expect(joined).toContain(token);
            }
        },
    );
});
