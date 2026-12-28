import { describe, it, expect } from 'vitest';
import {
    parseSelectionParams,
    buildSelectionSearch,
    buildSelectionUrl,
} from '../selectionUrl';

const VALID_IDS = new Set([
    'm1',
    'm2',
    'm3',
    'm4',
    'm5',
    'm6',
    'm7',
    'm8',
    'm9',
    'm10',
]);

describe('selectionUrl', () => {
    it('クエリ未指定ならhasParamsがfalseになる', () => {
        const parsed = parseSelectionParams('?foo=bar', VALID_IDS);
        expect(parsed.hasParams).toBe(false);
        expect(parsed.hasValidSelection).toBe(false);
        expect(parsed.warnings).toEqual([]);
    });

    it('選択状態から生成したURLを再解析すると同じ選択状態へ復元できる', () => {
        const baseUrl = 'https://app.sk44.jp/kancolle-scrap-manager/';

        const both = {
            baseMission: { missionId: 'm1' },
            auxiliaryMissions: [{ missionId: 'm2' }, { missionId: 'm3' }],
        };
        const bothSearch = buildSelectionSearch(both);
        expect(bothSearch).toBe('?base=m1&aux=m2,m3');
        expect(buildSelectionUrl(baseUrl, both)).toBe(
            `${baseUrl}${bothSearch}`,
        );
        expect(parseSelectionParams(bothSearch, VALID_IDS)).toEqual({
            hasParams: true,
            baseMission: { missionId: 'm1' },
            auxiliaryMissions: [{ missionId: 'm2' }, { missionId: 'm3' }],
            hasValidSelection: true,
            warnings: [],
        });

        const baseOnly = {
            baseMission: { missionId: 'm1' },
            auxiliaryMissions: [],
        };
        const baseOnlySearch = buildSelectionSearch(baseOnly);
        expect(baseOnlySearch).toBe('?base=m1');
        expect(parseSelectionParams(baseOnlySearch, VALID_IDS)).toEqual({
            hasParams: true,
            baseMission: { missionId: 'm1' },
            auxiliaryMissions: [],
            hasValidSelection: true,
            warnings: [],
        });

        const auxOnly = {
            baseMission: null,
            auxiliaryMissions: [
                { missionId: 'm1' },
                { missionId: 'm2' },
                { missionId: 'm3' },
                { missionId: 'm4' },
                { missionId: 'm5' },
                { missionId: 'm6' },
                { missionId: 'm7' },
                { missionId: 'm8' },
            ],
        };
        const auxOnlySearch = buildSelectionSearch(auxOnly);
        expect(auxOnlySearch).toBe('?aux=m1,m2,m3,m4,m5,m6,m7,m8');
        expect(parseSelectionParams(auxOnlySearch, VALID_IDS)).toEqual({
            hasParams: true,
            baseMission: null,
            auxiliaryMissions: auxOnly.auxiliaryMissions,
            hasValidSelection: true,
            warnings: [],
        });

        expect(
            buildSelectionUrl(baseUrl, {
                baseMission: null,
                auxiliaryMissions: [],
            }),
        ).toBe('');
    });

    it('重複は警告なしで除去され、無効IDや8件上限超過は個別に警告を返す', () => {
        const dedup = parseSelectionParams('?base=m1&aux=m1,m2,m2', VALID_IDS);
        expect(dedup.baseMission).toEqual({ missionId: 'm1' });
        expect(dedup.auxiliaryMissions).toEqual([{ missionId: 'm2' }]);
        expect(dedup.warnings).toEqual([]);

        const invalidBase = parseSelectionParams(
            '?base=m_unknown&aux=m1',
            VALID_IDS,
        );
        expect(invalidBase.hasValidSelection).toBe(true);
        expect(invalidBase.baseMission).toBeNull();
        expect(invalidBase.auxiliaryMissions).toEqual([{ missionId: 'm1' }]);
        expect(invalidBase.warnings).toHaveLength(1);

        const overflow = parseSelectionParams(
            '?base=m1&aux=m2,m3,m4,m5,m6,m7,m8,m9',
            VALID_IDS,
        );
        expect(overflow.hasValidSelection).toBe(true);
        expect(overflow.baseMission).toEqual({ missionId: 'm1' });
        expect(overflow.auxiliaryMissions).toHaveLength(7);
        expect(overflow.warnings).toHaveLength(1);
    });

    it('全件無効または空指定ならhasValidSelectionがfalseになり警告を返す', () => {
        const allInvalid = parseSelectionParams(
            '?base=m_nope&aux=m_gone',
            VALID_IDS,
        );
        expect(allInvalid.hasParams).toBe(true);
        expect(allInvalid.hasValidSelection).toBe(false);
        expect(allInvalid.warnings.length).toBeGreaterThan(0);

        const emptyAux = parseSelectionParams('?aux=', VALID_IDS);
        expect(emptyAux.hasParams).toBe(true);
        expect(emptyAux.hasValidSelection).toBe(false);
        expect(emptyAux.warnings.length).toBeGreaterThan(0);
    });
});
