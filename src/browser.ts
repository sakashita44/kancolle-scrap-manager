import { STORAGE_KEYS } from './schema';

export type ThemeMode = 'light' | 'dark';

/** Vite の `import.meta.env.BASE_URL` を `window.location.origin` 基準で解決した絶対 URL 文字列を返す（相対パスの場合はオリジンルート基準になる）。 */
export function getAppBaseUrl(): string {
    return new URL(import.meta.env.BASE_URL, window.location.origin).toString();
}

/**
 * 現在の URL から指定された 2 つのクエリパラメータのみを削除する。
 * `window.history.replaceState(null, '', ...)` を用いるため履歴エントリは増やさず、既存の `history.state` は `null` に置き換わる。他のクエリパラメータとハッシュは保持する。
 */
export function clearSelectionQueryParams(
    baseParam: string,
    auxParam: string,
): void {
    const url = new URL(window.location.href);
    url.searchParams.delete(baseParam);
    url.searchParams.delete(auxParam);
    const cleanUrl = `${url.pathname}${url.search}${url.hash}`;
    window.history.replaceState(null, '', cleanUrl);
}
/** `localStorage`（`STORAGE_KEYS.THEME`）に有効なテーマ値（`'light'` / `'dark'`）が保存されているかを返す。ストレージ参照で例外が発生した場合は `false` を返す。 */
export function hasStoredTheme(): boolean {
    try {
        const stored = window.localStorage.getItem(STORAGE_KEYS.THEME);
        return stored === 'light' || stored === 'dark';
    } catch {
        return false;
    }
}

/**
 * `localStorage` の保存値（`'light'` / `'dark'` のみ有効）→ `prefers-color-scheme: dark` → `'light'` の優先順で初期テーマを返す。
 * ストレージ参照や `matchMedia` で例外が発生した場合は `'light'` を返す。
 */
export function getInitialTheme(): ThemeMode {
    try {
        const stored = window.localStorage.getItem(STORAGE_KEYS.THEME);
        if (stored === 'light' || stored === 'dark') return stored;
    } catch {
        return 'light';
    }
    try {
        return window.matchMedia('(prefers-color-scheme: dark)').matches
            ? 'dark'
            : 'light';
    } catch {
        return 'light';
    }
}

/**
 * `document.documentElement` の `dark` クラスを切り替え、`localStorage`（`STORAGE_KEYS.THEME`）へ保存する。
 * ストレージ保存に失敗した場合も例外は投げず、DOM 上の切替は維持する。
 */
export function applyTheme(theme: ThemeMode): void {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
        window.localStorage.setItem(STORAGE_KEYS.THEME, theme);
    } catch {
        // 保存不可環境でも画面上の切替は維持する
    }
}
