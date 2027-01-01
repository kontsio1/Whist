import {GameRows} from "./gamesApi";
import {entryScore} from "./gameRules";
import {EntryKind} from "./gamesApi";

// One call or tricks number as the table shows it before the server has it, and the helpers that compare the table
// with what the server then reports. Plain functions, so they can be unit tested.

export interface Pick {
    kind: EntryKind
    roundNo: number
    seat: number // 1-based, as the server numbers the seats
    value: number
}

type Row = { roundno: number } & Record<string, number | null>

const upsert = <T extends { roundno: number }>(rows: T[], roundNo: number, seat: number, value: number, players: number): T[] => {
    const key = `player${seat}`
    const found = rows.find((r) => r.roundno === roundNo)
    if (found) return rows.map((r) => r === found ? {...r, [key]: value} : r)
    // like toRows: a row has a column for every seat, null where nothing is entered
    const fresh: Row = {roundno: roundNo}
    for (let s = 1; s <= players; s++) fresh[`player${s}`] = s === seat ? value : null
    return [...rows, fresh as unknown as T].sort((a, b) => a.roundno - b.roundno)
}

const cellOf = (row: object | undefined, seat: number): number | null => {
    const v = (row as Record<string, number | null | undefined> | undefined)?.[`player${seat}`]
    return typeof v === 'number' ? v : null
}

// the points of every seat of a round from its calls and tricks rows, in the row shape of GameRows.scores
const scoresOf = (rows: GameRows, roundNo: number): Row => {
    const calls = rows.calls.find((r) => r.roundno === roundNo), tricks = rows.tricks.find((r) => r.roundno === roundNo)
    const row: Row = {roundno: roundNo}
    for (let s = 1; s <= rows.names.length; s++) row[`player${s}`] = entryScore(cellOf(calls, s), cellOf(tricks, s))
    return row
}

/** The game with one more number in it: the cell, and the round's points worked out locally with the server's own rule
 *  (a scores row exists once the round has both a call and a tricks number, as in toRows). */
export const applyPick = (rows: GameRows, pick: Pick): GameRows => {
    const players = rows.names.length
    const next: GameRows = pick.kind === 'call'
        ? {...rows, calls: upsert(rows.calls, pick.roundNo, pick.seat, pick.value, players)}
        : {...rows, tricks: upsert(rows.tricks, pick.roundNo, pick.seat, pick.value, players)}
    const has = (list: { roundno: number }[]) => list.some((r) => r.roundno === pick.roundNo)
    if (!has(next.calls) || !has(next.tricks)) return next
    const score = scoresOf(next, pick.roundNo) as unknown as GameRows['scores'][number]
    return {...next, scores: [...next.scores.filter((r) => r.roundno !== pick.roundNo), score].sort((a, b) => a.roundno - b.roundno)}
}

/** The rounds whose points differ between the table's own figures and the server's (for the console). */
export const scoreMismatches = (local: GameRows, server: GameRows): string[] => {
    const out: string[] = []
    const rounds = new Set([...local.scores, ...server.scores].map((r) => r.roundno))
    rounds.forEach((roundNo) => {
        const a = local.scores.find((r) => r.roundno === roundNo), b = server.scores.find((r) => r.roundno === roundNo)
        for (let s = 1; s <= server.names.length; s++) {
            if (cellOf(a, s) !== cellOf(b, s)) out.push(`round ${roundNo} seat ${s}: table ${cellOf(a, s)}, server ${cellOf(b, s)}`)
        }
    })
    return out
}
