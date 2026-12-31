import {GameStatus} from "../../Utils/gamesApi";
import {Key, monthShort, t, weekdayShort} from "../../i18n";

// Words and numbers shared by the Players list, a player's page and the confirmation sheets.

export const plural = (n: number, word: 'round' | 'game' | 'player' | 'win' | 'card') => t(`unit.${word}s` as Key, {count: n})

export {ordinal} from "../../i18n";

export const STATUS_LABEL: Record<GameStatus, string> = {
    get in_progress() { return t('status.in_progress') },
    get abandoned() { return t('status.abandoned') },
    get finished() { return t('status.finished') },
}

const two = (n: number) => String(n).padStart(2, '0')

/** "Today, 19:40", "Tue 29 Dec" (this year) or "24 Dec 2025" (an earlier year). `now` is for tests. */
export const gameDate = (iso: string, now: Date = new Date()): string => {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return ''
    if (d.toDateString() === now.toDateString()) return `${t('date.today')}, ${two(d.getHours())}:${two(d.getMinutes())}`
    const day = `${d.getDate()} ${monthShort(d)}`
    return d.getFullYear() === now.getFullYear() ? `${weekdayShort(d)} ${day}` : `${day} ${d.getFullYear()}`
}

/** A player's place in a game from its totals: 1 plus the players who scored more (a tie shares the place). */
export const placeOf = (totals: number[], seatIndex: number): number => 1 + totals.filter(t => t > totals[seatIndex]).length
