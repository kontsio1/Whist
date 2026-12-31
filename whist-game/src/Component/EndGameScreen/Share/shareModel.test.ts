import React from "react";
import {render} from "@testing-library/react";
import {LanguageProvider, useT} from "../../../i18n";
import {GameData} from "../../Autoplay/autoplayFlow";
import {awardLines, headline, shareModel, shareText, subline} from "./shareModel";

// rounds[r][p] = [call, tricks]; the points follow the game's rule (2 a trick, +10 for an exact call)
const game = (names: string[], rounds: [number, number][][]): GameData => ({
    gameId: 1, playerIds: names.map((_, i) => i + 1), playerNames: names,
    dealers: rounds.map((_, r) => ({roundno: r + 1, cards: 5, dealerplayer: '1'})),
    calls: rounds.map((row, r) => ({roundno: r + 1, ...Object.fromEntries(row.map(([c], p) => [`player${p + 1}`, c]))})),
    tricks: rounds.map((row, r) => ({roundno: r + 1, ...Object.fromEntries(row.map(([, t], p) => [`player${p + 1}`, t]))})),
    scores: rounds.map((row, r) => ({roundno: r + 1, ...Object.fromEntries(row.map(([c, t], p) => [`player${p + 1}`, t * 2 + (c === t ? 10 : 0)]))})),
} as unknown as GameData)

const hit = (t: number): [number, number] => [t, t]
const miss = (t: number): [number, number] => [t + 1, t]

it('finds the sharpest, the streak and the comeback by hand', () => {
    // Ann: 3 exact (rounds 1-3 in a row); Ben: 2 exact; Cat: 0 exact but wins most tricks late
    const m = shareModel(game(['Ann', 'Ben', 'Cat'], [
        [hit(1), miss(1), miss(0)],
        [hit(1), hit(1), miss(0)],
        [hit(1), hit(1), miss(0)],
        [miss(0), miss(0), miss(5)],
    ]))
    // totals: Ann 12+12+12+0=36, Ben 2+12+12+0=26, Cat 0+0+0+10=10
    expect(m.standings.map(s => [s.name, s.total])).toEqual([['Ann', 36], ['Ben', 26], ['Cat', 10]])
    expect(m.awards.sharpest).toEqual({players: [0], exact: 3})
    expect(m.awards.streak).toEqual({players: [0], length: 3})
    expect(m.awards.comeback).toBeNull() // Ann led throughout, Cat was last throughout
})

it('credits a climb of two places or more, from the worst place held after any round', () => {
    // after round 1 Cat is last on 0; after round 3 Cat has 72 against Ann 22 and Ben 24, so Cat wins from last
    const m = shareModel(game(['Ann', 'Ben', 'Cat'], [
        [[2, 1], [1, 1], [1, 0]],
        [[0, 0], [0, 0], [0, 0]],
        [[0, 5], [0, 5], [30, 30]],
    ]))
    expect(m.winners.map(w => w.name)).toEqual(['Cat'])
    expect(m.awards.comeback).toEqual({players: [2], climb: 2, from: 3, to: 1})
    expect(awardLines(m).find(a => a.id === 'comeback')).toMatchObject({names: 'Cat', value: 'last \u2192 1st'})
})

it('lets players level for an award share it', () => {
    const m = shareModel(game(['Ann', 'Ben', 'Cat'], [
        [hit(1), hit(1), miss(0)],
        [hit(2), hit(2), miss(0)],
    ]))
    expect(m.awards.sharpest).toEqual({players: [0, 1], exact: 2})
    expect(m.awards.streak).toEqual({players: [0, 1], length: 2})
    expect(m.tied).toBe(true)
    expect(headline(m)).toBe('Ann and Ben win!')
    expect(subline(m)).toBe('tied on 26 points \u00b7 2 rounds')
    expect(awardLines(m)[1]).toMatchObject({names: 'Ann & Ben', value: '2 exact'})
})

it('names nobody when no award is earned: no exact call, a single exact call is no streak, no climb', () => {
    const m = shareModel(game(['Ann', 'Ben'], [[miss(3), miss(1)], [miss(2), miss(0)]]))
    expect(m.awards).toEqual({sharpest: null, streak: null, comeback: null})
    const lines = awardLines(m)
    expect(lines.slice(1).map(l => [l.names, l.value])).toEqual([[null, 'Nobody this time'], [null, 'Nobody this time'], [null, 'Nobody this time']])
    expect(shareText(m)).toContain('\u2665 Sharpest (most exact calls): nobody this time')
})

it('does not count a streak of one, and counts a break in the run', () => {
    const m = shareModel(game(['Ann', 'Ben'], [
        [hit(1), miss(1)], [miss(1), hit(1)], [hit(1), miss(1)], [miss(1), hit(1)],
    ]))
    expect(m.awards.sharpest?.exact).toBe(2)
    expect(m.awards.streak).toBeNull()
})

