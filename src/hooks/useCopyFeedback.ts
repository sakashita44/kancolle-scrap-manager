import { useCallback, useEffect, useRef, useState } from 'react';

const DEFAULT_RESET_DELAY_MS = 2000;

/**
 * 非同期コピー処理の完了を一時的な `copied` フラグで表すフック。
 * - `onCopy` が `true` を返した場合のみ `copied` を `true` にし、`resetDelayMs`（既定 2000ms）後に `false` へ戻す。
 * - `false` を返した場合は `copied` と既存タイマーを変更しない。
 * - 連続成功時は既存タイマーを解除し、リセットまでの時間を延長する。
 * - アンマウント時に未完了のタイマーを解除する。
 * - アンマウント後に `onCopy` が完了した場合は、`copied` の更新とタイマー登録を行わない。
 * - `onCopy` が reject した場合は捕捉せず、返される Promise も reject する。
 */
export function useCopyFeedback(
    onCopy: () => Promise<boolean>,
    resetDelayMs: number = DEFAULT_RESET_DELAY_MS,
): { copied: boolean; handleCopy: () => Promise<void> } {
    const [copied, setCopied] = useState(false);
    const timerRef = useRef<number | null>(null);
    const isMountedRef = useRef(true);

    useEffect(() => {
        // React StrictMode ではエフェクトのクリーンアップ後に再実行されるため、ここで true に戻す
        isMountedRef.current = true;
        return () => {
            isMountedRef.current = false;
            if (timerRef.current !== null) {
                window.clearTimeout(timerRef.current);
            }
        };
    }, []);

    const handleCopy = useCallback(async () => {
        const ok = await onCopy();
        if (!ok || !isMountedRef.current) return;
        setCopied(true);
        if (timerRef.current !== null) {
            window.clearTimeout(timerRef.current);
        }
        timerRef.current = window.setTimeout(() => {
            setCopied(false);
            timerRef.current = null;
        }, resetDelayMs);
    }, [onCopy, resetDelayMs]);

    return { copied, handleCopy };
}
