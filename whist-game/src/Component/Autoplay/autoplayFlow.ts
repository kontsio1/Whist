import {Cell, checkCall, checkTrick, forbiddenCall, requiredTricks, RuleResult} from "../../Utils/gameRules";
import {callsGetRequest, dealerGetRequest, scoresGetRequest, tricksGetRequest} from "../../Constants";
import {SHOW_RECAP} from "./autoplayConfig";

// The autoplay screen is a walk through the steps of every round:
//   deal -> call (one per player) -> play -> trick (one per player) -> recap -> next round's deal ... -> end
// Players take their turns left of the dealer first, the dealer last (so the dealer is the one with the call rule).
// Nothing is stored here: where you are is worked out from what the server already holds, so the table
// and autoplay always agree.

export type StepKind = 'deal' | 'call' | 'play' | 'trick' | 'recap' | 'end'

export interface Position {
    round: number
    kind: StepKind
    player: number // turn number (0 = first to play after the dealer), only for call and trick
}

export interface GameData {
    playerNames: string[]
    dealers: dealerGetRequest[]
    calls: callsGetRequest[]
    tricks: tricksGetRequest[]
    scores: scoresGetRequest[]
}

// ---- the steps of a round ----

export const stepsOf = (playerCount: number): Position[] => {
    const turns = Array.from({length: playerCount}, (_, player) => player)
    return [
        {round: 0, kind: 'deal', player: 0},
        ...turns.map((player) => ({round: 0, kind: 'call' as const, player})),
        {round: 0, kind: 'play', player: 0},
        ...turns.map((player) => ({round: 0, kind: 'trick' as const, player})),
        ...(SHOW_RECAP ? [{round: 0, kind: 'recap' as const, player: 0}] : [])
    ]
}

export const stepsPerRound = (playerCount: number) => stepsOf(playerCount).length

export const stepIndex = (pos: Position, playerCount: number): number => {
    const steps = stepsOf(playerCount)
    const index = steps.findIndex((s) => s.kind === pos.kind && s.player === pos.player)
    return index >= 0 ? index : steps.length
}

const atIndex = (round: number, index: number, playerCount: number): Position =>
    ({...stepsOf(playerCount)[index], round})

// one number for the whole game, to compare two positions
export const rankOf = (pos: Position, playerCount: number): number =>
    (pos.round - 1) * stepsPerRound(playerCount) + stepIndex(pos, playerCount)

// 0 while the dealer table does not exist yet (before the first dealer is chosen)
export const lastRound = (data: GameData): number => data.dealers.length

export const next = (pos: Position, data: GameData): Position => {
    const n = data.playerNames.length
    if (pos.kind === 'end') return pos
    const index = stepIndex(pos, n)
    if (index < stepsPerRound(n) - 1) return atIndex(pos.round, index + 1, n)
    return pos.round >= lastRound(data) ? {round: pos.round, kind: 'end', player: 0} : atIndex(pos.round + 1, 0, n)
}

// null at the very first step
export const previous = (pos: Position, data: GameData): Position | null => {
    const n = data.playerNames.length
    if (pos.kind === 'end') return atIndex(pos.round, stepsPerRound(n) - 1, n)
    const index = stepIndex(pos, n)
    if (index > 0) return atIndex(pos.round, index - 1, n)
    return pos.round > 1 ? atIndex(pos.round - 1, stepsPerRound(n) - 1, n) : null
}

// ---- reading the game ----

export const cardsIn = (data: GameData, round: number): number =>
    data.dealers.find((d) => d.roundno === round)?.cards ?? 1

// 1-based number of the player who deals, undefined until the first dealer has been chosen
export const dealerIn = (data: GameData, round: number): number | undefined => {
    const dealer = Number(data.dealers.find((d) => d.roundno === round)?.dealerplayer)
    return dealer > 0 ? dealer : undefined
}

// who plays in each turn, as 0-based player numbers: left of the dealer first, the dealer last
export const orderOf = (data: GameData, round: number): number[] => {
    const n = data.playerNames.length
    const dealer = dealerIn(data, round) ?? n
    return Array.from({length: n}, (_, turn) => (dealer + turn) % n)
}

// the server sends null for what is not entered yet
const valueOf = (row: object | undefined, player: number): number | undefined => {
    const value = (row as Record<string, unknown> | undefined)?.[`player${player + 1}`]
    return typeof value === 'number' ? value : undefined
}

export const callOf = (data: GameData, round: number, player: number) =>
    valueOf(data.calls.find((r) => r.roundno === round), player)
export const trickOf = (data: GameData, round: number, player: number) =>
    valueOf(data.tricks.find((r) => r.roundno === round), player)

const known = (values: (number | undefined)[]): number[] => values.filter((v): v is number => v !== undefined)

// each player's calls (or tricks) for a round, in turn order
const inTurns = (data: GameData, round: number, read: typeof callOf) =>
    orderOf(data, round).map((player) => read(data, round, player))

