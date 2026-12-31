import {GameDetail, RoundEntryInput} from "../../Utils/gamesApi";
import {Cell, roundIssues, RoundIssues} from "../../Utils/gameRules";

// The logic of the Edit-a-round screen without any screen: the draft being edited, the rules (the game's own, from
// gameRules.ts), the points, and whether the correction changes who leads. The server checks every rule again.

/** One round being edited: a call and a tricks-won number for each seat (index 0 is seat 1); null until entered. */
export interface RoundDraft {
    calls: Cell[]
    tricks: Cell[]
}

export const draftOf = (game: GameDetail, roundNo: number): RoundDraft => {
    const entries = game.rounds.find(r => r.roundNo === roundNo)?.entries ?? []
    const of = (pick: 'calls' | 'tricks') => game.players.map(p => entries.find(e => e.seat === p.seat)?.[pick] ?? null)
    return {calls: of('calls'), tricks: of('tricks')}
}

/** 2 points per trick, 10 more for an exact call; null while the call or the tricks are missing. */
export const pointsOf = (call: Cell, tricks: Cell): number | null =>
    typeof call === 'number' && typeof tricks === 'number' ? tricks * 2 + (call === tricks ? 10 : 0) : null

export const draftIssues = (cards: number, draft: RoundDraft): RoundIssues => roundIssues(cards, draft.calls, draft.tricks)

export const isComplete = (draft: RoundDraft) => [...draft.calls, ...draft.tricks].every(c => typeof c === 'number')

export const sameDraft = (a: RoundDraft, b: RoundDraft) => JSON.stringify(a) === JSON.stringify(b)

/** What goes to the server: one entry per seat. */
export const toEntries = (game: GameDetail, draft: RoundDraft): RoundEntryInput[] =>
    game.players.map((p, i) => ({seat: p.seat, calls: draft.calls[i] ?? null, tricks: draft.tricks[i] ?? null}))

/** Every seat's total with this round replaced by the draft (index = seat order of `game.players`). */
export const totalsWith = (game: GameDetail, roundNo: number, draft: RoundDraft): number[] =>
    game.players.map((p, i) => game.rounds.reduce((sum, r) => {
        const own = r.roundNo === roundNo ? pointsOf(draft.calls[i], draft.tricks[i]) : r.entries.find(e => e.seat === p.seat)?.score ?? null
        return sum + (own ?? 0)
    }, 0))

const leaderSeats = (totals: number[]) => totals.map((t, i) => t === Math.max(...totals) ? i : -1).filter(i => i >= 0)

/** Who leads (or wins, when the game is finished) before and after the correction; null when it is the same. */
export const leaderChange = (game: GameDetail, roundNo: number, draft: RoundDraft): { names: string[], total: number } | null => {
    const before = leaderSeats(game.players.map(p => p.totalScore))
    const totals = totalsWith(game, roundNo, draft)
    const after = leaderSeats(totals)
    if (before.join() === after.join()) return null
    return {names: after.map(i => game.players[i].name), total: Math.max(...totals)}
}
