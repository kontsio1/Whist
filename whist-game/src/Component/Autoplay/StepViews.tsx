import {
    callOf, cardsIn, dealerIn, GameData, orderOf, Position, ranking, roundPoints, totalCalled, totalsAfter
} from "./autoplayFlow";
import {t} from "../../i18n";
import {Avatar} from "./parts";
import {useCountUp} from "./useCountUp";
import {useReducedMotion} from "./useReducedMotion";

// A fan of up to 7 cards; the number below says how many there really are
const Fan = ({cards}: {cards: number}) => {
    const shown = Math.min(cards, 7)
    const middle = (shown - 1) / 2
    return (
        <div className="apBigCards" aria-hidden="true">
            {Array.from({length: shown}, (_, i) => (
                <div key={i} className="apCard" style={{
                    ['--r' as string]: `${(i - middle) * (shown > 5 ? 9 : 12)}deg`,
                    ['--y' as string]: `${Math.abs(i - middle) * 3}px`,
                    animationDelay: `${i * 50}ms`
                }}/>
            ))}
        </div>
    )
}

export const DealView = ({data, pos}: {data: GameData, pos: Position}) => {
    const cards = cardsIn(data, pos.round)
    const dealer = dealerIn(data, pos.round)
    const dealerName = dealer ? data.playerNames[dealer - 1] : '-'
    const first = data.playerNames[orderOf(data, pos.round)[0]]
    return (
        <>
            <div className="apWho">
                {dealer && <Avatar name={dealerName} player={dealer - 1}/>}
                <h2>{t('ap.dealerDeals', {name: dealerName})}</h2>
                <p>{t('ap.handOut', {first})}</p>
            </div>
            <Fan cards={cards}/>
            <div className="apBigNum">{cards}<small>{t('ap.cardEach', {count: cards})}</small></div>
            <p className="apHint">{t('ap.tapStart')}</p>
        </>
    )
}

export const PlayView = ({data, pos}: {data: GameData, pos: Position}) => {
    const cards = cardsIn(data, pos.round)
    const called = totalCalled(data, pos.round)
    const diff = called - cards
    return (
        <>
            <div className="apWho">
                <h2>{t('ap.stepPlay')}</h2>
                <p>{t('ap.callsTotal', {lead: diff === 0 ? t('ap.even') : diff > 0 ? t('ap.over', {n: diff}) : t('ap.under', {n: -diff}), called, cards: t('unit.cards', {count: cards})})}</p>
            </div>
            <div className="apPulse" aria-hidden="true"><i/><i/><i/><div><span><b>{cards}</b>{t('ap.cardWord', {count: cards})}</span></div></div>
            <div className="apRing">
                {orderOf(data, pos.round).map((player, k) => (
                    <div key={player} className="apCallCard" style={{animationDelay: `${k * 70}ms`}}>
                        <Avatar name={data.playerNames[player]} player={player} small/>
                        <span title={data.playerNames[player]}>{data.playerNames[player]}</span>
                        <b>{callOf(data, pos.round, player) ?? '-'}</b>
                    </div>
                ))}
            </div>
            <p className="apHint">{t('ap.locked')}</p>
        </>
    )
}

const Score = ({from, to}: {from: number, to: number}) => {
    const reduce = useReducedMotion()
    return <b>{useCountUp(to, reduce, from)}</b>
}

export const RecapView = ({data, pos}: {data: GameData, pos: Position}) => {
    const roundPts = roundPoints(data, pos.round)
    const before = totalsAfter(data, pos.round - 1)
    const after = totalsAfter(data, pos.round)
    const wasRank = ranking(before)
    const nowRank = ranking(after)
    const exact = (player: number) => callOf(data, pos.round, player) !== undefined
        && callOf(data, pos.round, player) === data.tricks.find((t) => t.roundno === pos.round)?.[`player${player + 1}` as 'player1']
    const hits = data.playerNames.filter((_, p) => exact(p)).length
    return (
        <>
            <div className="apWho"><h2>{t('ap.roundScores', {round: pos.round})}</h2><p>{t('ap.nailed', {hits, total: data.playerNames.length})}</p></div>
            <div className="apTable">
                {nowRank.map((player, k) => {
                    const moved = wasRank.indexOf(player) - k
                    const tricks = data.tricks.find((t) => t.roundno === pos.round)?.[`player${player + 1}` as 'player1']
                    return (
                        <div key={player} className="apRow" style={{animationDelay: `${k * 90}ms`}}>
                            <span className="apRank">{k + 1}</span>
                            <Avatar name={data.playerNames[player]} player={player} small/>
                            <div className="nm">{data.playerNames[player]}
                                <span className={`apBadge ${exact(player) ? 'hit' : 'miss'}`}>{exact(player) ? t('ap.exact') : t('ap.missed')}</span>
                                <small>{t('stats.calledWonLine', {call: callOf(data, pos.round, player) ?? '-', tricks: tricks ?? '-'})}
                                    {moved > 0 ? t('ap.up', {n: moved}) : moved < 0 ? t('ap.down', {n: -moved}) : ''}</small>
                            </div>
                            <div className="pt"><Score from={before[player]} to={after[player]}/><small>+{roundPts[player]}</small></div>
                        </div>
                    )
                })}
            </div>
        </>
    )
}
