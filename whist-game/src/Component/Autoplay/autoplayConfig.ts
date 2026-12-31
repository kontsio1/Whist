// The three choices the design leaves open. Each lives here only, so flipping one is a one-line change.

// Which way a swipe goes back. The ticket says left; phones usually swipe right.
export const SWIPE_BACK: 'left' | 'right' = 'left'

// false: pick a number, then confirm with the bottom bar. true: picking a number moves on by itself.
export const ONE_TAP_ENTRY = false

// The scores screen after the last tricks of a round. It is the designer's addition to the ten steps.
export const SHOW_RECAP = true

// Where the autoplay screen was in a game, kept for the tab so the table and back lands on the same step
export const savedPositionKey = (gameId: number) => `whist.autoplay.position.${gameId}`
