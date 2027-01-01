import React, {useMemo, useState} from "react";
import {Box, Heading} from "@chakra-ui/react";
import {RoundResult} from "../../Utils/gameStats";
import {lead, Measure, MEASURES, playingStyle, PlayingStyle as Style, shown, tableStyle} from "../../Utils/playingStyle";
import {Key, t} from "../../i18n";
import {Card, Section} from "./GameTab";
import "./stats.css";

// One colour per seat, as on the game screen (its round initial avatar).
const SEAT_COLORS = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)', 'var(--s6)']
const seatColor = (seat: number) => SEAT_COLORS[seat % SEAT_COLORS.length]
const TABLE = -1 // the "player" that is the average of all players
const SUITS = ['\u2660', '\u2665', '\u2663', '\u2666', '\u2605']

/** Round initial avatar in the seat colour with the name under it, as the game screen draws its players. */
interface PickerProps {
    names: string[]
    seats: number[] // the seat of each button (TABLE for the grey table average)
    selected: number
    label: string
    onSelect: (seat: number) => void
    className?: string
}

const Picker = ({names, seats, selected, label, onSelect, className}: PickerProps) => (
    <div className={`ps-players ${className ?? ''}`} role={'group'} aria-label={label}>
        {seats.map((seat, i) => (
            <button key={seat} type={'button'} aria-pressed={seat === selected} onClick={() => onSelect(seat)}>
                <span className={'ps-av'} aria-hidden style={{background: seat === TABLE ? 'var(--table)' : seatColor(seat)}}>
                    {seat === TABLE ? '\u2300' : (Array.from(names[i].trim())[0] ?? '?').toUpperCase()}
                </span>
                <span>{names[i]}</span>
            </button>
        ))}
    </div>
)

/** The player picker of the Players tab (it replaces the tab's own chips). */
export const PlayerPicker = ({names, selected, onSelect}: { names: string[], selected: number, onSelect: (player: number) => void }) => (
    <Picker names={names} seats={names.map((_, p) => p)} selected={selected} label={t('stats.choose')} onSelect={onSelect}/>
)

const SIZE = {w: 300, h: 200, cx: 150, cy: 100, r: 80}
const point = (axis: number, value: number, radius = SIZE.r): [number, number] => {
    const angle = axis / MEASURES.length * 2 * Math.PI - Math.PI / 2
    return [SIZE.cx + Math.cos(angle) * value * radius, SIZE.cy + Math.sin(angle) * value * radius]
}
const polygon = (values: number[], radius = SIZE.r) => values.map((v, i) => point(i, v, radius).join(',')).join(' ')
const fraction = (v: number | null) => v === null ? 0 : v / 100 // an empty measure sits at the centre

const pct = (v: number | null) => v === null ? '\u2013' : `${shown(v)}%`
const measureName = (m: Measure) => t(`style.${m}` as Key)

/** The radar: five suit-labelled axes, the player's shape over the rival's. Its text alternative lists every value. */
const Radar = ({player, rival, mine, theirs, mineColor, theirColor}: {
    player: string, rival: string, mine: Style, theirs: Style, mineColor: string, theirColor: string
}) => {
    const items = MEASURES.map(m => t('style.radarItem', {
        measure: measureName(m), a: mine[m] === null ? t('style.none') : pct(mine[m]), b: theirs[m] === null ? t('style.none') : pct(theirs[m])
    })).join('. ')
    return (
        <svg className={'ps-radar'} viewBox={`0 0 ${SIZE.w} ${SIZE.h}`} role={'img'} aria-label={t('style.radarAria', {name: player, rival, items})}>
            {[.25, .5, .75, 1].map(v => <polygon key={v} className={'ps-grid'} points={polygon(MEASURES.map(() => v))}/>)}
            {MEASURES.map((m, i) => <path key={m} className={'ps-grid'} d={`M${point(i, 0)}L${point(i, 1)}`}/>)}
            <polygon className={'ps-shape'} points={polygon(MEASURES.map(m => fraction(theirs[m])))}
                     style={{fill: theirColor, stroke: theirColor, fillOpacity: .16}}/>
            <polygon className={'ps-shape'} points={polygon(MEASURES.map(m => fraction(mine[m])))}
                     style={{fill: mineColor, stroke: mineColor, fillOpacity: .33}}/>
            {MEASURES.map((m, i) => {
                const [x, y] = point(i, 1.24)
                return <text key={m} x={x} y={y + 4} textAnchor={'middle'} aria-hidden>{SUITS[i]} {measureName(m)}</text>
            })}
        </svg>
    )
}

