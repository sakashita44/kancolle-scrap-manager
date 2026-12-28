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
const entries = (...ids: string[]) => ids.map((missionId) => ({ missionId }));

describe('selectionUrl', () => {
    it('クエリ未指定ならhasParamsがfalseになる', () => {
        expect(parseSelectionParams('?foo=bar', VALID_IDS)).toMatchObject({
            hasParams: false,
            hasValidSelection: false,
            warnings: [],
        });
    });

    it('選択状態から生成したURLを再解析すると同じ選択状態へ復元できる', () => {
        const baseUrl = 'https://app.sk44.jp/kancolle-scrap-manager/';

        const both = {
            baseMission: { missionId: 'm1' },
            auxiliaryMissions: entries('m2', 'm3'),
        };
        const bothSearch = buildSelectionSearch(both);
        expect(bothSearch).toBe('?base=m1&aux=m2,m3');
        expect(buildSelectionUrl(baseUrl, both)).toBe(
            `${baseUrl}${bothSearch}`,
        );
        expect(parseSelectionParams(bothSearch, VALID_IDS)).toEqual({
            hasParams: true,
            ...both,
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
            ...baseOnly,
            hasValidSelection: true,
            warnings: [],
        });

        const auxOnly = {
            baseMission: null,
            auxiliaryMissions: entries(
                'm1',
                'm2',
                'm3',
                'm4',
                'm5',
                'm6',
                'm7',
                'm8',
            ),
        };
        const auxOnlySearch = buildSelectionSearch(auxOnly);
        expect(auxOnlySearch).toBe('?aux=m1,m2,m3,m4,m5,m6,m7,m8');
        expect(parseSelectionParams(auxOnlySearch, VALID_IDS)).toEqual({
            hasParams: true,
            ...auxOnly,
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
        expect(
            parseSelectionParams('?base=m1&aux=m1,m2,m2', VALID_IDS),
        ).toMatchObject({
            baseMission: { missionId: 'm1' },
            auxiliaryMissions: entries('m2'),
            warnings: [],
        });

        const invalidBase = parseSelectionParams(
            '?base=m_unknown&aux=m1',
            VALID_IDS,
        );
        expect(invalidBase).toMatchObject({
            hasValidSelection: true,
            baseMission: null,
            auxiliaryMissions: entries('m1'),
        });
        expect(invalidBase.warnings).toHaveLength(1);
        expect(invalidBase.warnings[0]).toContain('m_unknown');

        const invalidAux = parseSelectionParams(
            '?base=m1&aux=m_gone',
            VALID_IDS,
        );
        expect(invalidAux).toMatchObject({
            hasValidSelection: true,
            baseMission: { missionId: 'm1' },
            auxiliaryMissions: [],
        });
        expect(invalidAux.warnings).toHaveLength(1);
        expect(invalidAux.warnings[0]).toContain('m_gone');

        const overflow = parseSelectionParams(
            '?base=m1&aux=m2,m3,m4,m5,m6,m7,m8,m9',
            VALID_IDS,
        );
        expect(overflow).toMatchObject({
            hasValidSelection: true,
            baseMission: { missionId: 'm1' },
            auxiliaryMissions: entries(
                'm2',
                'm3',
                'm4',
                'm5',
                'm6',
                'm7',
                'm8',
            ),
        });
        expect(overflow.warnings).toHaveLength(1);
    });

    it('全件無効または空指定ならhasValidSelectionがfalseになり警告を返す', () => {
        const allInvalid = parseSelectionParams(
            '?base=m_nope&aux=m_gone',
            VALID_IDS,
        );
        expect(allInvalid).toMatchObject({
            hasParams: true,
            hasValidSelection: false,
        });
        expect(allInvalid.warnings.join(' ')).toContain('m_nope');
        expect(allInvalid.warnings.join(' ')).toContain('m_gone');

        const emptyAux = parseSelectionParams('?aux=', VALID_IDS);
        expect(emptyAux).toMatchObject({
            hasParams: true,
            hasValidSelection: false,
        });
        expect(emptyAux.warnings.length).toBeGreaterThan(0);
    });
});
