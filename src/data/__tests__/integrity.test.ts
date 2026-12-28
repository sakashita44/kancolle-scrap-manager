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
});
