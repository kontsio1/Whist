import React, {useEffect, useRef, useState} from "react";
import {Link} from "react-router-dom";
import {cardsInRound} from "./GameScreen/gameSheet";
import {EXAMPLES, STEPS, TRUMP_SUIT, calls, chartPeak, chartRounds} from "./Rules/rulesText";
import {useT} from "../i18n";
import {SettingsMenu} from "./SettingsMenu";
import "./Rules/Rules.css";

// The Rules page: five short "story" cards, one per screen (approved design "Whist - Rules page").

const Fan = () => (
    <div className={'fan'} aria-hidden>
        {['A♠', 'K♥', 'Q♣', 'J♦', '10♠'].map((c, i) => (
            <div key={c} className={`pcard ${i % 2 ? 'red' : ''}`} style={{'--i': i - 2, animationDelay: `${i * .12}s`} as React.CSSProperties}>{c}</div>
        ))}
    </div>
)

const Chart = () => {
    const {t} = useT()
    const peak = chartPeak()
    return (
        <div className={'pyr'} role={'img'} aria-label={t('rulesCards.chart', {peak})}>
            {chartRounds().map((cards, i) => (
                <i key={i} className={cards === peak ? 'peak' : ''}
                   style={{'--i': i, height: `${cards / peak * 100}%`} as React.CSSProperties}/>
            ))}
        </div>
    )
}

const Calls = () => {
    const {t} = useT()
    const {before, blocked} = calls()
    const rows = [...before.map(String), t('rulesCards.notThis', {n: blocked as number})]
    return (
        <div className={'calls'} aria-hidden>
            {['K', 'M', 'E', 'N'].map((who, i) => (
                <div key={who} className={'line'}>
                    <span className={'av'}>{who}</span>
                    <span className={`bubble ${i === rows.length - 1 ? 'lock' : ''}`} style={{animationDelay: `${i * .45}s`}}>{rows[i]}</span>
                </div>
            ))}
        </div>
    )
}

const THROWN: [string, string, string, number][] = [
    ['10♣', '', 'translateX(-140px)', -30], ['K♣', '', 'translateY(-120px)', -8],
    ['A♣', '', 'translateX(140px)', 12], [`2${TRUMP_SUIT}`, 'red win', 'translateY(120px)', 28],
]
const Trick = () => (
    <div className={'trick'} aria-hidden>
        {THROWN.map(([v, c, from, r], i) => (
            <div key={v} className={`pcard ${c}`}
                 style={{'--from': from, translate: `${(i - 1.5) * 46}px 0`, rotate: `${r}deg`, animationDelay: `${i * .35}s`} as React.CSSProperties}>{v}</div>
        ))}
    </div>
)

const Points = () => {
    const {t} = useT()
    return (
    <div className={'line scoring'}>
        {EXAMPLES.map((e, i) => (
            <div key={i}>
                <div className={`points ${e.called === e.took ? '' : 'miss'}`} style={{animationDelay: `${i * .5}s`}}>+{e.points}</div>
                <p className={'muted'}>{t('rulesCards.called', {n: e.called, took: e.took})}</p>
            </div>
        ))}
    </div>
    )
}

const ART = [Fan, Chart, Calls, Trick, Points]

export const Rules = () => {
    const [at, setAt] = useState(0)
    const heading = useRef<HTMLHeadingElement>(null)
    const moved = useRef(false)
    // a step change moves focus to the new heading, so keyboard and screen-reader users keep their place
    // (the focused button may be replaced or disabled by the step change)
    useEffect(() => { if (moved.current) heading.current?.focus(); moved.current = true }, [at])
    const {t} = useT()
    const last = STEPS.length - 1
    const step = STEPS[at]
    const progress = t('rulesCards.progress', {n: at + 1, total: STEPS.length})
    const Art = ART[at]
    return (
        <main className={'rules'}>
            <div className={'top'}>
            <div className={'bars'} role={'progressbar'} aria-label={progress}
                 aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={at + 1}
                 aria-valuetext={progress}>
                {STEPS.map((_, i) => <b key={i} className={i <= at ? 'on' : ''}/>)}
            </div>
            <SettingsMenu/>
            </div>
            <section className={'slide'} key={at}>
                <Art/>
                <h2 ref={heading} tabIndex={-1}>{t(step.title)}</h2>
                <p>{t(step.body, step.params)}</p>
            </section>
            <div className={'nav'}>
                {at === 0 // Back from the first card leaves for the main menu
                    ? <Link className={'ghost'} to={'/'}>{t('common.back')}</Link>
                    : <button className={'ghost'} onClick={() => setAt(a => a - 1)}>{t('common.back')}</button>}
                {at < last
                    ? <button className={'go'} onClick={() => setAt(a => a + 1)}>{t('rulesCards.next')}</button>
                    : <Link className={'go'} to={'/setup'}>{t('rulesCards.start')}</Link>}
            </div>
        </main>
    )
}
