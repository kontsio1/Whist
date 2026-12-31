import {GameStatus} from "../../Utils/gamesApi";

// Words and numbers shared by the Players list, a player's page and the confirmation sheets.

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

export const ordinal = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n % 10 < 4 && (n % 100 < 11 || n % 100 > 13) ? n % 10 : 0]}`

export const STATUS_LABEL: Record<GameStatus, string> = {in_progress: 'In progress', abandoned: 'Abandoned', finished: 'Finished'}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const two = (n: number) => String(n).padStart(2, '0')

/** "Today, 19:40", "Tue 29 Dec" (this year) or "24 Dec 2025" (an earlier year). `now` is for tests. */
export const gameDate = (iso: string, now: Date = new Date()): string => {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return ''
    if (d.toDateString() === now.toDateString()) return `Today, ${two(d.getHours())}:${two(d.getMinutes())}`
    const day = `${d.getDate()} ${MONTHS[d.getMonth()]}`
    return d.getFullYear() === now.getFullYear() ? `${DAYS[d.getDay()]} ${day}` : `${day} ${d.getFullYear()}`
}

/** A player's place in a game from its totals: 1 plus the players who scored more (a tie shares the place). */
export const placeOf = (totals: number[], seatIndex: number): number => 1 + totals.filter(t => t > totals[seatIndex]).length
