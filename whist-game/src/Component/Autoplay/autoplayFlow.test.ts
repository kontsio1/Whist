import {
    callOf, canAdvance, entryState, GameData, isAllowed, next, orderOf, Position, previous, ranking, roundPoints,
    startPosition, stepsPerRound, totalCalled, totalsAfter
} from "./autoplayFlow";

// Round 1 is dealt by player 1 (Ann), round 2 by Bob, round 3 by Cy; so the turns go
// round 1: Bob, Cy, Ann   round 2: Cy, Ann, Bob   round 3: Ann, Bob, Cy
const dealers = (cards: number[]) => cards.map((c, i) => ({roundno: i + 1, cards: c, dealerplayer: String((i % 3) + 1)}))

// three players, three rounds of 1, 2 and 1 cards
const game = (over: Partial<GameData> = {}): GameData => ({
    playerNames: ['Ann', 'Bob', 'Cy'],
    dealers: dealers([1, 2, 1]),
    calls: [],
    tricks: [],
    scores: [],
    ...over
})
const at = (round: number, kind: Position['kind'], player = 0): Position => ({round, kind, player})

describe('turn order', () => {
    it('starts left of the dealer and ends with the dealer', () => {
        expect(orderOf(game(), 1)).toEqual([1, 2, 0])
        expect(orderOf(game(), 2)).toEqual([2, 0, 1])
        expect(orderOf(game(), 3)).toEqual([0, 1, 2])
    })

    it('goes in table order until a dealer is known', () => {
        expect(orderOf(game({dealers: []}), 1)).toEqual([0, 1, 2])
    })
})

describe('walking the steps', () => {
    it('goes deal, calls, play, tricks, recap, then the next round', () => {
        const data = game()
        const seen: string[] = []
        let pos: Position = at(1, 'deal')
        while (pos.kind !== 'end') {
            seen.push(`${pos.round}${pos.kind}${pos.kind === 'call' || pos.kind === 'trick' ? pos.player : ''}`)
            pos = next(pos, data)
        }
        expect(stepsPerRound(3)).toBe(9)
        expect(seen.slice(0, 9)).toEqual(
            ['1deal', '1call0', '1call1', '1call2', '1play', '1trick0', '1trick1', '1trick2', '1recap'])
        expect(seen[9]).toBe('2deal')
        expect(seen).toHaveLength(3 * 9)
        expect(pos).toEqual(at(3, 'end'))
        expect(next(pos, data)).toEqual(pos)
    })

    it('goes back over the same steps, and across rounds, but not before the first step', () => {
        const data = game()
        expect(previous(at(1, 'deal'), data)).toBeNull()
        expect(previous(at(1, 'call', 0), data)).toEqual(at(1, 'deal'))
        expect(previous(at(1, 'trick', 0), data)).toEqual(at(1, 'play'))
        expect(previous(at(2, 'deal'), data)).toEqual(at(1, 'recap'))
        expect(previous(at(3, 'end'), data)).toEqual(at(3, 'recap'))
    })

    it('previous undoes next everywhere', () => {
        const data = game()
        let pos: Position = at(1, 'deal')
        while (pos.kind !== 'end') {
            const after = next(pos, data)
            expect(previous(after, data)).toEqual(pos)
            pos = after
        }
    })
})

describe('where the screen opens', () => {
    it('asks for the dealer when there is no game data yet', () => {
        expect(startPosition(game({dealers: []}))).toEqual(at(1, 'deal'))
    })

    it('opens on the first missing call, in turn order', () => {
        // Bob (turn 0) has called, Cy (turn 1) has not
        const calls = [{roundno: 1, player2: 0, player3: null} as any]
        expect(startPosition(game({calls}))).toEqual(at(1, 'call', 1))
    })

    it('opens on the play screen once everybody has called', () => {
        const calls = [{roundno: 1, player1: 0, player2: 0, player3: 0}]
        expect(startPosition(game({calls}))).toEqual(at(1, 'play'))
    })

    it('opens on the first missing trick', () => {
        const calls = [{roundno: 1, player1: 0, player2: 0, player3: 1}]
        const tricks = [{roundno: 1, player2: 0, player3: 0}]
        expect(startPosition(game({calls, tricks}))).toEqual(at(1, 'trick', 2))
    })

    it('opens on the next round once a round is complete', () => {
        const calls = [{roundno: 1, player1: 0, player2: 0, player3: 0}]
        const tricks = [{roundno: 1, player1: 0, player2: 0, player3: 1}]
        expect(startPosition(game({calls, tricks}))).toEqual(at(2, 'deal'))
    })

    it('opens on the end screen when every round is played', () => {
        const calls = [1, 2, 3].map((roundno) => ({roundno, player1: 0, player2: 0, player3: 0}))
        const tricks = [{roundno: 1, player1: 1, player2: 0, player3: 0}, {roundno: 2, player1: 2, player2: 0, player3: 0},
            {roundno: 3, player1: 1, player2: 0, player3: 0}]
        expect(startPosition(game({calls, tricks}))).toEqual(at(3, 'end'))
    })
})

