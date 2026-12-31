import {cardsInRound, roundCount} from "../GameScreen/gameSheet";
import {forbiddenCall} from "../../Utils/gameRules";
import {scoreFor} from "../../Utils/gameStats";

// The numbers the Rules page shows and the list of its cards. The numbers come from the app's own rules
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

// The words are in the i18n dictionaries (en.ts, el.ts: 'rulesCards.*'); this is the list of the five cards and the
// numbers each one puts in its text, so the page and the tests read them from here.
export const STEPS = [
    {title: 'rulesCards.t1', body: 'rulesCards.b1', params: {}},
    {title: 'rulesCards.t2', body: 'rulesCards.b2', params: {players: CHART_PLAYERS}},
    {title: 'rulesCards.t3', body: 'rulesCards.b3', params: {cards: CALL_CARDS}},
    {title: 'rulesCards.t4', body: 'rulesCards.b4', params: {suit: TRUMP_SUIT}},
    {title: 'rulesCards.t5', body: 'rulesCards.b5', params: {}},
] as const
