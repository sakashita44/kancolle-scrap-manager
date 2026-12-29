import { useCallback, useEffect, useState } from 'react';

const DEFAULT_DURATION_MS = 2500;

/**
 * 一時的なトーストメッセージを管理するフック。
 * - `showToast` を連続して呼んだ場合はキューイングせずメッセージを上書きし、表示タイマーを `durationMs`（既定 2500ms）で再開始する。
 * - アンマウント時に未完了のタイマーを解除する。
 */
export function useToast(durationMs: number = DEFAULT_DURATION_MS): {
    toastMessage: string | null;
    showToast: (message: string) => void;
} {
    // React の useState は Object.is で同一値の更新をスキップするため、
    // 同一メッセージの連続呼び出しでもタイマーが再開始されるよう、毎回新しいオブジェクトを状態へ設定する。
    const [toast, setToast] = useState<{ message: string } | null>(null);

    const showToast = useCallback((message: string) => {
        setToast({ message });
    }, []);

    useEffect(() => {
        if (!toast) return;
        const timer = window.setTimeout(() => {
            setToast(null);
        }, durationMs);
        return () => window.clearTimeout(timer);
    }, [toast, durationMs]);

    return { toastMessage: toast?.message ?? null, showToast };
}
