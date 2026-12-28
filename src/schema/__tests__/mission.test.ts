import { describe, it, expect } from 'vitest';
import { selectedMissionsSchema } from '../mission';

describe('selectedMissionsSchema', () => {
    it('countを持たない新形式とcount付きの旧形式を受理し、旧形式のcountを除去する', () => {
        const current = selectedMissionsSchema.safeParse({
            baseMission: { missionId: 'm_ms_fd7' },
            auxiliaryMissions: [{ missionId: 'm_ms_fw2' }],
        });
        expect(current.success).toBe(true);
        if (current.success) {
            expect(current.data).toEqual({
                baseMission: { missionId: 'm_ms_fd7' },
                auxiliaryMissions: [{ missionId: 'm_ms_fw2' }],
            });
        }

        const legacyWithBase = selectedMissionsSchema.safeParse({
            baseMission: { missionId: 'm_ms_fd7', count: 3 },
            auxiliaryMissions: [{ missionId: 'm_ms_fw2', count: 1 }],
        });
        expect(legacyWithBase.success).toBe(true);
        if (legacyWithBase.success) {
            expect(legacyWithBase.data).toEqual({
                baseMission: { missionId: 'm_ms_fd7' },
                auxiliaryMissions: [{ missionId: 'm_ms_fw2' }],
            });
            expect('count' in (legacyWithBase.data?.baseMission ?? {})).toBe(
                false,
            );
        }

        const legacyWithoutBase = selectedMissionsSchema.safeParse({
            baseMission: null,
            auxiliaryMissions: [{ missionId: 'm_ms_fw2', count: 2 }],
        });
        expect(legacyWithoutBase.success).toBe(true);
        if (legacyWithoutBase.success) {
            expect(legacyWithoutBase.data).toEqual({
                baseMission: null,
                auxiliaryMissions: [{ missionId: 'm_ms_fw2' }],
            });
        }
    });
});
