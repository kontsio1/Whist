import {closestNext, MEDALS, medalPoints, medalProgress, medalsEarned} from "./medals";
import {GameRows, GameStatus} from "./gamesApi";

// data[seat][round] = [call, tricks won], or [call] when the tricks are not in yet. A hit scores 2 per trick + 10.
type Cell = [number, number?]
const game = (gameId: number, status: GameStatus, playerIds: number[], data: Cell[][]): GameRows => {
    const rounds = data[0].length
    const rows = (pick: (c: Cell) => number | undefined) => Array.from({length: rounds}, (_, r) => {
        const row: Record<string, number> = {roundno: r + 1}
        data.forEach((cells, seat) => { const v = pick(cells[r]); if (v !== undefined) row[`player${seat + 1}`] = v })
        return row
    }).filter(row => Object.keys(row).length > 1)
    return {
        gameId, status, playerIds, names: playerIds.map(id => `P${id}`),
        dealers: Array.from({length: rounds}, (_, r) => ({roundno: r + 1, cards: 7 - r, dealerplayer: '1'})),
        calls: rows(c => c[0]) as any, tricks: rows(c => c[1]) as any, scores: [],
    }
}
const count = (id: string, playerId: number, games: GameRows[], live = false) =>
    medalProgress(playerId, games, {live}).find(p => p.id === id)!
const hits = (n: number): Cell[] => Array.from({length: n}, () => [1, 1] as Cell) // n exact calls of 1 (12 points each)
const miss: Cell = [1, 0]

describe('tiers and progress', () => {
    const regular = (n: number) => count('regular', 1, Array.from({length: n}, (_, i) => game(i + 1, 'finished', [1, 2], [[[1, 1]], [[1, 0]]])))
    it('is locked at 0, then bronze, silver and gold exactly on the targets', () => {
        expect(regular(0)).toMatchObject({count: 0, tier: 0, next: 5, toGo: 5, fraction: 0})
        expect(regular(4)).toMatchObject({tier: 0, next: 5, toGo: 1, fraction: 0.8})
        expect(regular(5)).toMatchObject({tier: 1, next: 20, toGo: 15})
        expect(regular(19)).toMatchObject({tier: 1})
        expect(regular(20)).toMatchObject({tier: 2, next: 50})
        expect(regular(49)).toMatchObject({tier: 2, toGo: 1})
        expect(regular(50)).toMatchObject({tier: 3, next: null, toGo: 0, fraction: 1})
    })
    it('lists the nine medals in order and ignores a player who is not in a game', () => {
        expect(MEDALS.map(m => m.id)).toEqual(['champion', 'sharpshooter', 'lionheart', 'zen', 'comeback', 'highRoller', 'soClose', 'spoon', 'regular'])
        const p = medalProgress(9, [game(1, 'finished', [1, 2], [[[1, 1]], [[1, 0]]])])
        expect(p).toHaveLength(9)
        expect(p.every(x => x.count === 0 && x.tier === 0)).toBe(true)
        expect(medalProgress(1, [])).toHaveLength(9)
    })
})

describe('which games count', () => {
    const finished = game(1, 'finished', [1, 2], [[[1, 1]], [[1, 0]]])
    it('counts finished games only, and the game in progress only when live; abandoned never', () => {
        const games = [finished, game(2, 'abandoned', [1, 2], [[[1, 1]], [[1, 0]]]), game(3, 'in_progress', [1, 2], [[[1, 1]], [[1, 0]]])]
        expect(count('regular', 1, games).count).toBe(1)
        expect(count('champion', 1, games).count).toBe(1)
        // live adds the rounds of the game in progress to the round medals only, never a win, a spoon or a played game
        expect(count('regular', 1, games, true).count).toBe(1)
        expect(count('champion', 1, games, true).count).toBe(1)
        expect(count('lionheart', 1, [game(3, 'in_progress', [1, 2], [[[4, 4]], [[1, 0]]])], true).count).toBe(1)
        expect(count('lionheart', 1, [game(3, 'in_progress', [1, 2], [[[4, 4]], [[1, 0]]])]).count).toBe(0)
        expect(medalsEarned(1, games, {live: true})).toEqual([{id: 'champion', tier: 1}])
    })
    it('counts only the rounds that have both the call and the tricks', () => {
        const g = game(1, 'finished', [1, 2], [[[0, 0], [0]], [[1, 1], [2]]])
        expect(count('zen', 1, [g]).count).toBe(1) // the second round has no tricks yet
    })
})

