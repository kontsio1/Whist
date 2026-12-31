import {cardsInRound, roundCount} from "../GameScreen/gameSheet";
import {forbiddenCall} from "../../Utils/gameRules";
import {scoreFor} from "../../Utils/gameStats";

// Everything the Rules page says and every number it shows, in one place. The numbers come from the app's own rules
// (gameSheet, gameRules, gameStats), so the page cannot drift from what the game scores.

// Card 2 is drawn for this many players.
export const CHART_PLAYERS = 4
export const chartRounds = (players: number = CHART_PLAYERS): number[] =>
    Array.from({length: roundCount(players)}, (_, i) => cardsInRound(players, i + 1))
export const chartPeak = (players: number = CHART_PLAYERS): number => Math.max(...chartRounds(players))

// Card 3: four players call in turn over 5 cards; the dealer (last) may not take the calls to 5.
export const CALL_CARDS = 5
export const CALLS_BEFORE_DEALER = [2, 1, 1]
export const calls = () => ({cards: CALL_CARDS, before: CALLS_BEFORE_DEALER, blocked: forbiddenCall(CALL_CARDS, CALLS_BEFORE_DEALER)})

// Card 4 (noTrumps is the fact the card's last sentence states; the page itself only shows the text, so a test checks it): the turned-up card sets the trump suit, unless every card is dealt (then there is no card to turn up).
export const noTrumps = (players: number): boolean => chartPeak(players) * players === 52
export const TRUMP_SUIT = '♥'

// Card 5: two examples, scored by the same function as the game.
export const EXAMPLES = [{called: 2, took: 2}, {called: 3, took: 1}].map(e => ({...e, points: scoreFor(e.called, e.took)}))

export const TEXT = {
    back: 'Back',
    next: 'Next',
    start: 'Start a game',
    progress: (at: number, total: number) => `Step ${at} of ${total}`,
    chartLabel: (peak: number) => `Cards go from 1 up to ${peak} and back down to 1`,
    notThis: (n: number) => `not ${n}!`,
    called: (n: number, took: number) => `called ${n}, took ${took}`,
    steps: [
        {
            title: 'Say what you will take',
            body: 'Each round you predict your tricks. Be exactly right for a bonus.',
        },
        {
            title: 'Up the hill and down',
            body: `Round 1 has one card each. Cards go up one a round, then back down. Shown: ${CHART_PLAYERS} players.`,
        },
        {
            title: 'Make your call',
            body: `Left of the dealer goes first. The dealer goes last and may not make the calls add up to the cards dealt. Here: ${CALL_CARDS} cards.`,
        },
        {
            title: 'Play the trick',
            body: `One 52-card deck. Each round a random card is turned up to set trumps (here ${TRUMP_SUIT}). Follow suit if you can; if not, play any card. A trump beats the suit led. If every card is dealt, that round has no trumps.`,
        },
        {
            title: 'Count the points',
            body: '2 points for every trick, plus 10 if you took exactly what you called.',
        },
    ],
}
