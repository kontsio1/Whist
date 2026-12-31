import {
    addPlayer, canStart, clipName, dropSeat, MAX_NAME, movePlayer, nameProblem, playersFor, removePlayer, setDealer, startLabel
} from "./seating";

const three = {names: ['Ann', 'Ben', 'Cat'], dealer: 0}

test('a name is refused when empty, too long, a duplicate in any case, or the table is full', () => {
    expect(nameProblem('  ', [])).toBe('Type a name first.')
    expect(nameProblem('x'.repeat(MAX_NAME + 1), [])).toContain('up to 20')
    expect(nameProblem('x'.repeat(MAX_NAME), [])).toBe('')
    expect(nameProblem('ann', ['Ann'])).toBe('ann is already playing.')
    expect(nameProblem(' ANN ', ['Ann'])).toBe('ANN is already playing.')
    expect(nameProblem('Gus', ['a', 'b', 'c', 'd', 'e', 'f'])).toContain('full')
    expect(nameProblem('Zoë', ['Ann'])).toBe('')
})

test('names are measured in characters, not code units', () => {
    expect(nameProblem('😀'.repeat(MAX_NAME), [])).toBe('')
    expect(nameProblem('😀'.repeat(MAX_NAME + 1), [])).not.toBe('')
    expect(clipName('😀'.repeat(25))).toEqual({text: '😀'.repeat(MAX_NAME), cut: true})
    expect(clipName('Ann')).toEqual({text: 'Ann', cut: false})
})

test('adding trims the name', () => {
    expect(addPlayer(three, '  Dan ').names).toEqual(['Ann', 'Ben', 'Cat', 'Dan'])
})

test('moving a player keeps the same person as dealer', () => {
    expect(movePlayer(three, 0, 2)).toEqual({names: ['Ben', 'Cat', 'Ann'], dealer: 2})
    expect(movePlayer({names: ['Ann', 'Ben', 'Cat'], dealer: 1}, 2, 0)).toEqual({names: ['Cat', 'Ann', 'Ben'], dealer: 2})
    expect(movePlayer(three, 1, 1)).toBe(three)
    expect(movePlayer(three, 0, 3)).toBe(three) // off the end: nothing moves
    expect(movePlayer(three, -1, 1)).toBe(three)
})

test('removing a player before the dealer moves the dealer index; removing the dealer picks the player now in that seat', () => {
    expect(removePlayer({names: ['Ann', 'Ben', 'Cat'], dealer: 2}, 0)).toEqual({names: ['Ben', 'Cat'], dealer: 1})
    expect(removePlayer({names: ['Ann', 'Ben', 'Cat'], dealer: 1}, 1)).toEqual({names: ['Ann', 'Cat'], dealer: 1})
    expect(removePlayer({names: ['Ann', 'Ben', 'Cat'], dealer: 2}, 2)).toEqual({names: ['Ann', 'Ben'], dealer: 1})
    expect(removePlayer({names: ['Ann'], dealer: 0}, 0)).toEqual({names: [], dealer: 0})
    expect(removePlayer(three, 5)).toBe(three)
})

test('choosing the first dealer', () => {
    expect(setDealer(three, 2).dealer).toBe(2)
    expect(setDealer(three, 9)).toBe(three)
})

test('a drag lands in the seat the row was pulled to, inside the list', () => {
    expect(dropSeat(0, 100, 50, 4)).toBe(2)
    expect(dropSeat(2, -60, 50, 4)).toBe(1)
    expect(dropSeat(1, 1000, 50, 4)).toBe(3)
    expect(dropSeat(1, -1000, 50, 4)).toBe(0)
    expect(dropSeat(1, 10, 50, 4)).toBe(1)
})

test('the start button names the dealer, and needs two players', () => {
    expect(canStart(three)).toBe(true)
    expect(startLabel({names: ['Ann', 'Ben', 'Cat'], dealer: 1})).toBe('Start · Ben deals first')
    expect(canStart({names: ['Ann'], dealer: 0})).toBe(false)
    expect(startLabel({names: ['Ann'], dealer: 0})).toBe('Add at least 2 players')
})

test('a game is made from the ids of known players (any case, extra spaces) and the names of new ones', () => {
    const known = [{id: 4, name: 'Ann'}, {id: 7, name: 'Ben Ng'}]
    expect(playersFor(['ann', 'Cat', ' ben   ng '], known)).toEqual([4, 'Cat', 7])
})
