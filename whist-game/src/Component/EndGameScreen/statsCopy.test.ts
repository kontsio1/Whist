import {AWARD_COPY, signed, tendencyLabel, winnerLabel} from "./statsCopy";

test('signed gaps', () => {
    expect(signed(0.314)).toBe('+0.31')
    expect(signed(-1.2)).toBe('\u22121.20')
    expect(signed(0)).toBe('0.00')
    expect(signed(-0.001)).toBe('0.00') // rounds to nothing: no sign
})

test('winner labels for ties', () => {
    const names = ['Ann', 'Ben', 'Cat', 'Dan']
    expect(winnerLabel(names, [2])).toBe('Cat')
    expect(winnerLabel(names, [0, 1])).toBe('Ann & Ben')
    expect(winnerLabel(names, [0, 1, 3])).toBe('Ann & 2 others')
})

test('tendency and award wording', () => {
    expect(tendencyLabel('Ann', 0.5)).toBe('Ann aims high')
    expect(tendencyLabel('Ann', -0.5)).toBe('Ann plays it safe')
    expect(tendencyLabel('Ann', 0.1)).toBe('Ann reads the table well')
    expect(AWARD_COPY.unlucky.detail({id: 'unlucky', winners: [0], value: 1})).toBe('Missed the call by just one, 1 time')
    expect(AWARD_COPY.boldest.detail({id: 'boldest', winners: [0], value: 0.04})).toBe('Calls 0.04 above what they win')
    expect(AWARD_COPY.bestRound.detail({id: 'bestRound', winners: [0], value: 16, round: 8})).toBe('16 points in round 8')
})
