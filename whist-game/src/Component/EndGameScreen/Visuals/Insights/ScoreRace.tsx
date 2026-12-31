import {Box, chakra, Flex, Text, VisuallyHidden} from "@chakra-ui/react";
import * as d3 from "d3";
import React, {useLayoutEffect, useRef, useState} from "react";
import {Race} from "../../../../Utils/gameStats";
import {colorOf} from "./playerColors";
import {t} from "../../../../i18n";
import "../../stats.css";

interface ScoreRaceProps {
    names: string[]
    race: Race
    changes: { index: number, player: number }[] // where the lead changed hands (ringed on the chart)
}

const W = 340, H = 200, LEFT = 34, RIGHT = 10, TOP = 10, BOTTOM = 24

/** Running total of every player. Press or drag across it (mouse, touch or arrow keys) for each player's total. */
export const ScoreRace = ({names, race, changes}: ScoreRaceProps) => {
    const rounds = race.rounds.length
    const [active, setActive] = useState<number | null>(null) // index into race.totals: 1 = after the first round
    const [highlight, setHighlight] = useState<number | null>(null)
    const svgRef = useRef<SVGSVGElement>(null)
    const boxRef = useRef<HTMLDivElement>(null)
    const tipRef = useRef<HTMLDivElement>(null)

    const yScale = d3.scaleLinear().domain([0, Math.max(...race.totals.flat(), 1)]).nice(4).range([H - BOTTOM, TOP])
    const x = (i: number) => LEFT + ((W - LEFT - RIGHT) * i) / Math.max(rounds, 1)
    const line = d3.line<number[]>().x((_, i) => x(i)).y(d => yScale(d[0]))
    const xStep = Math.max(1, Math.ceil(rounds / 7))

    const scrub = (e: React.PointerEvent) => {
        if (!svgRef.current || rounds === 0) return
        const box = svgRef.current.getBoundingClientRect()
        const px = ((e.clientX - box.left) / box.width) * W
        setActive(Math.max(1, Math.min(rounds, Math.round(((px - LEFT) / (W - LEFT - RIGHT)) * rounds))))
    }
    const onKey = (e: React.KeyboardEvent) => {
        if (e.key === 'Escape') return setActive(null)
        const delta = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
        if (!delta) return
        e.preventDefault()
        setActive(a => Math.max(1, Math.min(rounds, (a ?? (delta > 0 ? 0 : rounds + 1)) + delta)))
    }

    const order = active === null ? [] : names.map((_, p) => p).sort((a, b) => race.totals[active][b] - race.totals[active][a] || a - b)
    const cards = active === null ? undefined : race.cards[active - 1]
    // centre the tooltip on the chosen round but keep it inside the chart's box, whatever its width
    useLayoutEffect(() => {
        const box = boxRef.current, tip = tipRef.current
        if (active === null || !box || !tip) return
        const wanted = (x(active) / W) * box.clientWidth - tip.offsetWidth / 2
        tip.style.left = `${Math.max(0, Math.min(box.clientWidth - tip.offsetWidth, wanted))}px`
    }) // eslint-disable-line react-hooks/exhaustive-deps
    const summary = active === null ? '' :
        t('race.summary', {round: race.rounds[active - 1], list: order.map(p => `${names[p]} ${race.totals[active][p]}`).join(', ')})

    return (
        <Box>
            <Box ref={boxRef} className={'stats-race'} position={'relative'} tabIndex={0} role={'group'}
                 aria-label={t('race.aria', {totals: names.map((n, p) => `${n} ${race.totals[rounds][p]}`).join(', ')})}
                 onPointerDown={scrub}
                 onPointerMove={scrub}
                 onPointerLeave={e => e.pointerType === 'mouse' && setActive(null)} // a finger stays on the last round it touched
                 onKeyDown={onKey} onBlur={() => setActive(null)}
                 borderRadius={'md'} _focusVisible={{outline: '3px solid var(--accent-2)', outlineOffset: '2px'}}>
                <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} width={'100%'} aria-hidden>
                    {yScale.ticks(4).map(v => (
                        <g key={v}>
                            <line x1={LEFT} x2={W - RIGHT} y1={yScale(v)} y2={yScale(v)} stroke={'var(--line)'}/>
                            <text x={LEFT - 6} y={yScale(v) + 4} textAnchor={'end'} fontSize={13} fill={'var(--muted-2)'}>{v}</text>
                        </g>
                    ))}
                    {race.rounds.map((n, i) => (i + 1) % xStep === 0 &&
                        <text key={n} x={x(i + 1)} y={H - 6} textAnchor={'middle'} fontSize={13} fill={'var(--muted-2)'}>{n}</text>)}
                    {names.map((_, p) => (
                        <path key={p} pathLength={1} d={line(race.totals.map(row => [row[p]])) ?? ''} stroke={colorOf(p)}
                              className={`line${highlight !== null ? (highlight === p ? ' hi' : ' dim') : ''}`}
                              style={{animationDelay: `${p * 120}ms`}}/>
                    ))}
                    {changes.map(c => (
                        <circle key={`${c.index}-${c.player}`} cx={x(c.index)} cy={yScale(race.totals[c.index][c.player])}
                                r={6} fill={'var(--surface)'} stroke={colorOf(c.player)} strokeWidth={3}/>
                    ))}
                    {active !== null && <line x1={x(active)} x2={x(active)} y1={TOP} y2={H - BOTTOM} stroke={'var(--text)'}
                                              strokeWidth={1.5} strokeDasharray={'3 3'}/>}
                </svg>
                {active !== null && (
                    <Box ref={tipRef} position={'absolute'} top={'-6px'} left={0} pointerEvents={'none'} zIndex={3} bg={'var(--pop)'} color={'var(--on-pop)'}
                         borderRadius={'12px'} px={'10px'} py={'8px'} fontSize={'12px'} minW={'112px'} maxW={'11rem'}
                         boxShadow={'0 10px 20px -8px rgba(0,0,0,.5)'}
                         >
                        <Text as={'b'} display={'block'} mb={'3px'} whiteSpace={'nowrap'} fontFamily={'"Lucida Console", "Courier New", monospace'}>
                            {cards !== undefined ? t('race.tipCards', {round: race.rounds[active - 1], cards: t('unit.cards', {count: cards})}) : t('race.tip', {round: race.rounds[active - 1]})}
                        </Text>
                        {order.map(p => (
                            <Flex key={p} justify={'space-between'} gap={3}>
                                <Flex align={'center'} minW={0}>
                                    <Box w={'8px'} h={'8px'} borderRadius={'full'} mr={'6px'} flexShrink={0} bg={colorOf(p)}
                                         border={'1px solid rgba(255,255,255,.6)'}/>
                                    <Text noOfLines={1}>{names[p]}</Text>
                                </Flex>
                                <span style={{whiteSpace: 'nowrap'}}>{race.totals[active][p]} <small style={{opacity: 0.7}}>{`+${race.pts[active - 1][p]}`}</small></span>
                            </Flex>
                        ))}
                    </Box>
                )}
            </Box>
            <VisuallyHidden aria-live={'polite'}>{summary}</VisuallyHidden>
            <Flex wrap={'wrap'} gap={'6px'} mt={2}>
                {names.map((name, p) => (
                    <chakra.button key={p} type={'button'} display={'flex'} alignItems={'center'} gap={'6px'} minH={'44px'}
                                   maxW={'100%'} px={'12px'} borderRadius={'full'} bg={highlight === p ? 'var(--surface-2)' : 'var(--surface)'}
                                   border={'1.5px solid'} borderColor={highlight === p ? 'var(--text)' : 'var(--line)'}
                                   fontSize={'13px'} fontWeight={600} aria-pressed={highlight === p}
                                   onClick={() => setHighlight(h => h === p ? null : p)}
                                   _focusVisible={{outline: '3px solid var(--accent-2)', outlineOffset: '2px'}}>
                        <Box w={'12px'} h={'12px'} borderRadius={'full'} flexShrink={0} bg={colorOf(p)}/>
                        <Text noOfLines={1} minW={0}>{name}</Text>
                    </chakra.button>
                ))}
            </Flex>
        </Box>
    )
}
