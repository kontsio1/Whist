import {decidedRounds, endMedals, gameMedals, newMedals} from "./achievements";
import {GameRows} from "./gamesApi";

// Ann (id 10) and Ben (id 11). `rounds` are [annCall, annWon, benCall, benWon]; null leaves the number out.
type R = [number | null, number | null, number | null, number | null]
const game = (gameId: number, status: GameRows['status'], rounds: R[]): GameRows => {
    const row = (roundno: number, a: number | null, b: number | null) => ({roundno, ...(a === null ? {} : {player1: a}), ...(b === null ? {} : {player2: b})})
    const all = rounds.map((r, i) => ({r, n: i + 1}))
    const score = (c: number, w: number) => w * 2 + (c === w ? 10 : 0)
    return {
        gameId, status, playerIds: [10, 11], names: ['Ann', 'Ben'],
        dealers: all.map(({n}) => ({roundno: n, cards: 5, dealerplayer: '1'})),
        calls: all.filter(({r}) => r[0] !== null || r[2] !== null).map(({r, n}) => row(n, r[0], r[2])) as GameRows['calls'],
        tricks: all.filter(({r}) => r[1] !== null || r[3] !== null).map(({r, n}) => row(n, r[1], r[3])) as GameRows['tricks'],
        scores: all.filter(({r}) => r.every((x) => x !== null)).map(({r, n}) => row(n, score(r[0]!, r[1]!), score(r[2]!, r[3]!))) as GameRows['scores'],
    }
}
const keys = (rounds: R[], before: R[], history: GameRows[] = []) =>
    newMedals([...history, game(1, 'in_progress', before)], [...history, game(1, 'in_progress', rounds)]).map((e) => `${e.name} ${e.medal} ${e.tier}`)

test('a round that is not complete earns nothing; the last trick of the round brings the medal', () => {
    const before: R[] = []
    expect(keys([[4, null, null, null]], before)).toEqual([])
    expect(keys([[4, 4, 1, null]], before)).toEqual([])                   // Ben's tricks number is still missing
    expect(keys([[4, 4, 1, 0]], before)).toEqual(['Ann lionheart 1'])     // a call of 4 made: bronze Lionheart
})

test('a correction that undoes the achievement takes the medal away again', () => {
    expect(keys([[4, 3, 1, 0]], [])).toEqual([])                          // 4 called, 3 won: nothing
    expect(newMedals([game(1, 'in_progress', [])], [game(1, 'in_progress', [[4, 4, 1, 0]])])).toHaveLength(1)
    expect(newMedals([game(1, 'in_progress', [])], [game(1, 'in_progress', [[4, 3, 1, 0]])])).toHaveLength(0)
})

test('what was already earned when the screen opened is not new, and nothing changed means no events', () => {
    const rounds: R[] = [[4, 4, 1, 0]]
    expect(keys(rounds, rounds)).toEqual([])
})

test('a tier counts from the games before: the tenth zero call of the career is bronze Zen master', () => {
    const zeros: R[] = Array.from({length: 9}, () => [0, 0, 1, 0] as R)
    const history = [game(5, 'finished', zeros)]
    expect(keys([[0, 0, 1, 0]], [], history)).toEqual(['Ann zen 1'])
    expect(keys([[0, 0, 1, 0]], [], [game(5, 'finished', zeros.slice(1))])).toEqual([]) // only the ninth
    expect(keys([[0, 0, 1, 0]], [], [game(5, 'abandoned', zeros)])).toEqual([])         // an abandoned game does not count
})

test('five exact calls in a row: the run, not the count', () => {
    const exact: R[] = [[1, 1, 0, 1], [1, 1, 0, 1], [1, 1, 0, 1], [1, 1, 0, 1]]
    expect(keys(exact, []).filter((k) => k.includes('sharpshooter'))).toEqual([])
    expect(keys([...exact, [1, 1, 0, 1]], exact)).toContain('Ann sharpshooter 1')
    expect(keys([...exact, [1, 0, 0, 1], [1, 1, 0, 1]], exact).filter((k) => k.includes('sharpshooter'))).toEqual([])
})

test('end-of-game medals come only when the game is finished, and are split from the ones known during play', () => {
    const rounds: R[] = [[1, 1, 0, 1], [2, 2, 1, 0]]                      // Ann wins
    const live = newMedals([], [game(1, 'in_progress', rounds)])
    expect(endMedals(live)).toEqual([])
    const done = newMedals([], [game(1, 'finished', rounds)])
    expect(endMedals(done).map((e) => `${e.name} ${e.medal}`).sort()).toEqual(['Ann champion', 'Ben spoon'])
    expect(gameMedals(done).every((e) => !['champion', 'spoon', 'regular', 'comeback'].includes(e.medal))).toBe(true)
})

test('decidedRounds keeps only the rounds with every call and tricks number', () => {
    const d = decidedRounds(game(1, 'in_progress', [[1, 1, 0, 0], [2, null, 1, 0], [null, null, null, null]]))
    expect(d.calls.map((r) => r.roundno)).toEqual([1])
    expect(d.tricks.map((r) => r.roundno)).toEqual([1])
})

test('only the game that is a new object is looked at: the same games before and after give nothing, whatever they hold', () => {
    const games = [game(5, 'finished', [[1, 1, 0, 1]]), game(1, 'in_progress', [])]
    expect(newMedals(games, [...games])).toEqual([])
    expect(newMedals(games, [games[0], game(1, 'in_progress', [[4, 4, 1, 0]])]).map((e) => e.medal)).toEqual(['lionheart'])
})

test('Comeback kid comes at the end: last after half of the rounds, then the win', () => {
    const rounds: R[] = [[1, 0, 0, 1], [3, 3, 0, 0]]                      // Ann is last after round 1 and wins the game
    expect(endMedals(newMedals([], [game(1, 'in_progress', rounds)])).map((e) => e.medal)).toEqual([])
    const end = endMedals(newMedals([], [game(1, 'finished', rounds)]))
    expect(end.map((e) => `${e.name} ${e.medal}`).sort()).toEqual(['Ann champion', 'Ann comeback', 'Ben spoon'])
    expect(end.find((e) => e.medal === 'comeback')).toMatchObject({tier: 1, threshold: 1})
})
