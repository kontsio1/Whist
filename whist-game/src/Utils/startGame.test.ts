import api from "../api";
import {startGame} from "./startGame";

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

test('a failed player post stops before the dealer is sent', async () => {
    post.mockRejectedValueOnce(new Error('down'))
    await expect(startGame(['Ann', 'Ben'], 0)).rejects.toThrow('down')
    expect(post).toHaveBeenCalledTimes(1)
})
