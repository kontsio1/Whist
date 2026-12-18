import {forbiddenCall as forbiddenFor, totalIfComplete} from "../../Utils/gameRules";

// The shared rules (Utils/gameRules.ts) in the shape the autoplay steps use them.

// What the last caller may not call, or null while somebody else still has to call.
export const forbiddenCall = (callsSoFar: number[], playerCount: number, cards: number): number | null =>
    callsSoFar.length === playerCount - 1 ? forbiddenFor(cards, callsSoFar) : null

// A full set of calls must not add up to the number of cards.
export const callsAreValid = (calls: number[], cards: number): boolean => totalIfComplete(calls) !== cards

// A full set of tricks must add up to the number of cards.
export const tricksAreValid = (tricks: number[], cards: number): boolean => totalIfComplete(tricks) === cards
