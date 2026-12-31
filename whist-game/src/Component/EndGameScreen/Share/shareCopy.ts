import {t} from "../../../i18n";

// All the wording of the Share results sheet, the two cards and the copied text is read from here, and the words
// themselves are in i18n/en.ts and i18n/el.ts (keys share.*), so the cards and the text follow the chosen language.
// Properties are getters/functions, so they are read when used, not when the module loads.

export const SHARE_COPY = {
    get button() { return t('share.button') },
    get sheetTitle() { return t('share.title') },
    get close() { return t('share.close') },
    get cardSwitch() { return t('share.card') },
    get podium() { return t('share.podium') },
    get highlights() { return t('share.highlights') },
    preview: (card: string) => t('share.preview', {card}),
    get shareImage() { return t('share.shareImage') },
    get saveImage() { return t('share.saveImage') },
    get copyText() { return t('share.copyText') },
    get drawing() { return t('share.drawing') },
    get shared() { return t('share.shared') },
    saved: (file: string) => t('share.saved', {file}),
    get copied() { return t('share.copied') },
    get copyFailed() { return t('share.copyFailed') },
    get failed() { return t('share.failed') },
    fileName: 'whist-result',
    brand: 'WHIST',
    get tagline() { return t('share.tagline') },
    get handPlayed() { return t('share.handPlayed') },
    get nobody() { return t('share.nobody') },
    // headline
    wins: (name: string) => t('share.wins', {name}),
    winPlural: (names: string) => t('share.winPlural', {names}),
    get draw() { return t('win.draw') },
    lead: (margin: number) => t('win.by', {count: margin}),
    leadTied: (total: number) => t('win.tiedOn', {count: total}),
    rounds: (n: number) => t('unit.rounds', {count: n}),
    footer: (rounds: number, date: string) => t('share.footer', {rounds: t('unit.rounds', {count: rounds}), date}),
    amp: ' & ',
    get everyone() { return t('share.everyone') },
    more: (first: string, n: number) => `${first} +${n}`, // "Ann +2": the card has no room for the others' names
    // awards
    get awardWinner() { return t('share.awardWinner') },
    get awardSharpest() { return t('share.awardSharpest') },
    get awardStreak() { return t('share.awardStreak') },
    get awardComeback() { return t('share.awardComeback') },
    pts: (n: number) => t('share.pts', {count: n}),
    exact: (n: number) => t('share.exact', {count: n}),
    inARow: (n: number) => t('share.inARow', {n}),
    upPlaces: (n: number) => t('share.upPlaces', {n}),
    get last() { return t('share.last') },
    row: (place: string, name: string, total: number) => `${place}  ${name}  ${total}`,
    climb: (from: string, to: string) => `${from} \u2192 ${to}`,
    // the plain text
    textTitle: (headline: string) => `${headline} \u00b7 Whist`, // the name of the game stays Latin in both languages
    textPlace: (place: string, name: string, total: number) => `${place} ${name} ${total}`,
    get textAwardWinner() { return t('share.textWinner') },
    get textSharpest() { return t('share.textSharpest') },
    get textStreak() { return t('share.textStreak') },
    get textComeback() { return t('share.textComeback') },
    textExact: (n: number) => t('share.textExact', {count: n}),
    textInARow: (n: number) => t('share.textInARow', {count: n}),
    textClimb: (n: number) => t('share.textClimb', {count: n}),
    get textNobody() { return t('share.textNobody') },
}
