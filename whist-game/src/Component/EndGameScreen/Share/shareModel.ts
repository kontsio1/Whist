import {GameData, scoreRound} from "../../Autoplay/autoplayFlow";
import {buildRounds, longestStreak, rankPlayers, RoundRow} from "../../../Utils/gameStats";
import {joinNames, ordinal, playedRounds, Standing, winnerResult} from "../winnerResult";
import {SHARE_COPY as C} from "./shareCopy";

// Everything the two cards and the copied text say, worked out from the game's own rows (nothing is stored).

export interface ShareAwards {
    /** most exact calls (call equal to tricks); null when nobody had one */
    sharpest: { players: number[], exact: number } | null
    /** longest run of rounds in a row with an exact call, from 2 in a row */
    streak: { players: number[], length: number } | null
    /** biggest gap between the worst place held after any round and the final place, from 2 places up */
    comeback: { players: number[], climb: number, from: number, to: number } | null
}

export interface ShareModel {
    names: string[]
    standings: Standing[]
    winners: Standing[]
    tied: boolean
    draw: boolean
    margin: number
    rounds: number
    awards: ShareAwards
}

/** The players holding the highest value, or null when it is below the minimum. Level players share. */
const top = (values: number[], min: number): { players: number[], value: number } | null => {
    const value = Math.max(...values)
    if (!(value >= min)) return null
    return {players: values.flatMap((v, p) => v === value ? [p] : []), value}
}

export const shareModel = (data: GameData): ShareModel => {
    const result = winnerResult(data)
    const n = data.playerNames.length
    const played = playedRounds(data).sort((a, b) => a - b)
    const calls = data.calls as unknown as RoundRow[], tricks = data.tricks as unknown as RoundRow[]
    const rounds = data.playerNames.map((_, p) => buildRounds(`player${p + 1}`, calls, tricks, data.dealers)
        .filter(r => played.includes(r.round)))

    const sharpest = top(rounds.map(rs => rs.filter(r => r.hit).length), 1)
    const streak = top(rounds.map(rs => longestStreak(rs).length), 2)

    // the place of every player after each completed round
    const running = new Array<number>(n).fill(0)
    const worst = new Array<number>(n).fill(1)
    played.forEach(round => {
        const row = data.scores.find(s => scoreRound(s) === round) as unknown as Record<string, unknown> | undefined
        data.playerNames.forEach((_, p) => {
            const v = row?.[`player${p + 1}`]
            running[p] += typeof v === 'number' ? v : 0
        })
        rankPlayers(running).ranks.forEach((place, p) => { worst[p] = Math.max(worst[p], place) })
    })
    const final = result.standings.reduce((places, s) => { places[s.player] = s.place; return places }, new Array<number>(n).fill(1))
    const climbs = worst.map((w, p) => w - final[p])
    const climb = top(climbs, 2)

    return {
        names: data.playerNames,
        standings: result.standings, winners: result.winners, tied: result.tied,
        draw: result.tied && result.winners.length === result.standings.length,
        margin: result.margin, rounds: result.rounds,
        awards: {
            sharpest: sharpest && {players: sharpest.players, exact: sharpest.value},
            streak: streak && {players: streak.players, length: streak.value},
            comeback: climb && {players: climb.players, climb: climb.value, from: worst[climb.players[0]], to: final[climb.players[0]]},
        },
    }
}

// ---- wording shared by the cards and the text ----

export const headline = (m: ShareModel): string => {
    const names = m.winners.map(w => w.name)
    return m.draw ? C.draw : m.tied ? C.winPlural(joinNames(names)) : C.wins(names[0])
}

export const subline = (m: ShareModel): string =>
    `${m.tied ? C.leadTied(m.winners[0].total) : C.lead(m.margin)} \u00b7 ${C.rounds(m.rounds)}`

/** "Ann", "Ann & Ben", "Ann +2" or "Everyone" (for the cards, where space is short). */
export const shortNames = (m: ShareModel, players: number[]): string =>
    players.length > 2 && players.length === m.names.length ? C.everyone : players.length <= 2 ? players.map(p => m.names[p]).join(C.amp) : C.more(m.names[players[0]], players.length - 1)

/** The place a climb started from: "last" when it was the bottom of a table of three or more. */
const fromPlace = (m: ShareModel, from: number) => from === m.names.length && from > 2 ? C.last : ordinal(from)

export interface AwardLine {
    id: 'winner' | 'sharpest' | 'streak' | 'comeback'
    rank: string // the playing card
    suit: string
    label: string
    names: string | null // null: nobody this time
    value: string
    textLabel: string
    textValue: string
}

export const awardLines = (m: ShareModel): AwardLine[] => {
    const {sharpest, streak, comeback} = m.awards
    const all = (players: number[]) => joinNames(players.map(p => m.names[p]))
    const winnerPlayers = m.winners.map(w => w.player)
    const climbText = comeback && (comeback.players.length === 1
        ? `${fromPlace(m, comeback.from)} \u2192 ${ordinal(comeback.to)}` : C.upPlaces(comeback.climb))
    return [
        {id: 'winner', rank: 'A', suit: '\u2660', label: C.awardWinner, names: shortNames(m, winnerPlayers), value: C.pts(m.winners[0].total),
            textLabel: C.textAwardWinner, textValue: `${all(winnerPlayers)}, ${C.pts(m.winners[0].total)}`},
        {id: 'sharpest', rank: 'K', suit: '\u2665', label: C.awardSharpest, names: sharpest && shortNames(m, sharpest.players),
            value: sharpest ? C.exact(sharpest.exact) : C.nobody,
            textLabel: C.textSharpest, textValue: sharpest ? `${all(sharpest.players)}, ${C.textExact(sharpest.exact)}` : C.textNobody},
        {id: 'streak', rank: 'Q', suit: '\u2663', label: C.awardStreak, names: streak && shortNames(m, streak.players),
            value: streak ? C.inARow(streak.length) : C.nobody,
            textLabel: C.textStreak, textValue: streak ? `${all(streak.players)}, ${C.textInARow(streak.length)}` : C.textNobody},
        {id: 'comeback', rank: 'J', suit: '\u2666', label: C.awardComeback, names: comeback && shortNames(m, comeback.players),
            value: comeback ? climbText! : C.nobody,
            textLabel: C.textComeback, textValue: comeback ? `${all(comeback.players)}, ${C.textClimb(comeback.climb)}` : C.textNobody},
    ]
}

/** The plain text for the clipboard: the winner, the standings and the awards. */
export const shareText = (m: ShareModel): string => {
    const places = m.standings.map(s => `${ordinal(s.place)} ${s.name} ${s.total}`)
    const awards = awardLines(m).map(a => `${a.suit} ${a.textLabel}: ${a.textValue}`)
    return [C.textTitle(`${headline(m)} ${subline(m)}`), '', ...places, '', ...awards].join('\n')
}
