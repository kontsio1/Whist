import {Link} from "react-router-dom";
import {
    callOf, cardsIn, dealerIn, GameData, orderOf, Position, ranking, roundPoints, scoreRound, totalCalled, totalsAfter
} from "./autoplayFlow";
import {Avatar, plural} from "./parts";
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

interface DealViewProps {
    data: GameData
    pos: Position
    dealerPicked: boolean
    onPickDealer: (player: number) => void
}

export const DealView = ({data, pos, dealerPicked, onPickDealer}: DealViewProps) => {
    const cards = cardsIn(data, pos.round)
    const dealer = dealerIn(data, pos.round)
    // the very first deal is picked, not shown: afterwards the deal just moves round the table
    if (pos.round === 1 && data.calls.length === 0) {
        return (
            <>
                <div className="apWho"><h2>Who deals first?</h2><p>Tap a player. The deal then moves round the table.</p></div>
                <div className="apDealPick" role="group" aria-label="Who deals first">
                    {data.playerNames.map((name, i) => (
                        <button key={i} type="button" className={`apPick${dealerPicked && dealer === i + 1 ? ' sel' : ''}`}
                                aria-pressed={dealerPicked && dealer === i + 1} onClick={() => onPickDealer(i + 1)}>
                            <Avatar name={name} player={i} small/>{name}
                        </button>
                    ))}
                </div>
                <Fan cards={cards}/>
                <div className="apBigNum small">{cards}<small>{cards === 1 ? 'card' : 'cards'} each this round</small></div>
            </>
        )
    }
    const dealerName = dealer ? data.playerNames[dealer - 1] : '-'
    const first = data.playerNames[orderOf(data, pos.round)[0]]
    return (
        <>
            <div className="apWho">
                {dealer && <Avatar name={dealerName} player={dealer - 1}/>}
                <h2>{dealerName} deals</h2>
                <p>Hand out the cards, then {first} calls first.</p>
            </div>
            <Fan cards={cards}/>
            <div className="apBigNum">{cards}<small>{cards === 1 ? 'card' : 'cards'} each</small></div>
            <p className="apHint">Tap anywhere to start the calls</p>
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
                <h2>Play the round</h2>
                <p>{diff === 0 ? 'Exactly even' : diff > 0 ? `The table is over by ${diff}` : `The table is under by ${-diff}`}:
                    {' '}calls total {called} for {plural(cards, 'card')}.</p>
            </div>
            <div className="apPulse" aria-hidden="true"><i/><i/><i/><div><span><b>{cards}</b>{cards === 1 ? 'card' : 'cards'}</span></div></div>
            <div className="apRing">
                {orderOf(data, pos.round).map((player, k) => (
                    <div key={player} className="apCallCard" style={{animationDelay: `${k * 70}ms`}}>
                        <Avatar name={data.playerNames[player]} player={player} small/>
                        <span title={data.playerNames[player]}>{data.playerNames[player]}</span>
                        <b>{callOf(data, pos.round, player) ?? '-'}</b>
                    </div>
                ))}
            </div>
            <p className="apHint">Calls are locked in. Play it out, then tap when the round is over.</p>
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
            <div className="apWho"><h2>Round {pos.round} scores</h2><p>{hits} of {data.playerNames.length} nailed their call.</p></div>
            <div className="apTable">
                {nowRank.map((player, k) => {
                    const moved = wasRank.indexOf(player) - k
                    const tricks = data.tricks.find((t) => t.roundno === pos.round)?.[`player${player + 1}` as 'player1']
                    return (
                        <div key={player} className="apRow" style={{animationDelay: `${k * 90}ms`}}>
                            <span className="apRank">{k + 1}</span>
                            <Avatar name={data.playerNames[player]} player={player} small/>
                            <div className="nm">{data.playerNames[player]}
                                <span className={`apBadge ${exact(player) ? 'hit' : 'miss'}`}>{exact(player) ? 'exact' : 'missed'}</span>
                                <small>called {callOf(data, pos.round, player) ?? '-'}, won {tricks ?? '-'}
                                    {moved > 0 ? ` · up ${moved}` : moved < 0 ? ` · down ${-moved}` : ''}</small>
                            </div>
                            <div className="pt"><Score from={before[player]} to={after[player]}/><small>+{roundPts[player]}</small></div>
                        </div>
                    )
                })}
            </div>
        </>
    )
}

export const EndView = ({data}: {data: GameData}) => {
    const totals = totalsAfter(data, Number.MAX_SAFE_INTEGER)
    const order = ranking(totals)
    const winners = order.filter((p) => totals[p] === totals[order[0]])
    const rounds = data.scores.reduce((most, row) => Math.max(most, scoreRound(row)), 0)
    const podium = [order[1], order[0], order[2]].filter((p) => p !== undefined)
    const height = (player: number) => player === order[0] ? 100 : player === order[1] ? 80 : 68
    return (
        <>
            <div className="apCrown" aria-hidden="true">&#128081;</div>
            <div className="apWho" style={{marginTop: 0}}>
                <h2>{winners.map((p) => data.playerNames[p]).join(' & ')} {winners.length > 1 ? 'tie' : 'wins'}</h2>
                <p>{totals[order[0]] ?? 0} points after {plural(rounds, 'round')}</p>
            </div>
            <div className="apPodium">
                {podium.map((player) => (
                    <div key={player} className={`p${player % 4}`}
                         style={{height: `${height(player)}%`, animationDelay: `${player === order[0] ? 0 : player === order[1] ? 0.15 : 0.3}s`}}>
                        <Avatar name={data.playerNames[player]} player={player} small/>
                        <b>{totals[player]}</b><small>{data.playerNames[player]}</small>
                    </div>
                ))}
            </div>
            <div className="apTable">
                {order.slice(3).map((player, k) => (
                    <div key={player} className="apRow">
                        <span className="apRank">{k + 4}</span>
                        <Avatar name={data.playerNames[player]} player={player} small/>
                        <div className="nm">{data.playerNames[player]}</div>
                        <div className="pt"><b>{totals[player]}</b></div>
                    </div>
                ))}
            </div>
        </>
    )
}

export const EndActions = ({onPlayAgain}: {onPlayAgain: () => void}) => (
    <>
        <Link className="apCta" to="/stats">See the statistics <span className="arrow">&rarr;</span></Link>
        <Link className="apCta secondary" to="/game">View the table</Link>
        <Link className="apCta secondary" to="/setup" onClick={onPlayAgain}>Play again</Link>
    </>
)
