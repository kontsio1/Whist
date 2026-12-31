import {act, renderHook} from "@testing-library/react";
import {useScoresTimeout} from "./useScoresTimeout";

beforeEach(() => jest.useFakeTimers())
afterEach(() => jest.useRealTimers())

it('gives up once the scores have been missing for too long, and can try again', () => {
    const {result} = renderHook(() => useScoresTimeout(true, 1000))
    expect(result.current.timedOut).toBe(false)
    act(() => { jest.advanceTimersByTime(1000) })
    expect(result.current.timedOut).toBe(true)
    act(() => result.current.retry())
    expect(result.current.timedOut).toBe(false)
    act(() => { jest.advanceTimersByTime(1000) })
    expect(result.current.timedOut).toBe(true)
})

it('never times out when nothing is pending', () => {
    const {result} = renderHook(() => useScoresTimeout(false, 1000))
    act(() => { jest.advanceTimersByTime(5000) })
    expect(result.current.timedOut).toBe(false)
})
