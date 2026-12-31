import {useCallback, useEffect, useMemo, useRef, useState} from "react";
import {useT} from "../../../i18n";
import {GameData} from "../../Autoplay/autoplayFlow";
import {CardKind, renderCard} from "./drawCard";
import {SHARE_COPY as C} from "./shareCopy";
import {shareModel, shareText} from "./shareModel";
import "./Share.css";

/** True where the browser can share an image file (most phones; most desktops cannot). */
export const canShareFiles = (): boolean => {
    try {
        const probe = new File([new Blob()], 'probe.png', {type: 'image/png'})
        return typeof navigator.share === 'function' && !!navigator.canShare?.({files: [probe]})
    } catch {
        return false
    }
}

export const ShareIcon = () => (
    <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 15V3M7 8l5-5 5 5M5 12v8h14v-8"/>
    </svg>
)

/** The clipboard API where it exists (it needs a secure page), else the old select-and-copy way. Throws when neither works. */
const writeClipboard = async (text: string) => {
    if (navigator.clipboard?.writeText) {
        try { return await navigator.clipboard.writeText(text) } catch { /* fall through to the old way */ }
    }
    const back = document.activeElement as HTMLElement | null
    const box = document.createElement('textarea')
    box.value = text; box.readOnly = true; box.style.cssText = 'position:fixed;top:0;left:0;opacity:0'
    document.body.append(box)
    box.select()
    try {
        if (!document.execCommand('copy')) throw new Error('copy refused')
    } finally {
        box.remove(); back?.focus?.()
    }
}

interface Props {
    data: GameData
    onClose: () => void
}

export const ShareSheet = ({data, onClose}: Props) => {
    const {language} = useT() // the wording is read when drawn, so a language switch redraws
    const model = useMemo(() => shareModel(data), [data])
    const CARDS: {kind: CardKind, label: string}[] = [{kind: 'podium', label: C.podium}, {kind: 'highlights', label: C.highlights}]
    const [kind, setKind] = useState<CardKind>('podium')
    const [ready, setReady] = useState(false)
    const [toast, setToast] = useState('')
    const canvas = useRef<HTMLCanvasElement>(null)
    const sheet = useRef<HTMLDivElement>(null)
    const sharing = useMemo(canShareFiles, [])
    const image = useRef<File | null>(null) // built after each draw, so Share image can call navigator.share at once (iOS wants it inside the tap)

    const say = useCallback((message: string) => setToast(message), [])
    useEffect(() => {
        if (!toast) return
        const timer = setTimeout(() => setToast(''), 3500)
        return () => clearTimeout(timer)
    }, [toast])

    // draw the chosen card (the fonts are waited for first); a switch made meanwhile wins
    useEffect(() => {
        let current = true
        setReady(false)
        if (canvas.current) renderCard(kind, model, canvas.current)
            .then(() => new Promise<void>(resolve => canvas.current!.toBlob(b => {
                if (current) image.current = b ? new File([b], `${C.fileName}-${kind}.png`, {type: 'image/png'}) : null // a stale draw never replaces the file
                resolve()
            }, 'image/png')))
            .then(() => current && setReady(true))
            .catch(() => current && say(C.failed))
        return () => { current = false }
    }, [kind, model, say, language])

    // focus moves into the sheet and goes back to the button on closing; Escape closes; Tab stays inside
    useEffect(() => {
        const opener = document.activeElement as HTMLElement | null
        sheet.current?.querySelector<HTMLElement>('button')?.focus()
        return () => opener?.focus?.()
    }, [])
    const keys = (e: React.KeyboardEvent) => {
        if (e.key === 'Escape') { e.stopPropagation(); onClose() }
        if (e.key !== 'Tab' || !sheet.current) return
        const items = Array.from(sheet.current.querySelectorAll<HTMLElement>('button:not(:disabled)'))
        const first = items[0], last = items[items.length - 1]
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
        else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }

    const blob = () => new Promise<Blob>((resolve, reject) =>
        canvas.current ? canvas.current.toBlob(b => b ? resolve(b) : reject(new Error('no image')), 'image/png') : reject(new Error('no canvas')))
    const file = `${C.fileName}-${kind}.png`

    const share = async () => {
        try {
            if (!image.current) throw new Error('no image')
            await navigator.share({files: [image.current], title: C.sheetTitle})
            say(C.shared)
        } catch (e) {
            if ((e as Error)?.name !== 'AbortError') say(C.failed) // closing the share menu is not an error
        }
    }
    const save = async () => {
        try {
            const url = URL.createObjectURL(await blob())
            const link = document.createElement('a')
            link.href = url; link.download = file
            link.click()
            setTimeout(() => URL.revokeObjectURL(url), 1000)
            say(C.saved(file))
        } catch {
            say(C.failed)
        }
    }
    const copy = async () => {
        try {
            await writeClipboard(shareText(model))
            say(C.copied)
        } catch {
            say(C.copyFailed)
        }
    }

    return (
        <div className="shRoot" onKeyDown={keys}>
            <div className="shScrim" onClick={onClose} data-testid="share-scrim"/>
            <div className="shSheet" role="dialog" aria-modal="true" aria-label={C.sheetTitle} ref={sheet}>
                <div className="shHead"><span>{C.sheetTitle}</span>
                    <button type="button" className="shX" onClick={onClose} aria-label={C.close}>{'\u2715'}</button>
                </div>
                <div className="shSeg" role="group" aria-label={C.cardSwitch}>
                    {CARDS.map(card => (
                        <button type="button" key={card.kind} className={kind === card.kind ? 'on' : ''} aria-pressed={kind === card.kind}
                                onClick={() => setKind(card.kind)}>{card.label}</button>
                    ))}
                </div>
                <div className="shPreview">
                    <canvas ref={canvas} className={ready ? 'ready' : ''} role="img" aria-label={C.preview(CARDS.find(c => c.kind === kind)!.label)}/>
                    {!ready && <span className="shDrawing" role="status">{C.drawing}</span>}
                </div>
                {sharing && <button type="button" className="shBtn pri" onClick={share} disabled={!ready}><ShareIcon/>{C.shareImage}</button>}
                <div className="shDuo">
                    <button type="button" className="shBtn sec" onClick={save} disabled={!ready}>{C.saveImage}</button>
                    <button type="button" className="shBtn sec" onClick={copy}>{C.copyText}</button>
                </div>
                <p className={`shToast${toast ? ' on' : ''}`} role="status">{toast}</p>
            </div>
        </div>
    )
}
