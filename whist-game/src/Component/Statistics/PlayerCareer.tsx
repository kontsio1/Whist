import React, {useCallback, useEffect, useMemo, useRef, useState} from "react";
import {Link, useLocation, useNavigate, useParams} from "react-router-dom";
import {GameRows, getPlayerSummary, PlayerSummary} from "../../Utils/gamesApi";
import {Career, careerOf, knownPlayers, percent, PlayedGame, rate, Tally} from "../../Utils/career";
import {problemOf} from "../../Utils/useGameId";
import {displayName, formatNumber, joinList, Key, ordinal, t, useT} from "../../i18n";
import {HistoryBar, LoadState} from "../History/parts";
import {AnonymiseSheet, DeletePlayerSheets} from "../History/ConfirmSheets";
import {SeatAvatar} from "../screenParts";
import {useMinLoop} from "../Loaders/Loading";
import {PlayingStyle} from "../EndGameScreen/PlayingStyle";
import {MedalsArea} from "./MedalsArea";
import {useCareerGames} from "./useCareerGames";
import "./statistics.css";

type Tab = 'form' | 'calls' | 'rivals' | 'records'
const TABS: { id: Tab, label: Key }[] = [
    {id: 'form', label: 'career.tabForm'}, {id: 'calls', label: 'career.tabCalls'},
    {id: 'rivals', label: 'career.tabRivals'}, {id: 'records', label: 'career.tabRecords'},
]

const dash = (v: number | null, suffix = '') => v === null ? '–' : `${v}${suffix}`
const pct = (v: number | null) => dash(percent(v), '%')

/** A labelled bar, as long as the percentage. */
const Line = ({label, count, tally}: { label: React.ReactNode, count?: number, tally: Tally }) => {
    const v = rate(tally)
    return (
        <div className={'cLine'} role={'img'} aria-label={`${typeof label === 'string' ? label : ''} ${pct(v)}`.trim()}>
            <span>{label}{count !== undefined && <small> ×{count}</small>}</span>
            <span className={'hubMeter'} aria-hidden><i style={{width: `${v ?? 0}%`}}/></span>
            <b>{pct(v)}</b>
        </div>
    )
}

const Box = ({title, hint, children}: { title: string, hint?: string, children: React.ReactNode }) => (
    <section className={'card cBox'}>
        <div className={'cBoxHead'}><h3>{title}</h3>{hint && <span>{hint}</span>}</div>
        {children}
    </section>
)

// ---------------------------------------------------------------- Form

const WIDTH = 280, HEIGHT = 108
const FormChart = ({games, average}: { games: PlayedGame[], average: number }) => {
    const scores = games.map(g => g.score)
    const lo = Math.min(...scores), hi = Math.max(...scores)
    const X = (i: number) => games.length > 1 ? 4 + i * (WIDTH - 8) / (games.length - 1) : WIDTH / 2
    const Y = (v: number) => 92 - (v - lo) / (hi - lo || 1) * 78
    return (
        <>
            <svg className={'cChart'} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role={'img'}
                 aria-label={t('career.formAria', {count: games.length, first: scores[0], last: scores[scores.length - 1], best: hi})}>
                <path d={`M0 ${Y(average)}H${WIDTH}`} className={'cAvg'} strokeDasharray={'4 4'}/>
                <polyline className={'cLineChart'} points={games.map((g, i) => `${X(i)},${Y(g.score)}`).join(' ')}/>
                {games.map((g, i) => <circle key={g.gameId} cx={X(i)} cy={Y(g.score)} r={g.won ? 4.5 : 2.5} className={g.won ? 'cWin' : 'cDot'}/>)}
                <text x={0} y={106}>{t('career.firstGame')}</text>
                <text x={WIDTH} y={106} textAnchor={'end'}>{t('career.latest')}</text>
            </svg>
            <div className={'cNote'}>{t('career.formKey')}</div>
        </>
    )
}

const PLACE_COLOR = ['var(--amber)', 'var(--muted)', 'var(--accent-2-fill)', 'var(--loss-fill)']
const placeName = (i: number) => i === 3 ? t('career.place4') : ordinal(i + 1)

