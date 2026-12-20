import {ChakraProvider} from "@chakra-ui/react";
import {fireEvent, render, screen} from "@testing-library/react";
import {buildRounds} from "../../../../Utils/gameStats";
import {CalledWonGrid, ExactCallDots} from "./Charts";

// player1 of the hand-worked game in gameStats.test.ts: calls 1,1,2,0,2,1 against tricks 1,0,2,1,2,1
const calls = [1, 1, 2, 0, 2, 1].map((p, i) => ({roundno: i + 1, player1: p}))
const tricks = [1, 0, 2, 1, 2, 1].map((p, i) => ({roundno: i + 1, player1: p}))
const rounds = buildRounds('player1', calls, tricks)

test('tapping a square of the called-vs-won grid lists its rounds', () => {
    render(<ChakraProvider><CalledWonGrid rounds={rounds}/></ChakraProvider>)
    expect(screen.getByText(/amber-edged diagonal/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', {name: 'Called 1, won 1, 2 times'}))
    const caption = screen.getByText(/rounds 1, 6/)
    expect(caption.textContent).toContain('Called 1, won 1: 2 times (rounds 1, 6). An exact call, +10 bonus.')
    fireEvent.click(screen.getByRole('button', {name: 'Called 0, won 1, 1 time'}))
    expect(screen.getByText(/round 4/).textContent).toContain('1 too low')
    // empty squares are not buttons
    expect(screen.queryByRole('button', {name: /Called 0, won 0/})).toBeNull()
})

test('every square of the grid is drawn: pale empty tiles, the empty diagonal ones edged in amber', () => {
    const {container} = render(<ChakraProvider><CalledWonGrid rounds={rounds}/></ChakraProvider>)
    // called 0..2 against won 0..2 is 9 squares: 4 have rounds (buttons), 5 are empty tiles
    expect(container.querySelectorAll('button')).toHaveLength(4)
    const empty = Array.from(container.querySelectorAll('[aria-hidden="true"]')).filter(el => el.children.length === 0 && !el.textContent)
    expect(empty).toHaveLength(5)
    // square (0,0) is empty and on the diagonal; (0,2) is empty and off it
    expect(getComputedStyle(empty[0]).boxShadow).toContain('#b7791f')
    expect(getComputedStyle(empty[1]).boxShadow).toBe('')
})

test('the exact-call dots describe every player in words', () => {
    render(<ChakraProvider><ExactCallDots names={['Ann', 'Ben']} roundNumbers={[1, 2, 3]}
                                          hits={[[true, false, true], [false, false, false]]}/></ChakraProvider>)
    expect(screen.getByRole('img').getAttribute('aria-label')).toBe('Ann: exact calls in 1, 3. Ben: exact calls in no rounds')
})
