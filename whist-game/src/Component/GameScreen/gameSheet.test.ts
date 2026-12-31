import {buildRounds, cardsInRound, currentRound, nextSlot, pickerNumbers, pickerReason, ranks, roundCount, totals} from "./gameSheet";

// 3 players: round 1 (1 card, player 1 deals) is finished, round 2 (2 cards, player 2 deals) has two calls in
const dealers = [1, 2, 3].map((roundno) => ({roundno, cards: roundno, dealerplayer: String(roundno)}))
const calls = [{roundno: 1, player1: 0, player2: 1, player3: 0}, {roundno: 2, player1: 1, player2: null as any, player3: 0}]
const tricks = [{roundno: 1, player1: 0, player2: 0, player3: 1}]
const scores = [{roundno: 1, player1: 10, player2: 0, player3: 2}]
const build = () => buildRounds(3, dealers, calls, tricks, scores)

test('rounds and cards follow the server: floor(104 / players) - 1 rounds, up then back down', () => {
    expect([2, 3, 4, 5, 6].map(roundCount)).toEqual([51, 33, 25, 19, 16])
    const most = (n: number) => Math.max(...Array.from({length: roundCount(n)}, (_, i) => cardsInRound(n, i + 1)))
    expect([2, 3, 4, 5, 6].map(most)).toEqual([26, 17, 13, 10, 8])
    expect(cardsInRound(4, 25)).toBe(1)
    expect(cardsInRound(6, 16)).toBe(1)
})

test('rounds come from the dealer table, with the dealer as a 0-based index and the server score', () => {
    const rounds = build()
    expect(rounds).toHaveLength(3)
    expect(rounds[0].dealer).toBe(0)
    expect(rounds[0].cells[2]).toEqual({call: 0, won: 1, points: 2})
    expect(rounds[1].cells[1]).toEqual({call: null, won: null, points: null})
})

test('without a dealer table the rounds still follow the counts and no dealer is set', () => {
    const rounds = buildRounds(4, [], undefined, undefined, undefined)
    expect(rounds).toHaveLength(25)
    expect(rounds[12].cards).toBe(13)
    expect(rounds[0].dealer).toBeNull()
})

test('points are worked out when the server has no score yet: 2 a trick, +10 for an exact call', () => {
    const rounds = buildRounds(3, dealers, [{roundno: 1, player1: 1, player2: 0, player3: 0}], [{roundno: 1, player1: 1, player2: 0, player3: 0}], [])
    expect(rounds[0].cells.map((c) => c.points)).toEqual([12, 10, 10])
})

test('the current round is the first unfinished one and the next slot is the player after the dealer', () => {
    const rounds = build()
    expect(currentRound(rounds)?.roundNo).toBe(2)
    // round 2 is dealt by player 2, so the order is 3, 1, 2; player 3 and 1 have called, player 2 has not
    expect(nextSlot(rounds)).toEqual({roundNo: 2, player: 1, kind: 'call'})
})

test('totals and ranks: equal totals share a rank', () => {
    expect(totals(build(), 3)).toEqual([10, 0, 2])
    expect(ranks([10, 0, 2])).toEqual([1, 3, 2])
    expect(ranks([4, 4, 1])).toEqual([1, 1, 3])
})

test('the last caller cannot call the number that makes the calls add up to the cards', () => {
    const rounds = build()
    const numbers = pickerNumbers(rounds[1], 1, 'call')   // others called 1 and 0, 2 cards: 1 is the forbidden one
    expect(numbers.filter((n) => !n.allowed).map((n) => n.value)).toEqual([1])
    expect(pickerReason(rounds[1], 1, 'call', numbers)).toMatch(/can't call 1/)
})

test('the last tricks number is forced, and a filled cell can be corrected', () => {
    const done = buildRounds(3, dealers, [{roundno: 1, player1: 0, player2: 0, player3: 1}],
        [{roundno: 1, player1: 1, player2: null as any, player3: 0}], [])
    const forced = pickerNumbers(done[0], 1, 'won')
    expect(forced.filter((n) => n.allowed).map((n) => n.value)).toEqual([0])
    expect(pickerReason(done[0], 1, 'won', forced)).toMatch(/so this one is 0/)
    // player 1 already has a number: every value stays open so a mistake can be fixed
    expect(pickerNumbers(done[0], 0, 'won').every((n) => n.allowed)).toBe(true)
})

test('a finished round that breaks a rule carries the issue', () => {
    const rounds = buildRounds(3, dealers, [{roundno: 1, player1: 1, player2: 0, player3: 0}], [{roundno: 1, player1: 1, player2: 1, player3: 0}], [])
    expect(rounds[0].issues.calls).toMatch(/add up to 1/)
    expect(rounds[0].issues.tricks).toMatch(/add up to 2/)
})
