import {GameDetail, GameStatus, GameSummary} from "./gamesApi";
import {displayName, monthShort, t, weekdayShort} from "../i18n";

// What the Past games screens say about a saved game. Plain functions, so the wording is unit tested in one place.

export const STATUS_LABEL: Record<GameStatus, string> = {
    get in_progress() { return t('status.in_progress') },
    get abandoned() { return t('status.abandoned') },
    get finished() { return t('status.finished') },
}

type Scored = { name: string, totalScore: number }

/** The players on the top total, in seating order. Nobody leads before anyone has scored. */
export const leadersOf = (players: Scored[]): { names: string[], points: number } => {
    const points = Math.max(0, ...players.map(p => p.totalScore))
    return {points, names: points > 0 ? players.filter(p => p.totalScore === points).map(p => p.name) : []}
}

const short = (raw: string) => { const name = displayName(raw); return Array.from(name).length > 20 ? `${Array.from(name).slice(0, 19).join('')}…` : name }

/** "Ben wins", "Ben and Dan lead", "3 players led" (a finished game's winner, a live game's leader, an abandoned game's last leader);
 *  nothing before anyone has scored. */
export const resultText = (status: GameStatus, players: Scored[]): { text: string, points: number } | null => {
    const {names, points} = leadersOf(players)
    if (names.length === 0) return null
    const who = names.length === 1 ? short(names[0]) : names.length === 2 ? t('saved.two', {a: short(names[0]), b: short(names[1])}) : t('saved.many', {count: names.length})
    return {text: t(status === 'finished' ? 'past.wins' : status === 'in_progress' ? 'past.leads' : 'past.led', {count: names.length, who}), points}
}

const DAY = 24 * 60 * 60 * 1000
const pad = (n: number) => String(n).padStart(2, '0')

/** "Today, 19:40", "Yesterday, 19:40", "Mon 29 Dec" (within the last week) or "24 Dec 2026". */
export const dateText = (iso: string, now: Date = new Date()): string => {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return ''
    const midnight = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
    const daysAgo = Math.round((midnight(now) - midnight(d)) / DAY)
    if (daysAgo === 0) return `${t('date.today')}, ${pad(d.getHours())}:${pad(d.getMinutes())}`
    if (daysAgo === 1) return `${t('date.yesterday')}, ${pad(d.getHours())}:${pad(d.getMinutes())}`
    if (daysAgo > 1 && daysAgo < 7) return `${weekdayShort(d)} ${d.getDate()} ${monthShort(d)}`
    return `${d.getDate()} ${monthShort(d)} ${d.getFullYear()}`
}

/** "25 rounds" for a finished game, otherwise "round 7 of 25" (the next round to play). */
export const progressText = (g: Pick<GameSummary, 'status' | 'roundsPlayed' | 'totalRounds'>): string =>
    g.status === 'finished' ? t('unit.rounds', {count: g.totalRounds}) : t('past.progress', {round: Math.min(g.roundsPlayed + 1, g.totalRounds), total: g.totalRounds})

/** Rounds of a game in which every player has both a call and the tricks. */
export const roundsPlayedIn = (game: GameDetail): number =>
    game.rounds.filter(r => r.entries.length === game.playerCount && r.entries.every(e => e.calls !== null && e.tricks !== null)).length

/** The seat that deals first in a rematch: one seat on from the first dealer of this game (1-based). */
export const rematchDealerSeat = (game: GameDetail): number => {
    const first = game.rounds[0]?.dealerSeat ?? 1
    return (first >= 1 && first <= game.playerCount ? first : 1) % game.playerCount + 1
}