const Bar = ({value, color, name, delay, rival}: { value: number | null, color: string, name: string, delay: number, rival?: boolean }) => (
    <div className={`ps-bar${rival ? ' rival' : ''}`} role={'img'} aria-label={`${name}: ${value === null ? t('style.none') : pct(value)}`}>
        <div aria-hidden>{value !== null && <i style={{width: `${shown(value)}%`, background: color, animationDelay: `${delay}ms`}}/>}</div>
        <b aria-hidden>{pct(value)}</b>
    </div>
)

interface PlayingStyleProps {
    names: string[]
    playerRounds: RoundResult[][]
    selected: number
    /** Each player's measures when they are counted elsewhere (the career page pools many games); else from playerRounds. */
    styles?: Style[]
}

/** Playing style: the chosen player against the table average or another player. Everything is visible, nothing to tap
 *  except who to compare with. */
export const PlayingStyle = ({names, playerRounds, selected, styles: given}: PlayingStyleProps) => {
    const [rivalPick, setRivalPick] = useState(TABLE)
    const styles = useMemo(() => given ?? playerRounds.map(rounds => playingStyle(rounds, names.length)), [given, playerRounds, names.length])
    const table = useMemo(() => tableStyle(styles), [styles])
    // choosing the compared player as the player shown falls back to the table
    const rival = rivalPick === selected ? TABLE : rivalPick
    const theirs = rival === TABLE ? table : styles[rival]
    const theirName = rival === TABLE ? t('style.table') : names[rival]
    const theirColor = rival === TABLE ? 'var(--table)' : seatColor(rival)
    const mine = styles[selected], mineColor = seatColor(selected), name = names[selected]
    const others = [TABLE, ...names.map((_, p) => p).filter(p => p !== selected)]

    return (
        <Section level={'h3'} title={t('style.title')}>
            <div className={'ps-vs'}>
                <span>{t('style.vs')}</span>
                <Picker names={others.map(p => p === TABLE ? t('style.table') : names[p])} seats={others} selected={rival}
                        label={t('style.compare')} onSelect={setRivalPick}/>
            </div>
            <Card mt={3}>
                <Radar player={name} rival={theirName} mine={mine} theirs={theirs} mineColor={mineColor} theirColor={theirColor}/>
                <div className={'ps-key'} aria-hidden>
                    <span><b style={{color: mineColor}}>{'\u25A0'}</b> {name}</span>
                    <span><b style={{color: theirColor}}>{'\u25A0'}</b> {theirName}</span>
                </div>
            </Card>
            <Card mt={3} py={'4px'}>
                {MEASURES.map((m, i) => {
                    const d = lead(mine[m], theirs[m])
                    return (
                        <div className={'ps-measure'} key={m}>
                            <Box display={'flex'} justifyContent={'space-between'} alignItems={'center'} gap={2}>
                                <Heading as={'h4'}>{SUITS[i]} {measureName(m)}</Heading>
                                <span className={'ps-lead'} style={{background: d === null || d === 0 ? 'var(--table)' : d > 0 ? mineColor : theirColor}}>
                                    {d === null ? '\u2013' : d === 0 ? t('style.level') : t('style.leads', {name: d > 0 ? name : theirName, points: Math.abs(d)})}
                                </span>
                            </Box>
                            <p className={'ps-why'}>{t(`style.why.${m}` as Key)}</p>
                            <Bar value={mine[m]} color={mineColor} name={name} delay={i * 70}/>
                            <Bar value={theirs[m]} color={theirColor} name={theirName} delay={i * 70} rival/>
                        </div>
                    )
                })}
            </Card>
        </Section>
    )
}
