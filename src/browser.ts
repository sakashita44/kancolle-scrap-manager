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
