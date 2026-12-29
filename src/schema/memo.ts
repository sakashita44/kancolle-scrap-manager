import { z } from 'zod/v4';
import { memoIdSchema, missionIdSchema, safeString } from './base';
import { LIMITS, REQUIREMENT_KIND } from './constants';

const memoEntryCountSchema = z
    .number({ error: 'カウントは必須です' })
    .int('カウントは整数である必要があります')
    .min(
        LIMITS.MEMO_COUNT_MIN,
        `カウントは${LIMITS.MEMO_COUNT_MIN}以上である必要があります`,
    )
    .max(
        LIMITS.MEMO_COUNT_MAX,
        `カウントは${LIMITS.MEMO_COUNT_MAX}以下である必要があります`,
    );

export const memoEntrySchema = z
    .object({
        kind: z.enum(
            [
                REQUIREMENT_KIND.EQUIPMENT,
                REQUIREMENT_KIND.CATEGORY,
                REQUIREMENT_KIND.CATEGORY_GROUP,
            ],
            {
                error: 'kindはequipment、category、categoryGroupのいずれかである必要があります',
            },
        ),
        id: z.string({ error: '対象IDは必須です' }).min(1, '対象IDは必須です'),
        count: memoEntryCountSchema,
    })
    .strict();

export type MemoEntry = z.infer<typeof memoEntrySchema>;

export const persistedScrapMemoSchema = z
    .object({
        id: memoIdSchema,
        title: safeString.max(
            LIMITS.MEMO_TITLE_MAX,
            `メモ名は${LIMITS.MEMO_TITLE_MAX}文字以内にしてください`,
        ),
        missionIds: z
            .array(missionIdSchema)
            .max(
                LIMITS.MEMO_MISSIONS_MAX,
                `登録できる任務は最大${LIMITS.MEMO_MISSIONS_MAX}件までです`,
            )
            .refine((ids) => ids.length === new Set(ids).size, {
                message: '任務IDが重複しています',
            }),
        entries: z
            .array(memoEntrySchema)
            .max(
                LIMITS.MEMO_ENTRIES_MAX,
                `登録できる装備項目は最大${LIMITS.MEMO_ENTRIES_MAX}件までです`,
            )
            .refine(
                (entries) => {
                    const keys = entries.map((e) => `${e.kind}:${e.id}`);
                    return keys.length === new Set(keys).size;
                },
                { message: '装備項目が重複しています' },
            ),
    })
    .strict();

export type PersistedScrapMemo = z.infer<typeof persistedScrapMemoSchema>;

export const scrapMemosArraySchema = z
    .array(persistedScrapMemoSchema)
    .max(LIMITS.MEMO_MAX, `メモは最大${LIMITS.MEMO_MAX}件までです`)
    .refine(
        (arr) => {
            const ids = arr.map((m) => m.id);
            return ids.length === new Set(ids).size;
        },
        { message: 'メモIDが重複しています' },
    );

export const scrapMemosDataSchema = z.object({
    version: z.string(),
    memos: scrapMemosArraySchema,
});

export type ScrapMemosData = z.infer<typeof scrapMemosDataSchema>;
