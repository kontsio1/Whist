import React, {useCallback, useEffect, useMemo, useRef, useState} from "react";
import {formatNumber, Key, t, useT} from "../../i18n";
import {GameRows} from "../../Utils/gamesApi";
import {closestNext, MEDALS, medalProgress, MedalProgress} from "../../Utils/medals";
import "./medals.css";

const ICON = Object.fromEntries(MEDALS.map(m => [m.id, m.icon]))
const TARGETS = Object.fromEntries(MEDALS.map(m => [m.id, m.targets]))
const name = (id: string) => t(`medal.${id}` as Key)
const rule = (id: string) => t(`medal.${id}.rule` as Key)
const tierName = (tier: number) => t(`medal.tier${tier}` as Key)

/** A round medal on its ribbon. Tier 0 is grey and faded; gold shines. Decorative: the words beside it name it. */
export const Medal = ({id, tier, big}: { id: string, tier: number, big?: boolean }) => (
    <span className={`medal t${tier}${big ? ' big' : ''}`} aria-hidden>{ICON[id]}</span>
)

const CONFETTI = ['var(--medal-3b)', 'var(--mint)', 'var(--tint)', 'var(--ribbon-1)']

/** The celebration of a tapped medal: the medal spins in, confetti falls (only when it is earned), the rule and the tiers. */
const Celebration = ({p, player, onClose}: { p: MedalProgress, player?: string, onClose: () => void }) => {
    const close = useRef<HTMLButtonElement>(null)
    useEffect(() => {
        close.current?.focus()
        // Escape closes; Tab stays on Close, the only control (the page behind is not reachable while the dialog is open)
        const key = (e: KeyboardEvent) => {
            if (e.key === 'Escape') onClose()
            else if (e.key === 'Tab') { e.preventDefault(); close.current?.focus() }
        }
        document.addEventListener('keydown', key)
        return () => document.removeEventListener('keydown', key)
    }, [onClose])
    const [bronze, silver, gold] = TARGETS[p.id]
    return (
        <div className={'medalOverlay'} role={'dialog'} aria-modal={true} aria-label={t('medals.celebrate', {name: name(p.id)})} onClick={onClose}>
            {p.tier > 0 && Array.from({length: 24}, (_, k) => (
                <i key={k} className={'conf'} aria-hidden style={{left: `${k * 4.2}%`, background: CONFETTI[k % 4], animationDelay: `${(k % 7) * .3}s`}}/>
            ))}
            <div className={'medalBox'} onClick={e => e.stopPropagation()}>
                <Medal id={p.id} tier={p.tier} big/>
                <h2>{name(p.id)}</h2>
                <b>{player ? `${player} · ` : ''}{tierName(p.tier)}</b>
                <div>{t('medals.ruleCount', {rule: rule(p.id), count: formatNumber(p.count)})}</div>
                <small>{t('medals.ladder', {bronze, silver, gold})}</small>
                <button ref={close} className={'btn pri'} onClick={onClose}>{t('common.close')}</button>
            </div>
        </div>
    )
}

/** One player's nine medals: the closest next medal on top, then the cabinet with the progress to each next tier.
 *  `games` are all games in the order played (Utils/careerData `loadCareerGames`). Tap a medal to celebrate it. */
export const MedalCabinet = ({playerId, games, playerName}: { playerId: number, games: GameRows[], playerName?: string }) => {
    useT()
    const progress = useMemo(() => medalProgress(playerId, games), [playerId, games])
    const next = closestNext(progress)
    const [open, setOpen] = useState<MedalProgress | null>(null)
    const opener = useRef<HTMLElement | null>(null)
    const close = useCallback(() => { setOpen(null); opener.current?.focus() }, [])
    return (
        <div className={'cabinet'}>
            <div className={'cabNext card'}>
                <small>{t('medals.closest')}</small>
                {next ? (
                    <>
                        <b><span aria-hidden>{ICON[next.id]} </span>{t('medals.closestName', {name: name(next.id), tier: tierName(next.tier + 1)})}</b>
                        <small>{t('medals.toGo', {count: formatNumber(next.toGo)})} · {rule(next.id).toLowerCase()}</small>
                    </>
                ) : <b>{t('medals.allGold')}</b>}
            </div>
            <div className={'cab'}>
                {progress.map((p, i) => (
                    <button key={p.id} className={'cabItem'} style={{animationDelay: `${i * 50}ms`}}
                            aria-label={p.next === null ? t('medals.name', {name: name(p.id), tier: tierName(p.tier)})
                                : t('medals.nameNext', {name: name(p.id), tier: tierName(p.tier), count: formatNumber(p.count), next: formatNumber(p.next)})}
                            onClick={e => { opener.current = e.currentTarget; setOpen(p) }}>
                        <Medal id={p.id} tier={p.tier}/>
                        <span className={'cabName'}>{name(p.id)}</span>
                        <span className={'cabTier'}>{tierName(p.tier)}</span>
                        {p.next !== null && <span className={'meter'} aria-hidden><i style={{width: `${Math.round(p.fraction * 100)}%`}}/></span>}
                    </button>
                ))}
            </div>
            <p className={'sub'}>{t('medals.tapHint')}</p>
            {open && <Celebration p={open} player={playerName} onClose={close}/>}
        </div>
    )
}
