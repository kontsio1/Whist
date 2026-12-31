import {GameDetail} from "./gamesApi";
import {dateText, leadersOf, progressText, rematchDealerSeat, resultText, roundsPlayedIn} from "./pastGames";

const p = (name: string, totalScore: number) => ({name, totalScore})

test('the winner, leader or last leader is named with the points; ties name everyone; nobody leads before a score', () => {
    expect(resultText('finished', [p('Ann', 40), p('Ben', 52)])).toEqual({text: 'Ben wins', points: 52})
    expect(resultText('in_progress', [p('Ann', 40), p('Ben', 52)])).toEqual({text: 'Ben leads', points: 52})
    expect(resultText('abandoned', [p('Ann', 40), p('Ben', 52)])).toEqual({text: 'Ben led', points: 52})
    expect(resultText('finished', [p('Ann', 52), p('Ben', 52), p('Cat', 3)])).toEqual({text: 'Ann and Ben win', points: 52})
    expect(resultText('in_progress', [p('Ann', 5), p('Ben', 5), p('Cat', 5)])).toEqual({text: '3 players lead', points: 5})
    expect(resultText('in_progress', [p('Ann', 0), p('Ben', 0)])).toBeNull()
    expect(leadersOf([p('Ann', 0)]).names).toEqual([])
})

test('a very long name is cut so the line stays one line', () => {
    expect(resultText('finished', [p('Bartholomew-James the Third of Kent', 9)])?.text).toBe('Bartholomew-James t… wins')
})

test('dates read as today, yesterday, a weekday inside the week, or the full date', () => {
    const now = new Date(2026, 11, 31, 20, 0) // Thu 31 Dec 2026
    const at = (y: number, m: number, d: number, h = 19, min = 40) => new Date(y, m, d, h, min).toISOString()
    expect(dateText(at(2026, 11, 31), now)).toBe('Today, 19:40')
    expect(dateText(at(2026, 11, 30, 9, 5), now)).toBe('Yesterday, 09:05')
    expect(dateText(at(2026, 11, 28), now)).toBe('Mon 28 Dec')
    expect(dateText(at(2026, 11, 24), now)).toBe('24 Dec 2026')
    expect(dateText('nonsense', now)).toBe('')
})

test('progress: rounds of a finished game, or the next round of an unfinished one', () => {
    expect(progressText({status: 'finished', roundsPlayed: 25, totalRounds: 25})).toBe('25 rounds')
    expect(progressText({status: 'in_progress', roundsPlayed: 6, totalRounds: 25})).toBe('round 7 of 25')
    expect(progressText({status: 'abandoned', roundsPlayed: 0, totalRounds: 33})).toBe('round 1 of 33')
})

const entry = (seat: number, calls: number | null, tricks: number | null) => ({seat, calls, tricks, score: null})
const game = (dealers: number[], entries: ReturnType<typeof entry>[][], playerCount = 3): GameDetail => ({
    id: 1, status: 'abandoned', startedAt: '', finishedAt: null, playerCount,
    players: Array.from({length: playerCount}, (_, i) => ({seat: i + 1, playerId: i + 10, name: `P${i + 1}`, nameInGame: `P${i + 1}`, totalScore: 0})),
    rounds: dealers.map((d, i) => ({roundNo: i + 1, cards: i + 1, dealerSeat: d, entries: entries[i] ?? []})),
})

test('the rematch deals one seat on from the first dealer, wrapping round', () => {
    expect(rematchDealerSeat(game([1, 2, 3], []))).toBe(2)
    expect(rematchDealerSeat(game([3, 1, 2], []))).toBe(1)
    expect(rematchDealerSeat(game([2], [], 2))).toBe(1)
})

test('rounds played counts rounds in which everyone has a call and the tricks', () => {
    const full = [entry(1, 1, 1), entry(2, 0, 0), entry(3, 0, 0)]
    const partial = [entry(1, 1, null), entry(2, 0, null), entry(3, null, null)]
    expect(roundsPlayedIn(game([1, 2, 3], [full, partial, []]))).toBe(1)
})
