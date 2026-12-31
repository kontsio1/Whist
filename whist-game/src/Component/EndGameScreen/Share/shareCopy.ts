// All the wording of the Share results sheet, the two cards and the copied text lives in this one block,
// so a translation (Greek) only has to touch this file.

export const SHARE_COPY = {
    button: 'Share results',
    sheetTitle: 'Share results',
    close: 'Close',
    cardSwitch: 'Card',
    podium: 'Podium',
    highlights: 'Highlights',
    preview: (card: string) => `Preview of the ${card} card`,
    shareImage: 'Share image',
    saveImage: 'Save image',
    copyText: 'Copy as text',
    drawing: 'Drawing the card…',
    shared: 'Shared',
    saved: (file: string) => `Saved as ${file}`,
    copied: 'Copied as text',
    copyFailed: 'Could not copy. Select the text and copy it by hand.',
    failed: 'Could not draw the card. Try again.',
    fileName: 'whist-result',
    brand: 'WHIST',
    tagline: 'Call it. Take it. Score it.',
    handPlayed: 'The hand that was played',
    nobody: 'Nobody this time',
    // headline
    wins: (name: string) => `${name} wins!`,
    winPlural: (names: string) => `${names} win!`,
    draw: 'It\u2019s a draw',
    lead: (margin: number) => `by ${points(margin)}`,
    leadTied: (total: number) => `tied on ${points(total)}`,
    rounds: (n: number) => `${n} round${n === 1 ? '' : 's'}`,
    footer: (rounds: number, date: string) => `${rounds} round${rounds === 1 ? '' : 's'} \u00b7 ${date}`,
    and: ' and ',
    amp: ' & ',
    everyone: 'Everyone',
    more: (first: string, n: number) => `${first} +${n}`, // "Ann +2": the card has no room for the others' names
    // awards
    awardWinner: 'The winner',
    awardSharpest: 'Sharpest',
    awardStreak: 'Streak',
    awardComeback: 'Comeback',
    pts: (n: number) => `${n} pts`,
    exact: (n: number) => `${n} exact`,
    inARow: (n: number) => `${n} in a row`,
    upPlaces: (n: number) => `up ${n} places`,
    last: 'last',
    // the plain text
    textTitle: (headline: string) => `${headline} \u00b7 Whist`,
    textAwardWinner: 'Winner',
    textSharpest: 'Sharpest (most exact calls)',
    textStreak: 'Longest streak of exact calls',
    textComeback: 'Comeback (biggest climb)',
    textExact: (n: number) => `${n} exact calls`,
    textInARow: (n: number) => `${n} in a row`,
    textClimb: (n: number) => `up ${n} places`,
    textNobody: 'nobody this time',
}

function points(n: number) {
    return `${n} point${n === 1 ? '' : 's'}`
}
