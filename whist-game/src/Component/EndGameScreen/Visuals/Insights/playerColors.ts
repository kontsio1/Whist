// One colour per player (up to six): the approved design's teal, purple, green and lavender (the green and lavender
// are slightly darker than the mockup's #41b394 and #a48be0, which were below 3:1 on white), plus two extras for
// 5-6 player games. All six are at least 3:1 against the white cards; `onColor` is the readable text colour on top.
export const PLAYER_COLORS = ['#046865', '#694873', '#2e9c7f', '#8a6fd0', '#b7791f', '#2b6cb0']
const DARK_TEXT = new Set([2, 3])

export const colorOf = (player: number) => PLAYER_COLORS[player % PLAYER_COLORS.length]
export const onColor = (player: number) => DARK_TEXT.has(player % PLAYER_COLORS.length) ? '#100b00' : '#ffffff'