const FormTab = ({career}: { career: Career }) => {
    const {games, totals, form} = career
    const list = form.places.map((n, i) => `${placeName(i)} ${n}`)
    return (
        <>
            <Box title={t('career.form')} hint={t('career.formHint')}><FormChart games={games} average={totals.average!}/></Box>
            <Box title={t('career.places')} hint={t('unit.games', {count: games.length})}>
                <div className={'cStack'} role={'img'} aria-label={t('career.placesAria', {list: joinList(list)})}>
                    {form.places.map((n, i) => n > 0 && <i key={i} style={{width: `${n / games.length * 100}%`, background: PLACE_COLOR[i]}}/>)}
                </div>
                <div className={'cLegend'} aria-hidden>{form.places.map((n, i) => <span key={i}><b style={{color: PLACE_COLOR[i]}}>■</b> {placeName(i)} {n}</span>)}</div>
            </Box>
            <Box title={t('career.lastFive')}>
                {form.last.map(g => {
                    const exact = rate({count: g.rounds.length, hits: g.rounds.filter(r => r.hit).length})
                    return (
                        <Link key={g.gameId} className={'cRow'} to={`/history/${g.gameId}`}
                              aria-label={t('career.lastRow', {place: ordinal(g.place), players: g.players, exact: percent(exact) ?? 0, score: g.score})}>
                            <b>{g.won ? '🏆 ' : ''}{ordinal(g.place)}</b>
                            <span>{pct(exact)} {t('career.exact').toLowerCase()}</span>
                            <b className={'cNum'}>{g.score}</b>
                        </Link>
                    )
                })}
            </Box>
        </>
    )
}

// ---------------------------------------------------------------- Calls

const CallsTab = ({career}: { career: Career }) => {
    const {byCall, bySize, dealing, notDealing, misses} = career.calls
    const rounds = misses.fewer + misses.exact + misses.more
    const share = (n: number) => rounds === 0 ? 0 : n / rounds * 100
    const legend = [['career.fewer', misses.fewer, 'var(--accent-2-fill)'], ['career.exactWord', misses.exact, 'var(--accent-fill)'], ['career.more', misses.more, 'var(--loss-fill)']] as const
    return (
        <>
            <Box title={t('career.byCall')} hint={t('career.byCallHint')}>
                {byCall.map(row => (
                    <Line key={row.call} tally={row} count={row.count}
                          label={t(row.plus ? 'career.callPlus' : 'career.callN', {k: row.call})}/>
                ))}
            </Box>
            <Box title={t('career.bySize')} hint={t('career.sizeHint')}>
                {bySize.map(row => (
                    <Line key={row.from} tally={row} label={row.to === null ? t('career.sizePlus', {from: row.from}) : t('career.sizeRange', {from: row.from, to: row.to})}/>
                ))}
            </Box>
            <Box title={t('career.dealer')} hint={t('career.dealerHint')}>
                <Line label={t('career.dealing')} tally={dealing}/>
                <Line label={t('career.notDealing')} tally={notDealing}/>
            </Box>
            <Box title={t('career.misses')}>
                <div className={'cStack'} role={'img'} aria-label={t('career.missesAria', {count: rounds, fewer: Math.round(share(misses.fewer)), exact: Math.round(share(misses.exact)), more: Math.round(share(misses.more))})}>
                    {legend.map(([key, n, color]) => n > 0 && <i key={key} style={{width: `${share(n)}%`, background: color}}/>)}
                </div>
                <div className={'cLegend'} aria-hidden>{legend.map(([key, n, color]) => <span key={key}><b style={{color}}>■</b> {t(key)} {Math.round(share(n))}%</span>)}</div>
            </Box>
        </>
    )
}

// ---------------------------------------------------------------- Rivals

const RivalsTab = ({career}: { career: Career }) => {
    const {list, nemesis, easiest} = career.rivals
    if (list.length === 0) return <div className={'card cBox cNote'}>{t('career.noRivals')}</div>
    return (
        <>
            <div className={'cPair'}>
                {([['career.nemesis', nemesis], ['career.easiest', easiest]] as const).map(([key, r]) => r && (
                    <Link key={key} className={'card cRival'} to={`/players/${r.playerId}`}>
                        <span className={'cNote'}>{t(key)}</span>
                        <SeatAvatar name={displayName(r.name)} seat={r.playerId}/>
                        <b>{displayName(r.name)}</b>
                        <span className={'cNote'}>{t('career.ahead', {ahead: r.ahead, games: r.games})}</span>
                    </Link>
                ))}
            </div>
            <Box title={t('career.h2h')}>
                {list.map(r => (
                    <Link key={r.playerId} className={'cH2h'} to={`/players/${r.playerId}`}
                          aria-label={t('career.h2hRow', {name: displayName(r.name), ahead: r.ahead, games: r.games, behind: r.behind, tied: r.tied})}>
                        <SeatAvatar name={displayName(r.name)} seat={r.playerId}/>
                        <span className={'hubName'}>{displayName(r.name)}</span>
                        <span className={'hubMeter'} aria-hidden><i style={{width: `${r.ahead / r.games * 100}%`}}/></span>
                        <b>{r.ahead}–{r.behind}{r.tied > 0 && <small> · {t('career.tied', {count: r.tied})}</small>}</b>
                    </Link>
                ))}
                <div className={'cNote'}>{t('career.h2hNote')}</div>
            </Box>
        </>
    )
}

