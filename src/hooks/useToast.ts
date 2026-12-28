import { useCallback, useEffect, useRef, useState } from 'react';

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
    const [toastMessage, setToastMessage] = useState<string | null>(null);
    const timerRef = useRef<number | null>(null);

    const showToast = useCallback(
        (message: string) => {
            setToastMessage(message);
            if (timerRef.current !== null) {
                window.clearTimeout(timerRef.current);
            }
            timerRef.current = window.setTimeout(() => {
                setToastMessage(null);
                timerRef.current = null;
            }, durationMs);
        },
        [durationMs],
    );

    useEffect(() => {
        return () => {
            if (timerRef.current !== null) {
                window.clearTimeout(timerRef.current);
            }
        };
    }, []);

    return { toastMessage, showToast };
}
