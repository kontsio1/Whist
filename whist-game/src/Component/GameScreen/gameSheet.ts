import {
    callsGetRequest, dealerGetRequest, scoresGetRequest, tricksGetRequest
} from "../../Constants";
import {
    Cell, checkCall, checkTrick, forbiddenCall, requiredTricks, roundIssues, RoundIssues
} from "../../Utils/gameRules";

// The game as one list of rounds, built from what the server holds. Plain functions, so they can be unit tested.

export type Kind = 'call' | 'won'

export interface SheetCell {
    call: number | null
    won: number | null
    points: number | null
}

export interface SheetRound {
    roundNo: number
    cards: number
    // index of the player who deals (0-based), null until the first dealer has been chosen
    dealer: number | null
    cells: SheetCell[]
    issues: RoundIssues
}

export interface Slot {
    roundNo: number
    player: number
    kind: Kind
}

const num = (value: Cell): number | null => typeof value === 'number' && !Number.isNaN(value) ? value : null
const at = (row: object | undefined, player: number): number | null =>
    num((row as Record<string, Cell> | undefined)?.[`player${player + 1}`])

// the server's createDealerTable: rounds = floor(104 / players) - 1, cards go up from 1 and then back down
export const roundCount = (players: number): number => Math.floor(104 / players) - 1
export const cardsInRound = (players: number, roundNo: number): number => {
    const total = Math.floor(104 / players)
    return roundNo <= Math.floor(total / 2) ? roundNo : total - roundNo
}

export const buildRounds = (
    playerCount: number,
    dealers: dealerGetRequest[],
    calls: callsGetRequest[] | undefined,
    tricks: tricksGetRequest[] | undefined,
    scores: scoresGetRequest[] | undefined,
): SheetRound[] => {
    if (playerCount === 0) return []
    // before the first dealer is chosen there is no dealer table: the rounds still follow the same counts
    const table = [...dealers].sort((a, b) => a.roundno - b.roundno)
    const total = table.length > 0 ? table.length : roundCount(playerCount)
    return Array.from({length: total}, (_, i) => {
        const roundNo = i + 1
        const info = table[i]
        const callsRow = calls?.find((c) => c.roundno === roundNo)
        const tricksRow = tricks?.find((t) => t.roundno === roundNo)
        const scoresRow = scores?.find((s) => s.roundno === roundNo)
        const cards = info?.cards ?? cardsInRound(playerCount, roundNo)
        const dealer = info?.dealerplayer == null ? null : Number(info.dealerplayer) - 1
        const cells = Array.from({length: playerCount}, (_, p): SheetCell => {
            const call = at(callsRow, p), won = at(tricksRow, p)
            // the server's score when there is one, otherwise the same sum: 2 a trick, +10 for an exact call
            const points = at(scoresRow, p) ?? (call !== null && won !== null ? won * 2 + (call === won ? 10 : 0) : null)
            return {call, won, points}
        })
        return {
            roundNo, cards, dealer: dealer !== null && dealer >= 0 && dealer < playerCount ? dealer : null, cells,
            issues: roundIssues(cards, cells.map((c) => c.call), cells.map((c) => c.won)),
        }
    })
}

export const isComplete = (round: SheetRound): boolean => round.cells.every((c) => c.call !== null && c.won !== null)

// the first round that is not finished; null when every round is
export const currentRound = (rounds: SheetRound[]): SheetRound | null => rounds.find((r) => !isComplete(r)) ?? null

export const phaseOf = (round: SheetRound): Kind => round.cells.some((c) => c.call === null) ? 'call' : 'won'

// the players of a round in the order they act: the one after the dealer first, the dealer last
export const orderOf = (round: SheetRound): number[] => {
    const n = round.cells.length
    return Array.from({length: n}, (_, i) => ((round.dealer ?? -1) + 1 + i) % n)
}

// the number the table is waiting for: the calls first, then the tricks
export const nextSlot = (rounds: SheetRound[]): Slot | null => {
    const round = currentRound(rounds)
    if (!round) return null
    const kind = phaseOf(round)
    const player = orderOf(round).find((p) => (kind === 'call' ? round.cells[p].call : round.cells[p].won) === null)
    return player === undefined ? null : {roundNo: round.roundNo, player, kind}
}

export const totals = (rounds: SheetRound[], playerCount: number): number[] =>
    Array.from({length: playerCount}, (_, p) => rounds.reduce((acc, r) => acc + (r.cells[p].points ?? 0), 0))

// 1 = best; players on the same total share a rank
export const ranks = (scores: number[]): number[] => scores.map((s) => 1 + scores.filter((o) => o > s).length)

// the numbers the picker offers for one cell, and whether the rules allow each one
export interface PickerNumber {
    value: number
    allowed: boolean
}

const othersOfCell = (round: SheetRound, player: number, kind: Kind): Cell[] =>
    round.cells.filter((_, p) => p !== player).map((c) => kind === 'call' ? c.call : c.won)

export const pickerNumbers = (round: SheetRound, player: number, kind: Kind): PickerNumber[] => {
    const others = othersOfCell(round, player, kind)
    const current = round.cells[player][kind === 'call' ? 'call' : 'won']
    return Array.from({length: round.cards + 1}, (_, value) => ({
        value,
        allowed: (kind === 'call' ? checkCall(round.cards, others, value) : checkTrick(round.cards, others, value, current)).ok
    }))
}

// the one line under the picker that says why numbers are greyed (nothing when none is)
export const pickerReason = (round: SheetRound, player: number, kind: Kind, numbers: PickerNumber[]): string | null => {
    if (numbers.every((n) => n.allowed)) return null
    const others = othersOfCell(round, player, kind)
    if (kind === 'call') {
        const forbidden = forbiddenCall(round.cards, others)
        return forbidden === null ? null : `Greyed: as the last to call you can't call ${forbidden}, the calls would add up to ${round.cards}.`
    }
    const required = requiredTricks(round.cards, others)
    return required !== null
        ? `Greyed: the tricks must add up to ${round.cards}, so this one is ${required}.`
        : `Greyed: the tricks can't add up to more than ${round.cards}.`
}