describe('Champion: games won', () => {
    it('counts a win, not a loss, and shares a tie for first', () => {
        const win = game(1, 'finished', [1, 2], [[[1, 1]], [[1, 0]]])
        const loss = game(2, 'finished', [1, 2], [[[1, 0]], [[1, 1]]])
        const tie = game(3, 'finished', [1, 2], [[[1, 1]], [[1, 1]]])
        expect(count('champion', 1, [win, loss]).count).toBe(1)
        expect(count('champion', 2, [win, loss]).count).toBe(1)
        expect(count('champion', 1, [tie]).count).toBe(1)
        expect(count('champion', 2, [tie]).count).toBe(1)
    })
    it('sums the rounds of a game (two 4-point rounds beat one 12-point round)', () => {
        const g = game(1, 'finished', [1, 2, 3], [[[0, 2], [0, 2]], [[1, 1], [1, 0]], [[1, 0], [1, 0]]])
        expect(count('champion', 1, [g]).count).toBe(0) // 8 points against 12 and 0
        expect(count('champion', 2, [g]).count).toBe(1)
    })
    it('shares the win when everybody is tied, and gives nobody the spoon', () => {
        const g = game(1, 'finished', [1, 2, 3], [[[1, 1]], [[1, 1]], [[1, 1]]])
        ;[1, 2, 3].forEach(id => { expect(count('champion', id, [g]).count).toBe(1); expect(count('spoon', id, [g]).count).toBe(0) })
    })
    it('counts nothing for a finished game without a finished round', () => {
        const g = game(1, 'finished', [1, 2], [[[1]], [[1]]])
        expect(count('champion', 1, [g]).count).toBe(0)
        expect(count('spoon', 1, [g]).count).toBe(0)
        expect(count('regular', 1, [g]).count).toBe(1)
    })
})

describe('Sharpshooter: the longest run of exact calls', () => {
    it('is 4 (no medal) and 5 (bronze) on the boundary', () => {
        expect(count('sharpshooter', 1, [game(1, 'finished', [1, 2], [hits(4), hits(4)])])).toMatchObject({count: 4, tier: 0})
        expect(count('sharpshooter', 1, [game(1, 'finished', [1, 2], [hits(5), hits(5)])])).toMatchObject({count: 5, tier: 1})
    })
    it('is cut by a miss inside a game', () => {
        const cells = [...hits(3), miss, ...hits(2)]
        expect(count('sharpshooter', 1, [game(1, 'finished', [1, 2], [cells, cells])]).count).toBe(3)
    })
    it('carries on from one finished game into the next', () => {
        const a = game(1, 'finished', [1, 2], [[miss, ...hits(3)], [miss, ...hits(3)]])
        const b = game(2, 'finished', [1, 2], [[...hits(2), miss], [...hits(2), miss]])
        expect(count('sharpshooter', 1, [a, b]).count).toBe(5) // 3 at the end of a, 2 at the start of b
    })
    it('is not carried over an abandoned game, and a miss in the next game still cuts it', () => {
        const a = game(1, 'finished', [1, 2], [[miss, ...hits(3)], [miss, ...hits(3)]])
        const aband = game(2, 'abandoned', [1, 2], [[miss, miss], [miss, miss]])
        const b = game(3, 'finished', [1, 2], [[miss, ...hits(2)], [miss, ...hits(2)]])
        expect(count('sharpshooter', 1, [a, aband, b]).count).toBe(3)
    })
    it('skips a game the player was not in', () => {
        const a = game(1, 'finished', [1, 2], [hits(2), hits(2)])
        const other = game(2, 'finished', [3, 4], [[miss], [miss]])
        const b = game(3, 'finished', [1, 2], [hits(3), hits(3)])
        expect(count('sharpshooter', 1, [a, other, b]).count).toBe(5)
    })
    it('follows the player to another seat', () => {
        const a = game(1, 'finished', [1, 2], [hits(2), [miss, miss]])
        const b = game(2, 'finished', [2, 1], [[miss, miss, miss], hits(3)])
        expect(count('sharpshooter', 1, [a, b]).count).toBe(5)
    })
})

