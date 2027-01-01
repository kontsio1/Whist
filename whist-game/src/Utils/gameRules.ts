// The two rules of the game that the app checks, as plain functions so they can be unit tested:
//  - calls: the calls of a round must not add up to the number of cards (so somebody is always wrong)
//  - tricks: the tricks of a finished round must add up to exactly the number of cards
// A "cell" is one player's number for a round, null/undefined while it has not been entered.

import {t} from "../i18n";

export type Cell = number | null | undefined

export interface RuleResult {
    ok: boolean
    message?: string
    // the one number that would break (calls) or satisfy (tricks) the rule, when it can be worked out
    hint?: number
}

const isNumber = (cell: Cell): cell is number => typeof cell === 'number' && !Number.isNaN(cell)

// the sum of the cells, or null while any of them is still missing (or there are none)
export const totalIfComplete = (cells: Cell[]): number | null =>
    cells.length > 0 && cells.every(isNumber) ? (cells as number[]).reduce((acc, c) => acc + c, 0) : null

export const playerKeys = (playerCount: number): string[] =>
    Array.from({length: playerCount}, (_, i) => `player${i + 1}`)

// one round's numbers for everybody except `player`
export const othersOf = (row: object | undefined, player: string, playerCount: number): Cell[] =>
    playerKeys(playerCount).filter((key) => key !== player).map((key) => {
        const value = (row as Record<string, Cell> | undefined)?.[key]
        return isNumber(value) ? value : null
    })

// What the last player to call may not call. null while someone else has still to call.
export const forbiddenCall = (cards: number, others: Cell[]): number | null => {
    const total = totalIfComplete(others)
    if (total === null) return null
    const forbidden = cards - total
    return forbidden >= 0 ? forbidden : null
}

// What the last player to take tricks must have taken. null while someone else has still to enter theirs.
export const requiredTricks = (cards: number, others: Cell[]): number | null => {
    const total = totalIfComplete(others)
    return total === null ? null : cards - total
}

// a whole number of tricks or calls, from 0 up to the cards (this also turns away NaN and fractions)
const inRange = (value: number, cards: number): boolean => Number.isInteger(value) && value >= 0 && value <= cards

export const checkCall = (cards: number, others: Cell[], value: number): RuleResult => {
    if (!inRange(value, cards)) {
        return {ok: false, message: t('rules.callRange', {cards})}
    }
    const forbidden = forbiddenCall(cards, others)
    if (forbidden !== null && value === forbidden) {
        return {
            ok: false,
            hint: forbidden,
            message: t('rules.callForbidden', {value, cards})
        }
    }
    return {ok: true}
}

// `current` is what the cell holds now. A cell that is already filled can always be edited within the range:
// when everybody else is in, the only value that fits is the one it already has, so insisting on it would make a
// mistake impossible to fix (swapping two players' tricks, say). The round is flagged by roundIssues while it is wrong.
// Only the cell that completes a round (empty until now) has to make the tricks add up.
export const checkTrick = (cards: number, others: Cell[], value: number, current?: Cell): RuleResult => {
    if (!inRange(value, cards)) {
        return {ok: false, message: t('rules.trickRange', {cards})}
    }
    if (isNumber(current)) return {ok: true}
    const required = requiredTricks(cards, others)
    if (required !== null) {
        return value === required
            ? {ok: true}
            : {
                ok: false,
                hint: required >= 0 ? required : undefined,
                message: required >= 0
                    ? t('rules.trickMust', {cards, required})
                    : t('rules.trickOver', {cards})
            }
    }
    const taken = others.filter(isNumber).reduce((acc, c) => acc + c, 0) + value
    if (taken > cards) {
        return {ok: false, message: t('rules.trickTooMany', {taken, cards})}
    }
    return {ok: true}
}

export interface RoundIssues {
    calls?: string
    tricks?: string
}

// Problems in a round that is already entered (for example after a cell was changed): only complete rounds count.
export const roundIssues = (cards: number | undefined, calls: Cell[], tricks: Cell[]): RoundIssues => {
    const issues: RoundIssues = {}
    if (cards === undefined) return issues
    const callTotal = totalIfComplete(calls)
    if (callTotal !== null && callTotal === cards) {
        issues.calls = t('rules.callsSum', {cards})
    }
    const trickTotal = totalIfComplete(tricks)
    if (trickTotal !== null && trickTotal !== cards) {
        issues.tricks = t('rules.tricksSum', {total: trickTotal, count: cards})
    }
    return issues
}

// A player's points for a round, worked out the way the server does (server/rules.js entryScore): 2 for every trick
// won, +10 when the call was exact; null while the call or the tricks are missing.
export const entryScore = (call: Cell, won: Cell): number | null =>
    isNumber(call) && isNumber(won) ? won * 2 + (call === won ? 10 : 0) : null
