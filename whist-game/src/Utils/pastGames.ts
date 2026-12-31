import {GameDetail, GameStatus, GameSummary} from "./gamesApi";

// What the Past games screens say about a saved game. Plain functions, so the wording is unit tested in one place.

export const STATUS_LABEL: Record<GameStatus, string> = {in_progress: 'In progress', abandoned: 'Abandoned', finished: 'Finished'}

type Scored = { name: string, totalScore: number }

/** The players on the top total, in seating order. Nobody leads before anyone has scored. */
export const leadersOf = (players: Scored[]): { names: string[], points: number } => {
    const points = Math.max(0, ...players.map(p => p.totalScore))
    return {points, names: points > 0 ? players.filter(p => p.totalScore === points).map(p => p.name) : []}
}

const short = (name: string) => Array.from(name).length > 20 ? `${Array.from(name).slice(0, 19).join('')}…` : name

/** "Ben wins", "Ben and Dan lead", "3 players led" (a finished game's winner, a live game's leader, an abandoned game's last leader);
 *  nothing before anyone has scored. */
export const resultText = (status: GameStatus, players: Scored[]): { text: string, points: number } | null => {
    const {names, points} = leadersOf(players)
    if (names.length === 0) return null
    const who = names.length === 1 ? short(names[0]) : names.length === 2 ? `${short(names[0])} and ${short(names[1])}` : `${names.length} players`
    const many = names.length > 1
    const verb = status === 'finished' ? (many ? 'win' : 'wins') : status === 'in_progress' ? (many ? 'lead' : 'leads') : 'led'
    return {text: `${who} ${verb}`, points}
}

const DAY = 24 * 60 * 60 * 1000
const pad = (n: number) => String(n).padStart(2, '0')
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** "Today, 19:40", "Yesterday, 19:40", "Mon 29 Dec" (within the last week) or "24 Dec 2026". */
export const dateText = (iso: string, now: Date = new Date()): string => {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return ''
    const midnight = (x: Date) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime()
    const daysAgo = Math.round((midnight(now) - midnight(d)) / DAY)
    if (daysAgo === 0) return `Today, ${pad(d.getHours())}:${pad(d.getMinutes())}`
    if (daysAgo === 1) return `Yesterday, ${pad(d.getHours())}:${pad(d.getMinutes())}`
    if (daysAgo > 1 && daysAgo < 7) return `${WEEKDAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`
    return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`
}

/** "25 rounds" for a finished game, otherwise "round 7 of 25" (the next round to play). */
export const progressText = (g: Pick<GameSummary, 'status' | 'roundsPlayed' | 'totalRounds'>): string =>
    g.status === 'finished' ? `${g.totalRounds} rounds` : `round ${Math.min(g.roundsPlayed + 1, g.totalRounds)} of ${g.totalRounds}`

/** Rounds of a game in which every player has both a call and the tricks. */
export const roundsPlayedIn = (game: GameDetail): number =>
    game.rounds.filter(r => r.entries.length === game.playerCount && r.entries.every(e => e.calls !== null && e.tricks !== null)).length

/** The seat that deals first in a rematch: one seat on from the first dealer of this game (1-based). */
export const rematchDealerSeat = (game: GameDetail): number => {
    const first = game.rounds[0]?.dealerSeat ?? 1
    return (first >= 1 && first <= game.playerCount ? first : 1) % game.playerCount + 1
}
