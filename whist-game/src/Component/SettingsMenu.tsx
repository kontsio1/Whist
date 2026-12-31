import React, {useEffect, useId, useRef, useState} from "react";
import {ThemeChoice} from "../Utils/settings";
import {Language, LANGUAGES, useT} from "../i18n";
import {useTheme} from "../Utils/theme";
import "./settingsMenu.css";

const THEMES: { value: ThemeChoice, label: 'settings.light' | 'settings.dark' | 'settings.system' }[] = [
    {value: 'light', label: 'settings.light'},
    {value: 'dark', label: 'settings.dark'},
    {value: 'system', label: 'settings.system'},
]
/** Each language is named in itself, so it can be found whichever language is showing. */
const LANGUAGE_NAMES: Record<Language, string> = {en: 'English', el: 'Ελληνικά'}

/** The small settings menu in the header of every screen. Each setting is one row (a fieldset) in the panel: the
 *  theme, then the language. The button takes the look of the bar it sits in from the screen's own CSS. */
export const SettingsMenu = ({className = ''}: { className?: string }) => {
    const [open, setOpen] = useState(false)
    const {choice, setChoice} = useTheme()
    const {t, language, setLanguage} = useT()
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
            <button type={'button'} className={'smBtn'} ref={button} aria-label={t('settings.label')} title={t('settings.label')}
                    aria-expanded={open} aria-controls={open ? panelId : undefined} onClick={() => setOpen(o => !o)}>
                <svg viewBox={'0 0 24 24'} fill={'none'} stroke={'currentColor'} strokeWidth={2.2} strokeLinecap={'round'} aria-hidden>
                    <path d={'M4 7h8M18 7h2M4 17h2M12 17h8'}/><circle cx={15} cy={7} r={2.5}/><circle cx={9} cy={17} r={2.5}/>
                </svg>
            </button>
            {open && (
                <div className={'smPanel'} id={panelId} role={'group'} aria-label={t('settings.label')} data-blocks-gestures>
                    <fieldset className={'smRow'}>
                        <legend>{t('settings.theme')}</legend>
                        {THEMES.map(o => (
                            <label className={'smOpt'} key={o.value}>
                                <input type={'radio'} name={`${panelId}-theme`} value={o.value} checked={choice === o.value}
                                       onChange={() => setChoice(o.value)}/>
                                <span>{t(o.label)}</span>
                            </label>
                        ))}
                    </fieldset>
                    <fieldset className={'smRow'}>
                        <legend>{t('settings.language')}</legend>
                        {LANGUAGES.map(l => (
                            <label className={'smOpt'} key={l}>
                                <input type={'radio'} name={`${panelId}-language`} value={l} lang={l} checked={language === l}
                                       onChange={() => setLanguage(l)}/>
                                <span lang={l}>{LANGUAGE_NAMES[l]}</span>
                            </label>
                        ))}
                    </fieldset>
                </div>
            )}
        </div>
    )
}
