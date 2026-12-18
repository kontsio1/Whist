// One colour per player (up to six). The four first colours are the approved design's; the other two are extras
// for 5-6 player games. All pass 3:1 against the white cards; `onColor` is the readable text colour on top of each.
export const PLAYER_COLORS = ['#046865', '#694873', '#41b394', '#a48be0', '#b7791f', '#2b6cb0']
const DARK_TEXT = new Set([2, 3])

export const colorOf = (player: number) => PLAYER_COLORS[player % PLAYER_COLORS.length]
export const onColor = (player: number) => DARK_TEXT.has(player % PLAYER_COLORS.length) ? '#100b00' : '#ffffff'