// ---------------------------------------------------------------- Records

const RecordsTab = ({career, index, names, styles, games, playerId}: { career: Career, index: number, names: string[], styles: Career['records']['style'][], games: GameRows[], playerId: number }) => {
    const {best, worst, winStreak, exactRun} = career.records
    const game = (label: string, pick: { gameId: number, score: number } | null) => (
        <div className={'cRec'}><span>{label}</span>
            {pick ? <Link to={`/history/${pick.gameId}`} aria-label={`${label}: ${t('unit.points', {count: pick.score})}. ${t('career.openGame', {id: pick.gameId})}`}>{t('unit.points', {count: pick.score})} ›</Link> : <b>–</b>}</div>
    )
    return (
        <>
            <Box title={t('career.records')}>
                {game(t('career.bestGame'), best)}
                {career.games.length > 1 ? game(t('career.worstGame'), worst) : null}
                <div className={'cRec'}><span>{t('career.winStreak')}</span><b>{t('unit.games', {count: winStreak})}</b></div>
                <div className={'cRec'}><span>{t('career.exactRun')}</span><b>{t('unit.rounds', {count: exactRun})}</b></div>
            </Box>
            <MedalsArea games={games} playerId={playerId} title={t('career.medals')}/>
            <div className={'cStyle'}>
                <PlayingStyle names={names} playerRounds={names.map(() => [])} selected={index} styles={styles}/>
                <div className={'cNote'}>{t('career.styleHint')}</div>
            </div>
        </>
    )
}

// ---------------------------------------------------------------- the page

/** Picks a tab with the arrow keys, Home and End, as a tab list does. */
const arrowKeys = (count: number, current: number, set: (i: number) => void) => (e: React.KeyboardEvent) => {
    const next = e.key === 'ArrowRight' ? (current + 1) % count : e.key === 'ArrowLeft' ? (current + count - 1) % count
        : e.key === 'Home' ? 0 : e.key === 'End' ? count - 1 : -1
    if (next >= 0) { e.preventDefault(); set(next) }
}

/** A player's whole career from every finished game: the picker, six totals and four tabs. It is the one player page:
 *  it also carries Anonymise and Delete. */
