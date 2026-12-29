import { useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { TriangleAlert, X } from 'lucide-react';
import type { Period } from '../schema';
import { cn, getPeriodLabel } from '../utils';

export type Notify = (message: string) => void;

/**
 * HTML の `<dialog>` を `showModal()` で表示する共通モーダル。
 * マウント時に開きアンマウント時に閉じるため、呼び出し側で表示状態を条件分岐してマウントする。
 * `showModal()` 中は背面の要素がトップレイヤーの下かつ `inert` になり `<dialog>` 外のトーストが表示・読み上げともに遮られるため、モーダル内の操作通知には `toastMessage` を渡す。
 * `anchor` は既定の `'center'` で上下中央に配置する。表示中に内容量が増減するモーダルでは、ヘッダー位置の移動を防ぐため `'top'` で上端基準にする。
 */
export function Modal({
    title,
    close,
    children,
    wide = false,
    anchor = 'center',
    toastMessage,
}: {
    title: string;
    close: () => void;
    children: ReactNode;
    wide?: boolean;
    anchor?: 'center' | 'top';
    toastMessage?: string | null;
}) {
    const ref = useRef<HTMLDialogElement>(null);
    const backdropPressed = useRef(false);
    const labelId = useId();
    useLayoutEffect(() => {
        const dialog = ref.current;
        if (!dialog) return;
        dialog.showModal();
        return () => dialog.close();
    }, []);
    return (
        <dialog
            ref={ref}
            className={cn(wide && 'wide', anchor === 'top' && 'top-anchored')}
            aria-labelledby={labelId}
            // HTML の <dialog> は Esc で既定のまま閉じると React の状態とずれるため、cancel を抑止して親の close に委ねる
            // 子要素（<input type="file"> など bubbles: true の要素）やネストされた <dialog> の cancel で誤って閉じないよう、自身発火かつ伝播抑止で扱う
            onCancel={(event) => {
                event.preventDefault();
                event.stopPropagation();
                if (event.target === ref.current) close();
            }}
            // ダイアログ内で押下しドラッグして背景で離した場合も click の target が <dialog> になるため、押下起点も確認する
            onPointerDown={(event) => {
                backdropPressed.current = event.target === ref.current;
            }}
            // showModal() 時は ::backdrop のクリックも <dialog> 自体が target になる。padding: 0 かつ内側を .dialog-content で覆う前提で外側クリックを判定する
            onClick={(event) => {
                if (backdropPressed.current && event.target === ref.current)
                    close();
                backdropPressed.current = false;
            }}
        >
            <div className="dialog-content">
                <header className="spread">
                    <h2 id={labelId}>{title}</h2>
                    <button
                        className="icon-button"
                        type="button"
                        aria-label="閉じる"
                        onClick={close}
                    >
                        <X />
                    </button>
                </header>
                <div className="dialog-body">{children}</div>
            </div>
            {/* ライブリージョン（role="status" / aria-live="polite"）はメッセージと同時に追加すると支援技術が読み上げない場合があるため、空でも常設する */}
            <div
                className="toast-region"
                role="status"
                aria-live="polite"
                aria-atomic="true"
            >
                {toastMessage && <div className="toast">{toastMessage}</div>}
            </div>
        </dialog>
    );
}

export function Confirm({
    title,
    message,
    action,
    close,
    accept,
}: {
    title: string;
    message: string;
    action: string;
    close: () => void;
    accept: () => void;
}) {
    return (
        <Modal title={title} close={close}>
            <p className="whitespace-pre-wrap">{message}</p>
            <div className="form-actions">
                <button className="button" onClick={close}>
                    キャンセル
                </button>
                <button className="button danger" onClick={accept}>
                    {action}
                </button>
            </div>
        </Modal>
    );
}

export function Warnings({ messages }: { messages: string[] }) {
    if (!messages.length) return null;
    return (
        <div role="alert" className="warnings">
            <TriangleAlert />
            <div>
                {[...new Set(messages)].map((message) => (
                    <p key={message}>{message}</p>
                ))}
            </div>
        </div>
    );
}

export function PeriodLabel({ period }: { period: Period }) {
    return <span className={'period ' + period}>{getPeriodLabel(period)}</span>;
}