describe('Lionheart, Zen master and So close: counted calls', () => {
    const g = game(1, 'finished', [1, 2], [
        [[4, 4], [5, 5], [4, 3], [3, 3], [6, 6]],
        [[0, 0], [0, 1], [0, 0], [2, 3], [1, 1]],
    ])
    it('Lionheart: calls of 4 or more that were made (3 is not enough, a miss does not count)', () => {
        expect(count('lionheart', 1, [g])).toMatchObject({count: 3, tier: 1})
        expect(count('lionheart', 2, [g]).count).toBe(0)
    })
    it('Zen master: calls of 0 that were made (a 0 that took a trick does not count)', () => {
        expect(count('zen', 2, [g]).count).toBe(2)
        expect(count('zen', 1, [g]).count).toBe(0)
    })
    it('So close: missed by one, either way, and never by two or by nothing', () => {
        expect(count('soClose', 1, [g]).count).toBe(1) // called 4, won 3
        expect(count('soClose', 2, [g]).count).toBe(2) // called 0 won 1; called 2 won 3
    })
    it('counts the bronze boundary of So close and Zen master (24/25, 9/10)', () => {
        const near = (n: number) => game(1, 'finished', [1, 2], [Array.from({length: n}, () => [1, 0] as Cell), Array.from({length: n}, () => [0, 0] as Cell)])
        expect(count('soClose', 1, [near(24)])).toMatchObject({count: 24, tier: 0})
        expect(count('soClose', 1, [near(25)])).toMatchObject({count: 25, tier: 1})
        expect(count('zen', 2, [near(9)])).toMatchObject({count: 9, tier: 0})
        expect(count('zen', 2, [near(10)])).toMatchObject({count: 10, tier: 1})
    })
    it('does not count rounds of abandoned games', () => {
        expect(count('zen', 2, [{...g, status: 'abandoned'}]).count).toBe(0)
    })
})

describe('High roller: best score in one game', () => {
    const five = (n: number, c: Cell): Cell[] => Array.from({length: n}, () => c)
    it('takes the best single game, not the sum, and scores 2 per trick plus 10 for a hit', () => {
        const one = game(1, 'finished', [1, 2], [five(5, [5, 5]), five(5, [0, 0])])
        expect(count('highRoller', 1, [one]).count).toBe(100) // 5 x (5 x 2 + 10)
        const two = game(2, 'finished', [1, 2], [five(15, [5, 5]), five(15, [0, 0])])
        expect(count('highRoller', 1, [one, two])).toMatchObject({count: 300, tier: 1}) // 15 x 20: exactly bronze
        expect(count('highRoller', 1, [one, one, one, one])).toMatchObject({count: 100, tier: 0})
    })
    it('is 298 (locked) just below 300, and ignores the game in progress unless live', () => {
        const under = game(1, 'finished', [1, 2], [[...five(14, [5, 5]), [4, 4]], five(15, [0, 0])])
        expect(count('highRoller', 1, [under])).toMatchObject({count: 298, tier: 0})
        const live = game(2, 'in_progress', [1, 2], [five(15, [5, 5]), five(15, [0, 0])])
        expect(count('highRoller', 1, [live]).count).toBe(0)
        expect(count('highRoller', 1, [live], true).count).toBe(300)
    })
})

describe('Wooden spoon: games finished last', () => {
    const last = game(1, 'finished', [1, 2, 3], [[[1, 0]], [[1, 1]], [[1, 1]]])
    it('counts the lowest total', () => {
        expect(count('spoon', 1, [last])).toMatchObject({count: 1, tier: 1})
        expect(count('spoon', 2, [last]).count).toBe(0)
    })
    it('gives a spoon to every player tied on the lowest total', () => {
        const tied = game(1, 'finished', [1, 2, 3], [[[1, 0]], [[1, 0]], [[1, 1]]])
        expect(count('spoon', 1, [tied]).count).toBe(1)
        expect(count('spoon', 2, [tied]).count).toBe(1)
        expect(count('spoon', 3, [tied]).count).toBe(0)
    })
    it('gives none when everybody is tied, and works with 2 players', () => {
        expect(count('spoon', 1, [game(1, 'finished', [1, 2], [[[1, 1]], [[1, 1]]])]).count).toBe(0)
        const two = game(1, 'finished', [1, 2], [[[1, 1]], [[1, 0]]])
        expect(count('spoon', 2, [two]).count).toBe(1)
        expect(count('spoon', 1, [two]).count).toBe(0)
    })
    it('does not count an abandoned or unfinished game', () => {
        expect(count('spoon', 1, [{...last, status: 'abandoned'}]).count).toBe(0)
        expect(count('spoon', 1, [{...last, status: 'in_progress'}]).count).toBe(0)
        expect(count('spoon', 1, [{...last, status: 'in_progress'}], true).count).toBe(0) // only known at the end
    })
})