// where to open the screen: the first thing the game still needs
export const startPosition = (data: GameData): Position => {
    const rounds = lastRound(data)
    if (rounds === 0) return {round: 1, kind: 'deal', player: 0}
    for (let round = 1; round <= rounds; round++) {
        const calls = inTurns(data, round, callOf)
        const tricks = inTurns(data, round, trickOf)
        if (known(calls).length === 0) return {round, kind: 'deal', player: 0}
        const missingCall = calls.findIndex((v) => v === undefined)
        if (missingCall >= 0) return {round, kind: 'call', player: missingCall}
        if (known(tricks).length === 0) return {round, kind: 'play', player: 0}
        const missingTrick = tricks.findIndex((v) => v === undefined)
        if (missingTrick >= 0) return {round, kind: 'trick', player: missingTrick}
    }
    return {round: rounds, kind: 'end', player: 0}
}

// ---- a call or trick step ----

export interface EntryState {
    kind: 'call' | 'trick'
    cards: number
    player: number // 0-based player number of whoever is entering
    isLast: boolean
    value?: number
    called?: number // tricks step: what this player called
    // what the others have entered: only those who play before this player count, the rest are still empty
    others: Cell[]
    // calls: the number the last caller may not call
    forbidden: number | null
    // tricks: what the others have taken so far, and what the last player has to take
    taken: number
    required: number | null
    valid: boolean
}

const verdictFor = (entry: Pick<EntryState, 'kind' | 'cards' | 'others'>, value: number): RuleResult =>
    entry.kind === 'call' ? checkCall(entry.cards, entry.others, value) : checkTrick(entry.cards, entry.others, value)

export const entryState = (data: GameData, pos: Position): EntryState => {
    const n = data.playerNames.length
    const cards = cardsIn(data, pos.round)
    const order = orderOf(data, pos.round)
    const player = order[pos.player]
    const isLast = pos.player === n - 1
    const kind = pos.kind === 'call' ? 'call' : 'trick'
    const read = kind === 'call' ? callOf : trickOf
    const turns = inTurns(data, pos.round, read)
    // the shared rules look at everybody else; going back must not count the ones who play later
    const others: Cell[] = [...turns.slice(0, pos.player), ...Array(n - 1 - pos.player).fill(null)]
    const value = read(data, pos.round, player)
    const state: EntryState = {kind, cards, player, isLast, value, called: callOf(data, pos.round, player), others,
        forbidden: kind === 'call' ? forbiddenCall(cards, others) : null,
        taken: known(turns.slice(0, pos.player)).reduce((a, b) => a + b, 0),
        required: kind === 'trick' ? requiredTricks(cards, others) : null, valid: false}
    state.valid = value !== undefined && verdictFor(state, value).ok
    return state
}

// whether a number can be picked, by the shared rules; `message` says why not
export const checkEntry = (entry: EntryState, value: number): RuleResult => verdictFor(entry, value)
export const isAllowed = (entry: EntryState, value: number): boolean => verdictFor(entry, value).ok

export const canAdvance = (data: GameData, pos: Position, dealerPicked = true): boolean => {
    switch (pos.kind) {
        case 'deal': return pos.round > 1 || (dealerIn(data, 1) !== undefined && dealerPicked)
        case 'play':
        case 'recap': return true
        case 'call':
        case 'trick': return entryState(data, pos).valid
        default: return false
    }
}

// total of everybody's calls in a round, for the "play the round" screen
export const totalCalled = (data: GameData, round: number): number =>
    known(inTurns(data, round, callOf)).reduce((a, b) => a + b, 0)

// the same scoring the server uses, shown as a preview while the tricks are being entered
export const pointsFor = (called: number | undefined, tricks: number): number =>
    tricks * 2 + (called === tricks ? 10 : 0)

// ---- scores ----

// the server names the round `roundno` here (the shared type says roundNo), so read either
export const scoreRound = (row: scoresGetRequest): number =>
    (row as unknown as {roundno?: number}).roundno ?? row.roundNo

const scoreOf = (row: scoresGetRequest | undefined, player: number): number => {
    const value = (row as unknown as Record<string, unknown> | undefined)?.[`player${player + 1}`]
    return typeof value === 'number' ? value : 0
}

export const roundPoints = (data: GameData, round: number): number[] =>
    data.playerNames.map((_, p) => scoreOf(data.scores.find((r) => scoreRound(r) === round), p))

// each player's total over the rounds up to and including `round`
export const totalsAfter = (data: GameData, round: number): number[] =>
    data.playerNames.map((_, p) =>
        data.scores.filter((r) => scoreRound(r) <= round).reduce((sum, r) => sum + scoreOf(r, p), 0))

// player numbers, best first (ties keep the table order)
export const ranking = (totals: number[]): number[] =>
    totals.map((_, p) => p).sort((a, b) => totals[b] - totals[a] || a - b)
