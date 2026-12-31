import api from "../api";
import {DEALER_NOT_SET, startGame} from "./startGame";

jest.mock("../api", () => ({__esModule: true, default: {get: jest.fn(), post: jest.fn()}}))
const post = api.post as jest.Mock

beforeEach(() => post.mockReset().mockResolvedValue({data: {}}))

test('posts the players in seating order, then the first dealer counted from 1', async () => {
    await startGame(['Ann', 'Ben', 'Cat'], 2)
    expect(post.mock.calls).toEqual([
        ['/users', [{username: 'Ann'}, {username: 'Ben'}, {username: 'Cat'}]],
        ['/dealer', {firstToDeal: 3}],
    ])
})

test('the dealer is tried once more, and a second failure says the dealer is what failed', async () => {
    post.mockResolvedValueOnce({data: {}}).mockRejectedValueOnce(new Error('blip')).mockResolvedValueOnce({data: {}})
    await expect(startGame(['Ann', 'Ben'], 1)).resolves.toBeUndefined()
    expect(post).toHaveBeenCalledTimes(3)
    post.mockReset().mockResolvedValueOnce({data: {}}).mockRejectedValue(new Error('down'))
    await expect(startGame(['Ann', 'Ben'], 1)).rejects.toMatchObject({stage: DEALER_NOT_SET})
    expect(post).toHaveBeenCalledTimes(3)
})

test('a failed player post stops before the dealer is sent', async () => {
    post.mockRejectedValueOnce(new Error('down'))
    await expect(startGame(['Ann', 'Ben'], 0)).rejects.toThrow('down')
    expect(post).toHaveBeenCalledTimes(1)
})