describe('Comeback kid: won after being last at halfway', () => {
    const hit: Cell = [1, 1], out: Cell = [1, 0] // 12 points, 0 points
    const make = (first: Cell[], second: Cell[], status: GameStatus = 'finished') => game(1, status, [1, 2], [first, second])
    it('counts a win after being behind at halfway', () => {
        // 6 rounds, halfway after 3: 12 to 24 (last), final 48 to 24
        const g = make([out, out, hit, hit, hit, hit], [hit, hit, out, out, out, out])
        expect(count('comeback', 1, [g])).toMatchObject({count: 1, tier: 1})
        expect(count('comeback', 2, [g]).count).toBe(0)
    })
    it('does not count a win from ahead, or from being last only at another moment', () => {
        expect(count('comeback', 1, [make([hit, hit, hit, out], [out, out, out, hit])]).count).toBe(0)
        // last after round 1 (0 to 4) but ahead after 2 (12 to 4): halfway of 4 rounds is after 2
        expect(count('comeback', 1, [make([out, hit, hit, hit], [[1, 2], out, out, out])]).count).toBe(0)
    })
    it('takes halfway as half the rounds rounded up: 5 rounds means after 3', () => {
        // last after 2 (0 to 4) but ahead after 3 (12 to 4): not a comeback
        expect(count('comeback', 1, [make([out, out, hit, hit, hit], [[1, 2], out, out, out, out])]).count).toBe(0)
        // ahead after 2 (12 to 4) but last after 3 (12 to 16): a comeback, and the player wins in the end (36 to 16)
        expect(count('comeback', 1, [make([hit, out, out, hit, hit], [[1, 2], out, hit, out, out])]).count).toBe(1)
    })
    it('counts last place with ties as last, and needs the win', () => {
        expect(count('comeback', 1, [make([out, out, hit, hit], [out, out, out, out])]).count).toBe(1) // 0 to 0 at halfway
        expect(count('comeback', 1, [make([out, out, out, out], [hit, hit, hit, hit])]).count).toBe(0) // last all game
    })
    it('with 3 players: second to last is not enough, tied for last is', () => {
        const three = (a: Cell[], b: Cell[], c: Cell[]) => game(1, 'finished', [1, 2, 3], [a, b, c])
        expect(count('comeback', 1, [three([out, out, hit, hit], [hit, hit, out, out], [hit, hit, out, out])]).count).toBe(1)
        expect(count('comeback', 1, [three([out, hit, hit, hit], [out, out, out, out], [hit, hit, out, out])]).count).toBe(0) // 12 v 0 v 24 at halfway
        expect(count('comeback', 1, [three([out, out, hit, hit], [out, out, out, out], [hit, hit, out, out])]).count).toBe(1) // 0 v 0 v 24
    })
    it('does not count an unfinished game unless live', () => {
        const g = make([out, out, hit, hit, hit, hit], [hit, hit, out, out, out, out], 'in_progress')
        expect(count('comeback', 1, [g]).count).toBe(0)
        expect(count('comeback', 1, [g], true).count).toBe(0) // only known at the end
    })
})

describe('Regular: games played', () => {
    it('counts each finished game the player was in, whoever won', () => {
        const mine = game(1, 'finished', [1, 2], [[[1, 0]], [[1, 1]]])
        const theirs = game(2, 'finished', [3, 4], [[[1, 0]], [[1, 1]]])
        expect(count('regular', 1, [mine, theirs]).count).toBe(1)
        expect(count('regular', 3, [mine, theirs]).count).toBe(1)
    })
})

describe('medalsEarned, points and the closest next medal', () => {
    const g = game(1, 'finished', [1, 2], [[[4, 4], [0, 0]], [[1, 0], [1, 0]]])
    it('lists the medals with a tier, and gives bronze 1, silver 2, gold 3 points', () => {
        const earned = medalsEarned(1, [g])
        expect(earned).toEqual([{id: 'champion', tier: 1}, {id: 'lionheart', tier: 1}])
        expect(medalPoints(medalProgress(1, [g]))).toBe(2)
        const gold = medalProgress(1, Array.from({length: 50}, (_, i) => game(i + 1, 'finished', [1, 2], [[[1, 1]], [[1, 0]]])))
        expect(gold.find(p => p.id === 'regular')!.tier).toBe(3)
        expect(gold.find(p => p.id === 'champion')!.tier).toBe(3)
        expect(medalPoints(gold)).toBe(9) // Champion, Sharpshooter (a 50 round run) and Regular
    })
    it('picks the smallest share still missing and the first medal on a tie', () => {
        const games = Array.from({length: 4}, (_, i) => game(i + 1, 'finished', [1, 2], [[[1, 1]], [[1, 0]]]))
        // Champion, Sharpshooter (a run of 4) and Regular are all 4 of 5: the first in MEDALS order wins the tie
        const p = closestNext(medalProgress(1, games))!
        expect(p.id).toBe('champion')
        expect(closestNext(medalProgress(1, []))!.id).toBe('champion')
    })
    it('is null when every medal is gold', () => {
        expect(closestNext(MEDALS.map(m => ({id: m.id, count: 0, tier: 3 as const, next: null, toGo: 0, fraction: 1})))).toBeNull()
    })
})
