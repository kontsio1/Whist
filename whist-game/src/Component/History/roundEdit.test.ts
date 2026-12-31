import {GameDetail} from "../../Utils/gamesApi";
import {draftIssues, draftOf, isComplete, leaderChange, pointsOf, sameDraft, toEntries, totalsWith} from "./roundEdit";
import {gameDate, ordinal, placeOf} from "./format";

const entry = (seat: number, calls: number | null, tricks: number | null) =>
    ({seat, calls, tricks, score: calls === null || tricks === null ? null : tricks * 2 + (calls === tricks ? 10 : 0)})

// Ann leads 12 to 10 after round 1 (1 card); round 2 (2 cards) is not played yet
const game: GameDetail = {
    id: 4, status: 'in_progress', startedAt: '2026-12-20T10:00:00Z', finishedAt: null, playerCount: 2,
    players: [
        {seat: 1, playerId: 11, name: 'Ann', nameInGame: 'Ann', totalScore: 12},
        {seat: 2, playerId: 12, name: 'Ben', nameInGame: 'Ben', totalScore: 10},
    ],
    rounds: [
        {roundNo: 1, cards: 1, dealerSeat: 2, entries: [entry(1, 1, 1), entry(2, 0, 0)]},
        {roundNo: 2, cards: 2, dealerSeat: 1, entries: [entry(1, null, null), entry(2, null, null)]},
    ],
}

test('points: 2 per trick and 10 for an exact call, nothing until both are known', () => {
    expect([pointsOf(1, 1), pointsOf(0, 1), pointsOf(null, 1), pointsOf(1, null)]).toEqual([12, 2, null, null])
})

test('the draft starts from the round as saved, one number per seat', () => {
    expect(draftOf(game, 1)).toEqual({calls: [1, 0], tricks: [1, 0]})
    expect(draftOf(game, 2)).toEqual({calls: [null, null], tricks: [null, null]})
    expect(isComplete(draftOf(game, 1))).toBe(true)
    expect(isComplete(draftOf(game, 2))).toBe(false)
    expect(sameDraft(draftOf(game, 1), {calls: [1, 0], tricks: [1, 0]})).toBe(true)
})

test('the rules are the game screen\'s: tricks must add up to the cards, calls must not', () => {
    expect(draftIssues(2, {calls: [1, 0], tricks: [1, 1]})).toEqual({})
    expect(draftIssues(2, {calls: [1, 1], tricks: [1, 1]}).calls).toMatch(/add up to 2/)
    expect(draftIssues(2, {calls: [0, 0], tricks: [2, 1]}).tricks).toMatch(/add up to 3/)
    expect(draftIssues(2, {calls: [1, null], tricks: [null, null]})).toEqual({}) // only complete columns are judged
})

test('what is sent is one entry per seat, nulls kept', () => {
    expect(toEntries(game, {calls: [1, null], tricks: [0, 1]})).toEqual([{seat: 1, calls: 1, tricks: 0}, {seat: 2, calls: null, tricks: 1}])
})

test('totals follow the draft, and the leader change is named only when the leader really changes', () => {
    // round 1 corrected: Ann called 0 and won 0 (10), Ben called 0 and won 1 (2): hmm, 0+1 = 1 card, calls 0+0 allowed
    const fix = {calls: [0, 0], tricks: [0, 1]}
    expect(totalsWith(game, 1, fix)).toEqual([10, 2])
    expect(leaderChange(game, 1, fix)).toBeNull() // Ann still leads
    const swap = {calls: [0, 1], tricks: [0, 1]} // Ann 10, Ben 12
    expect(totalsWith(game, 1, swap)).toEqual([10, 12])
    expect(leaderChange(game, 1, swap)).toEqual({names: ['Ben'], total: 12})
    const tie = {calls: [0, 0], tricks: [1, 0]} // Ann 2, Ben 10
    expect(leaderChange(game, 1, tie)).toEqual({names: ['Ben'], total: 10})
})

test('place: a tie shares it; ordinals; dates', () => {
    expect([placeOf([30, 30, 12], 0), placeOf([30, 30, 12], 1), placeOf([30, 30, 12], 2)]).toEqual([1, 1, 3])
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd'])
    const now = new Date('2026-12-31T12:00:00')
    expect(gameDate('2026-12-31T09:05:00', now)).toMatch(/^Today, /)
    expect(gameDate('2026-12-29T09:05:00', now)).toBe('Tue 29 Dec')
    expect(gameDate('2025-12-24T09:05:00', now)).toBe('24 Dec 2025')
    expect(gameDate('nonsense', now)).toBe('')
})
