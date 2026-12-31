import {t} from "../i18n";

// The seating list of the game setup screen, as plain functions: who may sit, who moves where, who deals first.

export const MIN_PLAYERS = 2
export const MAX_PLAYERS = 6
export const MAX_NAME = 20

export interface Seating {
    names: string[]
    dealer: number // index in `names` of the player who deals round 1
}

const length = (text: string) => Array.from(text).length // by characters, so an emoji counts once

/** Why `name` may not join `names`, or '' when it may. The text is shown to the player as it is. */
export const nameProblem = (name: string, names: string[]): string => {
    const n = name.trim()
    if (!n) return t('setup.nameEmpty')
    if (length(n) > MAX_NAME) return t('setup.nameLong', {max: MAX_NAME})
    if (names.some(x => x.toLowerCase() === n.toLowerCase())) return t('setup.nameTaken', {name: n})
    if (names.length >= MAX_PLAYERS) return t('setup.full', {max: MAX_PLAYERS})
    return ''
}

/** The first `MAX_NAME` characters of `text`, and whether anything had to be cut. */
export const clipName = (text: string): { text: string, cut: boolean } => {
    const chars = Array.from(text)
    return chars.length > MAX_NAME ? {text: chars.slice(0, MAX_NAME).join(''), cut: true} : {text, cut: false}
}

/** The seats of a new game for POST /games: the id of a player the server already knows (same name, case and extra
 *  spaces ignored), otherwise the name, which the server turns into a new player. */
export const playersFor = (names: string[], known: { id: number, name: string }[]): (number | string)[] => {
    const key = (n: string) => n.trim().replace(/\s+/g, ' ').toLowerCase()
    return names.map(n => known.find(p => key(p.name) === key(n))?.id ?? n.trim())
}

export const addPlayer = (seating: Seating, name: string): Seating =>
    ({...seating, names: [...seating.names, name.trim()]})

/** Moves the player in seat `from` to seat `to`; the dealer stays the same person. */
export const movePlayer = (seating: Seating, from: number, to: number): Seating => {
    const {names} = seating
    if (from === to || from < 0 || to < 0 || from >= names.length || to >= names.length) return seating
    const dealerName = names[seating.dealer]
    const next = [...names]
    const [moved] = next.splice(from, 1)
    next.splice(to, 0, moved)
    return {names: next, dealer: next.indexOf(dealerName)}
}

/** Removes a seat. If the dealer leaves, the dealer is the player now in that seat (or the last one). */
export const removePlayer = (seating: Seating, index: number): Seating => {
    if (index < 0 || index >= seating.names.length) return seating
    const names = seating.names.filter((_, i) => i !== index)
    let dealer = seating.dealer
    if (index < dealer) dealer--
    return {names, dealer: Math.max(0, Math.min(dealer, names.length - 1))}
}

export const setDealer = (seating: Seating, index: number): Seating =>
    index >= 0 && index < seating.names.length ? {...seating, dealer: index} : seating

/** Seat the dragged row ends up in: `rows` row heights down from `from`, kept inside the list. */
export const dropSeat = (from: number, movedPx: number, rowHeight: number, count: number): number =>
    Math.max(0, Math.min(count - 1, from + Math.round(movedPx / rowHeight)))

export const canStart = (seating: Seating) => seating.names.length >= MIN_PLAYERS

export const startLabel = (seating: Seating): string =>
    canStart(seating) ? t('setup.startLabel', {name: seating.names[seating.dealer]}) : t('setup.addMin', {min: MIN_PLAYERS})
