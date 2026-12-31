import React, {useEffect, useId, useRef, useState} from "react";
import {ThemeChoice} from "../Utils/settings";
import {useTheme} from "../Utils/theme";
import "./settingsMenu.css";

const THEMES: { value: ThemeChoice, label: string }[] = [
    {value: 'light', label: 'Light'},
    {value: 'dark', label: 'Dark'},
    {value: 'system', label: 'Use my device setting'},
]

/** The small settings menu in the header of every screen. Each setting is one row (a fieldset) in the panel: today the
 *  theme; the language is the next row. The button takes the look of the bar it sits in from the screen's own CSS. */
export const SettingsMenu = ({className = ''}: { className?: string }) => {
    const [open, setOpen] = useState(false)
    const {choice, setChoice} = useTheme()
    const root = useRef<HTMLDivElement>(null)
    const button = useRef<HTMLButtonElement>(null)
    const panelId = useId()

    useEffect(() => {
        if (!open) return
        const away = (e: Event) => { if (!root.current?.contains(e.target as Node)) setOpen(false) }
        const key = (e: KeyboardEvent) => {
            if (e.key !== 'Escape') return
            setOpen(false)
            button.current?.focus()
        }
        document.addEventListener('pointerdown', away)
        document.addEventListener('focusin', away)
        document.addEventListener('keydown', key)
        return () => {
            document.removeEventListener('pointerdown', away)
            document.removeEventListener('focusin', away)
            document.removeEventListener('keydown', key)
        }
    }, [open])

    return (
        <div className={`sm ${className}`} ref={root} data-no-advance data-no-gesture>
            <button type={'button'} className={'smBtn'} ref={button} aria-label={'Settings'} title={'Settings'}
                    aria-expanded={open} aria-controls={open ? panelId : undefined} onClick={() => setOpen(o => !o)}>
                <svg viewBox={'0 0 24 24'} fill={'none'} stroke={'currentColor'} strokeWidth={2.2} strokeLinecap={'round'} aria-hidden>
                    <path d={'M4 7h8M18 7h2M4 17h2M12 17h8'}/><circle cx={15} cy={7} r={2.5}/><circle cx={9} cy={17} r={2.5}/>
                </svg>
            </button>
            {open && (
                <div className={'smPanel'} id={panelId} role={'group'} aria-label={'Settings'} data-blocks-gestures>
                    <fieldset className={'smRow'}>
                        <legend>Theme</legend>
                        {THEMES.map(t => (
                            <label className={'smOpt'} key={t.value}>
                                <input type={'radio'} name={`${panelId}-theme`} value={t.value} checked={choice === t.value}
                                       onChange={() => setChoice(t.value)}/>
                                <span>{t.label}</span>
                            </label>
                        ))}
                    </fieldset>
                </div>
            )}
        </div>
    )
}
