// One colour per player (up to six): the approved design's teal, purple, green and lavender (the green and lavender
// are slightly darker than the mockup's #41b394 and #a48be0, which were below 3:1 on white), plus two extras for
// 5-6 player games. All six are at least 3:1 against the cards; `onColor` is the readable text colour on top.
// The colours themselves are variables (--c1 to --c6 and --on-c1 to --on-c6 in theme.css), so dark mode has its own.
export const PLAYER_COLORS = [1, 2, 3, 4, 5, 6].map(n => `var(--c${n})`)

export const colorOf = (player: number) => PLAYER_COLORS[player % PLAYER_COLORS.length]
export const onColor = (player: number) => `var(--on-c${(player % PLAYER_COLORS.length) + 1})`
