import {t} from "../i18n";

// The server answers a refused request with an English `msg`. The screens never print it: this table finds the
// same refusal in the app's own wording (English or Greek), and the caller's fallback is shown for anything else.

type Rule = [RegExp, (m: RegExpMatchArray) => string]

const RULES: Rule[] = [
    [/already uses that name/i, () => t('err.nameTaken')],
    [/player needs a name/i, () => t('err.nameMissing')],
    [/name can be at most (\d+)/i, m => t('err.nameLong', {max: m[1]})],
    [/game needs (\d+) to (\d+) players/i, m => t('err.playerCount', {min: m[1], max: m[2]})],
    [/same player cannot sit twice/i, () => t('err.samePlayerTwice')],
    [/player not found/i, () => t('err.playerNotFound')],
    [/game not found/i, () => t('err.gameNotFound')],
    [/round not found/i, () => t('err.roundNotFound')],
    [/game being played cannot be deleted/i, () => t('err.deletePlaying')],
    [/player is in the game being played/i, () => t('err.playerInGame')],
    [/deleting this player deletes (\d+)/i, m => t('err.confirmGames', {count: Number(m[1])})],
    [/only a game being played can be abandoned/i, () => t('err.abandonOnly')],
    [/already anonymised/i, () => t('err.alreadyAnon')],
    [/finished game cannot be resumed/i, () => t('err.finishedResume')],
    [/already sits in this game/i, () => t('err.alreadySits')],
    [/not in this game/i, () => t('err.playerNotFound')],
    [/round needs one entry/i, () => t('err.roundEntries')],
    [/a call has to be a whole number between 0 and (\d+)/i, m => t('rules.callRange', {cards: m[1]})],
    [/tricks have to be a whole number between 0 and (\d+)/i, m => t('rules.trickRange', {cards: m[1]})],
    [/calls add up to (\d+)/i, m => t('rules.callsSum', {cards: m[1]})],
    [/tricks add up to (\d+), but there (?:is 1 card|are (\d+) cards)/i, m => t('rules.tricksSum', {total: m[1], count: Number(m[2] ?? 1)})],
]

/** The server's refusal in the app's own words, or `fallback` when there is none or it is not one we know. */
export const refusalText = (e: unknown, fallback: string): string => {
    const msg = (e as { response?: { data?: { msg?: unknown } } })?.response?.data?.msg
    if (typeof msg !== 'string') return fallback
    for (const [pattern, text] of RULES) {
        const m = msg.match(pattern)
        if (m) return text(m)
    }
    return fallback
}