it('shortens a long list of sharing players on the card but not in the text', () => {
    const names = ['Ann', 'Ben', 'Cat', 'Dan']
    const m = shareModel(game(names, [names.map(() => hit(1)), names.map(() => hit(2))]))
    expect(m.winners).toHaveLength(4)
    expect(m.draw).toBe(true)
    expect(headline(m)).toBe('It\u2019s a draw')
    expect(awardLines(m)[0].names).toBe('Everyone')
    expect(shareText(m)).toContain('Winner: Ann, Ben, Cat and Dan, 26 pts')
})

it('shows three of five sharing players as the first name and a count', () => {
    const names = ['Ann', 'Ben', 'Cat', 'Dan', 'Eve']
    const m = shareModel(game(names, [[hit(1), hit(1), hit(1), miss(1), miss(1)]]))
    expect(awardLines(m)[0].names).toBe('Ann +2')
})

it('writes the plain text: headline, standings with shared places, awards', () => {
    const m = shareModel(game(['Maria', 'Kostas', 'Elena', 'Nikos'], [
        [hit(2), miss(1), miss(0), miss(0)],
        [hit(1), hit(1), miss(0), miss(0)],
    ]))
    // by hand: round 1 Maria 14, Kostas 2, Elena 0, Nikos 0; round 2 Maria 12, Kostas 12, Elena 0, Nikos 0
    expect(shareText(m)).toBe([
        'Maria wins! by 12 points \u00b7 2 rounds \u00b7 Whist', '',
        '1st Maria 26', '2nd Kostas 14', '3rd Elena 0', '3rd Nikos 0', '',
        '\u2660 Winner: Maria, 26 pts',
        '\u2665 Sharpest (most exact calls): Maria, 2 exact calls',
        '\u2663 Longest streak of exact calls: Maria, 2 in a row',
        '\u2666 Comeback (biggest climb): nobody this time',
    ].join('\n'))
})

it('handles two players and ignores a round that is not fully played', () => {
    const data = game(['Ann', 'Ben'], [[hit(1), miss(1)]])
    data.tricks.push({roundno: 2, player1: 3, player2: null} as never) // half entered: left out
    const m = shareModel(data)
    expect(m.rounds).toBe(1)
    expect(m.winners[0].name).toBe('Ann')
})

describe('in Greek', () => {
    afterEach(() => {
        const Probe = () => { const {setLanguage} = useT(); React.useEffect(() => setLanguage('en'), [setLanguage]); return null }
        render(React.createElement(LanguageProvider, null, React.createElement(Probe)))
    })
    it('uses the singular for one exact call and one point', () => {
        const Probe = () => { const {setLanguage} = useT(); React.useEffect(() => setLanguage('el'), [setLanguage]); return null }
        render(React.createElement(LanguageProvider, null, React.createElement(Probe)))
        const m = shareModel(game(['Μαρία', 'Γιάννης'], [[hit(0), miss(0)]]))
        expect(m.winners[0].total).toBe(10)
        const sharp = shareModel(game(['Μαρία', 'Γιάννης'], [[hit(1), miss(0)], [miss(1), miss(1)]]))
        expect(awardLines(sharp)[1].value).toBe('1 ακριβής')
        const two = shareModel(game(['Μαρία', 'Γιάννης'], [[hit(1), miss(0)], [hit(1), miss(1)]]))
        expect(awardLines(two)[1].value).toBe('2 ακριβείς')
    })

    it('writes the headline, the card lines and the copied text in Greek', () => {
        const Probe = () => { const {setLanguage} = useT(); React.useEffect(() => setLanguage('el'), [setLanguage]); return null }
        render(React.createElement(LanguageProvider, null, React.createElement(Probe)))
        const m = shareModel(game(['Μαρία', 'Γιάννης', 'Ελένη'], [
            [hit(1), miss(1), miss(0)], [hit(1), hit(1), miss(0)], [hit(1), hit(1), miss(0)],
        ]))
        expect(headline(m)).toBe('Μαρία νικάει!')
        expect(subline(m)).toBe('με διαφορά 10 πόντων · 3 γύροι')
        expect(awardLines(m)[0]).toMatchObject({label: 'Νικητής', names: 'Μαρία', value: '36 πόντοι'})
        expect(awardLines(m)[2]).toMatchObject({names: 'Μαρία', value: '3 στη σειρά'})
        expect(shareText(m)).toContain('1η Μαρία 36')
        expect(shareText(m)).toContain('\u2663 Μεγαλύτερο σερί ακριβών δηλώσεων: Μαρία, 3 στη σειρά')
    })
})
