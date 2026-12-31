import {getRecentPlayers, KEEP, rememberPlayers} from "./recentPlayers";

beforeEach(() => window.localStorage.clear())

test('starts empty and remembers a game newest first', async () => {
    expect(await getRecentPlayers()).toEqual([])
    await rememberPlayers(['Ann', 'Ben'])
    await rememberPlayers(['Cat', 'ann'])
    expect(await getRecentPlayers()).toEqual(['Cat', 'ann', 'Ben']) // 'ann' replaces 'Ann', case ignored
})

test('keeps only the newest names', async () => {
    await rememberPlayers(Array.from({length: KEEP + 5}, (_, i) => `P${i}`))
    expect((await getRecentPlayers())).toHaveLength(KEEP)
})

test('damaged or blocked storage gives an empty list, not an error', async () => {
    window.localStorage.setItem('whist.recentPlayers', '{oops')
    expect(await getRecentPlayers()).toEqual([])
    window.localStorage.setItem('whist.recentPlayers', '[1, "Ann", ""]')
    expect(await getRecentPlayers()).toEqual(['Ann'])
    const spy = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full') })
    await expect(rememberPlayers(['Ann'])).resolves.toBeUndefined()
    spy.mockRestore()
})
