import {refusalText} from "./serverErrors";
import {translate} from "../i18n";
import {en} from "../i18n/en";
import {messageOf} from "./gamesApi";

const refused = (msg: unknown, status = 400) => ({response: {status, data: {msg}}})

test('a known refusal is shown in the app\'s own words, never the server\'s', () => {
    expect(refusalText(refused('Another player already uses that name', 409), 'fallback')).toBe('Another player already uses that name.')
    expect(refusalText(refused('A game needs 2 to 6 players'), 'fallback')).toBe('A game needs 2 to 6 players.')
    expect(refusalText(refused('Deleting this player deletes 3 games. Confirm with confirmGames=3.', 409), 'fallback'))
        .toBe('Deleting this player deletes 3 games. Confirm and try again.')
    expect(refusalText(refused('The tricks add up to 4, but there are 5 cards.'), 'fallback')).toBe('Tricks add up to 4, but there are 5 cards.')
    expect(refusalText(refused('The calls add up to 5, the number of cards. Somebody has to be wrong.'), 'fallback')).toBe('Calls add up to 5, the number of cards.')
    expect(refusalText(refused('A finished game cannot be resumed', 409), 'fallback')).toBe('A finished game cannot be resumed.')
})

test('an unknown refusal, a missing message or a lost connection gives the screen\'s own fallback', () => {
    expect(refusalText(refused('Server went bzz bzz...undefined', 500), 'fallback')).toBe('fallback')
    expect(refusalText(refused(undefined), 'fallback')).toBe('fallback')
    expect(refusalText(new Error('Network Error'), 'fallback')).toBe('fallback')
    expect(messageOf(refused('Something new'), 'ours')).toBe('ours')
})

test('every server refusal the app knows has Greek wording too', () => {
    Object.keys(en).filter(k => k.startsWith('err.')).forEach(k => expect(translate('el', k, {count: 2, max: 20, min: 2})).not.toBe(translate('en', k, {count: 2, max: 20, min: 2})))
})