describe('the rules in the steps', () => {
    // round 2: two cards, Cy and Ann call first (1 and 0), Bob (the dealer) calls last
    const callsRound2 = [{roundno: 2, player3: 1, player1: 0}]

    it('shows the last caller (the dealer) what may not be called', () => {
        const entry = entryState(game({calls: callsRound2}), at(2, 'call', 2))
        expect(entry.player).toBe(1)
        expect(entry.isLast).toBe(true)
        expect(entry.forbidden).toBe(1)
        expect(isAllowed(entry, 1)).toBe(false)
        expect(isAllowed(entry, 0)).toBe(true)
        expect(isAllowed(entry, 2)).toBe(true)
        expect(isAllowed(entry, 3)).toBe(false)
    })

    it('forbids nothing for the other callers', () => {
        const entry = entryState(game({calls: [{roundno: 2, player3: 1}]}), at(2, 'call', 1))
        expect(entry.forbidden).toBeNull()
        expect(isAllowed(entry, 1)).toBe(true)
    })

    it('does not let the last caller move on with the forbidden number', () => {
        // already stored (for example after an earlier call was edited): 1 + 0 + 1 = 2 cards
        const data = game({calls: [{roundno: 2, player3: 1, player1: 0, player2: 1}]})
        expect(entryState(data, at(2, 'call', 2)).valid).toBe(false)
        expect(canAdvance(data, at(2, 'call', 2))).toBe(false)
    })

    it('lets a valid last call through', () => {
        const data = game({calls: [{roundno: 2, player3: 1, player1: 0, player2: 0}]})
        expect(canAdvance(data, at(2, 'call', 2))).toBe(true)
    })

    it('needs a call before moving on, and counts a call of 0', () => {
        expect(canAdvance(game(), at(1, 'call', 0))).toBe(false)
        const data = game({calls: [{roundno: 1, player2: 0}]})
        expect(callOf(data, 1, 1)).toBe(0)
        expect(canAdvance(data, at(1, 'call', 0))).toBe(true)
    })

    it('caps the tricks of the earlier players at what is left', () => {
        // round 2 turns: Cy, Ann, Bob; Cy took both tricks
        const entry = entryState(game({tricks: [{roundno: 2, player3: 2}]}), at(2, 'trick', 1))
        expect(entry.taken).toBe(2)
        expect(isAllowed(entry, 0)).toBe(true)
        expect(isAllowed(entry, 1)).toBe(false)
    })

    it('makes the last player take exactly what is left, and flags anything else', () => {
        const data = game({tricks: [{roundno: 2, player3: 1, player1: 0, player2: 0}]})
        const entry = entryState(data, at(2, 'trick', 2))
        expect(entry.required).toBe(1)
        expect(entry.valid).toBe(false)
        expect(isAllowed(entry, 0)).toBe(false)
        expect(isAllowed(entry, 1)).toBe(true)
        expect(canAdvance(data, at(2, 'trick', 2))).toBe(false)
    })

    it('lets valid tricks through', () => {
        const tricks = [{roundno: 2, player3: 1, player1: 0, player2: 1}]
        expect(canAdvance(game({tricks}), at(2, 'trick', 2))).toBe(true)
    })

    it('only lets round 1 move on once a dealer is picked', () => {
        expect(canAdvance(game({dealers: []}), at(1, 'deal'))).toBe(false)
        expect(canAdvance(game(), at(1, 'deal'), false)).toBe(false)
        expect(canAdvance(game(), at(1, 'deal'), true)).toBe(true)
        expect(canAdvance(game(), at(2, 'deal'), false)).toBe(true)
        expect(canAdvance(game(), at(1, 'end'))).toBe(false)
    })

    it('adds up the calls of a round', () => {
        expect(totalCalled(game({calls: [{roundno: 1, player1: 1, player2: 0, player3: 2}]}), 1)).toBe(3)
    })
})

describe('scores', () => {
    // the server's rows say `roundno`
    const scores = [{roundno: 1, player1: 10, player2: 2, player3: 0}, {roundno: 2, player1: 4, player2: 12, player3: 0}] as any[]

    it('reads one round and the running totals', () => {
        const data = game({scores})
        expect(roundPoints(data, 2)).toEqual([4, 12, 0])
        expect(totalsAfter(data, 1)).toEqual([10, 2, 0])
        expect(totalsAfter(data, 2)).toEqual([14, 14, 0])
        expect(totalsAfter(data, 0)).toEqual([0, 0, 0])
    })

    it('ranks best first and keeps the table order for ties', () => {
        expect(ranking([14, 14, 0])).toEqual([0, 1, 2])
        expect(ranking([3, 9, 5])).toEqual([1, 2, 0])
    })
})
