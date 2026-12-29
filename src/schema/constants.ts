/**
 * 定数定義
 * アプリ全体で使用する列挙型・制限値・キー名
 */

export const APP_META = {
    NAME: '艦これ 工廠任務廃棄マネージャー',
    REPOSITORY_URL: 'https://github.com/sakashita44/kancolle-scrap-manager',
    REPOSITORY_SLUG: 'sakashita44/kancolle-scrap-manager',
} as const;

export const FILTER_ALL = 'ALL' as const;

export const SELECTION_QUERY_PARAMS = {
    BASE: 'base',
    AUX: 'aux',
} as const;

// --- スキーマバージョン ---

export const SCHEMA_VERSION = '2.0.0';

// --- 周期 ---

export const PERIOD = {
    DAILY: 'Daily',
    WEEKLY: 'Weekly',
    MONTHLY: 'Monthly',
    QUARTERLY: 'Quarterly',
    YEARLY: 'Yearly',
    ONE_TIME: 'OneTime',
} as const;

export type Period = (typeof PERIOD)[keyof typeof PERIOD];

export const PERIOD_ORDER = [
    'Daily',
    'Weekly',
    'Monthly',
    'Quarterly',
    'Yearly',
    'OneTime',
] as const satisfies readonly Period[];

// --- 要求装備の種別 ---

export const REQUIREMENT_KIND = {
    CATEGORY: 'category',
    EQUIPMENT: 'equipment',
    CATEGORY_GROUP: 'categoryGroup',
} as const;

export type RequirementKind =
    (typeof REQUIREMENT_KIND)[keyof typeof REQUIREMENT_KIND];

// --- データソース ---

export const SOURCE = {
    MASTER: 'master',
    USER: 'user',
} as const;

export type Source = (typeof SOURCE)[keyof typeof SOURCE];

// --- 告知（バナー）の重要度 ---

export const NOTICE_TYPE = {
    CRITICAL: 'critical',
    ERROR: 'error',
    WARNING: 'warning',
    INFO: 'info',
} as const;

export type NoticeType = (typeof NOTICE_TYPE)[keyof typeof NOTICE_TYPE];

export const NOTICE_TYPE_VALUES = [
    NOTICE_TYPE.CRITICAL,
    NOTICE_TYPE.ERROR,
    NOTICE_TYPE.WARNING,
    NOTICE_TYPE.INFO,
] as const;

// --- IDプレフィックス ---

export const ID_PREFIX = {
    MASTER_CATEGORY: 'm_cat_',
    MASTER_REQUIREMENT_CATEGORY_GROUP: 'm_rcg_',
    MASTER_EQUIPMENT: 'm_eq_',
    MASTER_MISSION: 'm_ms_',
    USER_CATEGORY: 'u_cat_',
    USER_EQUIPMENT: 'u_eq_',
    USER_MISSION: 'u_ms_',
    USER_MEMO: 'u_memo_',
} as const;

// --- ストレージキー ---

export const STORAGE_KEYS = {
    USER_CATEGORIES: 'ksp_user_categories',
    USER_EQUIPMENTS: 'ksp_user_equipments',
    USER_MISSIONS: 'ksp_user_missions',
    CLEARED_MISSIONS: 'ksp_cleared_missions',
    SCRAP_MEMOS: 'ksp_scrap_memos',
    SELECTED_MISSIONS: 'ksp_selected_missions',
    ABOUT_SHOWN: 'ksp_about_shown',
    READ_NOTICE_IDS: 'ksp_read_notice_ids',
    FILTER_PERIOD: 'ksp_filter_period',
    FILTER_CATEGORY: 'ksp_filter_category',
    FILTER_HIDE_CLEARED: 'ksp_filter_hide_cleared',
    THEME: 'ksp_theme',
} as const;

// --- 制限値 ---

export const LIMITS = {
    EQUIPMENT_NAME_MAX: 40,
    CATEGORY_NAME_MAX: 20,
    MISSION_NAME_MAX: 50,
    REQUIREMENT_COUNT_MIN: 1,
    REQUIREMENT_COUNT_MAX: 30,
    REQUIREMENTS_PER_MISSION_MAX: 10,
    SELECTED_MISSIONS_MAX: 8,
    MEMO_MAX: 10,
    MEMO_TITLE_MAX: 30,
    MEMO_MISSIONS_MAX: 8,
    MEMO_ENTRIES_MAX: 30,
    MEMO_COUNT_MIN: 0,
    MEMO_COUNT_MAX: 999,
} as const;