export const PlayerCareer = () => {
    useT()
    const {playerId: param} = useParams()
    const id = param !== undefined && /^[1-9]\d{0,9}$/.test(param) ? Number(param) : null
    const navigate = useNavigate()
    const location = useLocation()
    const {state, reload: reloadGames} = useCareerGames()
    const [player, setPlayer] = useState<PlayerSummary | 'loading' | 'error' | 'missing'>('loading')
    const [tab, setTab] = useState<Tab>('form')
    const [sheet, setSheet] = useState<null | 'anonymise' | 'delete'>(null)
    const tabRefs = useRef<(HTMLButtonElement | null)[]>([])

    const loadPlayer = useCallback(() => {
        if (id === null) return setPlayer('missing')
        setPlayer('loading')
        getPlayerSummary(id).then(setPlayer, e => setPlayer(problemOf(e) === 'missing' ? 'missing' : 'error'))
    }, [id])
    useEffect(loadPlayer, [loadPlayer])

    const games = state.status === 'ready' ? state.games : null
    const career = useMemo(() => games && id !== null ? careerOf(id, games) : null, [games, id])
    const people = useMemo(() => games ? knownPlayers(games).filter(p => p.finished > 0) : [], [games])
    // playing style of every player over all their games (the Records tab compares with the table average)
    const styles = useMemo(() => games ? people.map(p => careerOf(p.id, games).records.style) : [], [games, people])

    const hold = useMinLoop(player === 'loading' || state.status === 'loading')
    const back = () => location.key === 'default' ? navigate('/statistics') : navigate(-1)
    if (player === 'missing') {
        return (
            <main className={'scr hist'}><HistoryBar title={t('allTime.title')} back={back}/>
                <div className={'hEmpty'}><b>{t('player.none')}</b>{t('player.noneText')}
                    <Link className={'btn pri'} to={'/players'}><span>{t('player.all')}</span></Link></div></main>
        )
    }
    if (hold || typeof player === 'string' || state.status !== 'ready' || !career) {
        const failed = player === 'error' || state.status === 'error'
        return <main className={'scr hist'}><HistoryBar title={t('allTime.title')} back={back}/>
            <LoadState state={failed && !hold ? 'error' : 'loading'} retry={() => { loadPlayer(); reloadGames() }} what={'player'}/></main>
    }

    const p = player
    const name = displayName(p.name)
    const {totals} = career
    const tiles: [string, string][] = [
        [t('career.games'), String(totals.games)], [t('career.wins'), String(totals.wins)], [t('career.winRate'), pct(totals.winRate)],
        [t('career.average'), totals.average === null ? '–' : formatNumber(totals.average)], [t('career.exact'), pct(totals.exact)], [t('career.best'), dash(totals.best)],
    ]
    const index = Math.max(0, people.findIndex(x => x.id === p.id))
    const tabIndex = TABS.findIndex(x => x.id === tab)
    const chooseTab = (i: number) => { setTab(TABS[i].id); tabRefs.current[i]?.focus() }
    const onKeys = arrowKeys(TABS.length, tabIndex, chooseTab)

    return (
        <main className={'scr hist hub'}>
            <HistoryBar title={name} sub={p.anonymised ? t('player.anonSub') : `${t('career.sub')}`} back={back}/>
            <div className={'scroll'}>
                {people.length > 0 && (
                    <div className={'cPick'} role={'group'} aria-label={t('stats.choose')}>
                        {people.map(x => (
                            <button key={x.id} type={'button'} aria-pressed={x.id === p.id} onClick={() => x.id !== p.id && navigate(`/players/${x.id}`, {replace: true})}>
                                <SeatAvatar name={displayName(x.name)} seat={x.id}/><span>{displayName(x.name)}</span>
                            </button>
                        ))}
                    </div>
                )}
                <div className={'cTiles'}>{tiles.map(([label, value]) => <div key={label}><b>{value}</b>{label}</div>)}</div>
                {totals.games === 0 ? (
                    <div className={'card hubPanel hubEmpty'}><b>{t('career.noGames')}</b>{t('career.noGamesText')}</div>
                ) : (
                    <>
                        <div className={'cTabs'} role={'tablist'} aria-label={t('career.tabs')} onKeyDown={onKeys}>
                            {TABS.map((x, i) => (
                                <button key={x.id} ref={el => { tabRefs.current[i] = el }} type={'button'} role={'tab'} id={`ctab-${x.id}`} aria-selected={tab === x.id}
                                        aria-controls={'cpanel'} tabIndex={tab === x.id ? 0 : -1} onClick={() => setTab(x.id)}>{t(x.label)}</button>
                            ))}
                        </div>
                        <div id={'cpanel'} role={'tabpanel'} aria-labelledby={`ctab-${tab}`} className={'cPanel'}>
                            {tab === 'form' && <FormTab career={career}/>}
                            {tab === 'calls' && <CallsTab career={career}/>}
                            {tab === 'rivals' && <RivalsTab career={career}/>}
                            {tab === 'records' && <RecordsTab career={career} index={index} names={people.map(x => displayName(x.name))} styles={styles} games={games!} playerId={id!}/>}
                        </div>
                    </>
                )}
                <div className={'duo cManage'}>
                    {!p.anonymised && <button className={'btn sec'} onClick={() => setSheet('anonymise')}>{t('sheet.anonymise')}</button>}
                    <button className={'btn sec redText'} onClick={() => setSheet('delete')}>{t('sheet.deletePlayer')}</button>
                </div>
            </div>
            {sheet === 'anonymise' && <AnonymiseSheet player={p} onClose={() => setSheet(null)} onDone={() => { setSheet(null); loadPlayer(); reloadGames() }}/>}
            {sheet === 'delete' && <DeletePlayerSheets player={p} onClose={() => setSheet(null)} onAnonymise={() => setSheet('anonymise')}
                                                       onDeleted={() => navigate('/players', {replace: true})}/>}
        </main>
    )
}

