import {Box, Flex, Text} from "@chakra-ui/react";
import React from "react";
import {Bias, RateRow, RoundResult, Streak} from "../../../../Utils/gameStats";

// Small, dependency-free SVG/CSS charts. They scale with their container (viewBox / percentages),
// so they stay readable from 320px phones up to desktop and never force a sideways scroll.

export const HIT = '#046865'   // brand.100
export const MISS = '#c2410c'
export const NEUTRAL = '#a0aec0'
const SERIES_COLORS = ['#046865', '#694873', '#c2410c', '#2b6cb0', '#b7791f', '#718096']

/** A dot per finished round: filled = correct call, hollow = missed; the longest streak has a ring. */
export const StreakStrip = ({rounds, streak}: { rounds: RoundResult[], streak: Streak }) => (
    <Flex wrap={'wrap'} gap={'6px'} role={'img'}
          aria-label={`${rounds.filter(r => r.hit).length} of ${rounds.length} calls correct. Longest streak ${streak.length}.`}>
        {rounds.map(r => {
            const inStreak = streak.startRound !== null && r.round >= streak.startRound && r.round <= (streak.endRound ?? 0)
            return (
                <Flex key={r.round} title={`Round ${r.round}: called ${r.call}, won ${r.tricks}`}
                      w={'24px'} h={'24px'} borderRadius={'full'} align={'center'} justify={'center'}
                      fontSize={'11px'} fontWeight={'bold'}
                      bg={r.hit ? HIT : 'white'} color={r.hit ? 'white' : MISS}
                      border={'2px solid'} borderColor={r.hit ? HIT : MISS}
                      boxShadow={inStreak ? '0 0 0 3px #f6ad55' : undefined}>
                    {r.hit ? '✓' : '✕'}
                </Flex>
            )
        })}
    </Flex>
)

/** Horizontal bars, one per row: bar length is the success rate, the text shows hits/attempts. */
export const RateBars = ({rows, label}: { rows: RateRow[], label: (key: number) => string }) => (
    <Box>
        {rows.map(row => (
            <Flex key={row.key} align={'center'} gap={2} minH={'30px'} role={'img'}
                  aria-label={`${label(row.key)}: ${row.hits} of ${row.count} correct`}>
                <Text w={'4.5rem'} flexShrink={0} fontSize={'sm'} aria-hidden>{label(row.key)}</Text>
                <Box flex={1} minW={0} h={'14px'} bg={'gray.100'} borderRadius={'full'} overflow={'hidden'}>
                    <Box h={'100%'} w={`${Math.round(row.rate * 100)}%`} bg={HIT} borderRadius={'full'}/>
                </Box>
                <Text w={'5.5rem'} flexShrink={0} fontSize={'sm'} textAlign={'right'}>
                    {`${row.hits}/${row.count} · ${Math.round(row.rate * 100)}%`}
                </Text>
            </Flex>
        ))}
    </Box>
)

/** Points per round as vertical bars; the best round is teal and the worst orange. */
export const RoundScoreBars = ({rounds, bestRound, worstRound}: {
    rounds: RoundResult[], bestRound: number, worstRound: number
}) => {
    const W = 320, H = 160, TOP = 24, BOTTOM = 22
    const max = Math.max(...rounds.map(r => r.score), 1)
    const slot = W / rounds.length
    const barW = Math.min(slot * 0.7, 24)
    const every = slot < 22 ? Math.ceil(22 / slot) : 1
    return (
        <svg viewBox={`0 0 ${W} ${H}`} width={'100%'} role={'img'} aria-label={'Points scored in each round'}>
            {rounds.map((r, i) => {
                const h = Math.max((r.score / max) * (H - TOP - BOTTOM), 1)
                const x = i * slot + (slot - barW) / 2
                const special = r.round === bestRound || r.round === worstRound
                const fill = r.round === bestRound ? HIT : r.round === worstRound ? MISS : NEUTRAL
                return (
                    <g key={r.round}>
                        <rect x={x} y={H - BOTTOM - h} width={barW} height={h} rx={2} fill={fill}>
                            <title>{`Round ${r.round}: ${r.score} points`}</title>
                        </rect>
                        {special && <text x={x + barW / 2} y={H - BOTTOM - h - 4} fontSize={13} fontWeight={'bold'}
                                          textAnchor={'middle'} fill={fill}>{r.score}</text>}
                        {i % every === 0 && <text x={x + barW / 2} y={H - 4} fontSize={13} textAnchor={'middle'}
                                                  fill={'#4a5568'}>{r.round}</text>}
                    </g>
                )
            })}
            <line x1={0} x2={W} y1={H - BOTTOM} y2={H - BOTTOM} stroke={'#cbd5e0'}/>
        </svg>
    )
}

/** One stacked bar: rounds won with fewer tricks than called / exactly as called / more than called. */
export const BiasBar = ({bias}: { bias: Bias }) => {
    const total = bias.over + bias.exact + bias.under
    const parts = [
        {label: 'Too ambitious', hint: 'fewer tricks than called', n: bias.over, color: MISS},
        {label: 'Spot on', hint: 'exact', n: bias.exact, color: HIT},
        {label: 'Too modest', hint: 'more tricks than called', n: bias.under, color: '#b7791f'},
    ]
    return (
        <Box>
            <Flex h={'22px'} borderRadius={'full'} overflow={'hidden'} bg={'gray.100'} role={'img'}
                  aria-label={parts.map(p => `${p.label} ${p.n}`).join(', ')}>
                {parts.map(p => p.n > 0 &&
                    <Flex key={p.label} flex={p.n / total} bg={p.color} color={'white'} fontSize={'xs'}
                          fontWeight={'bold'} align={'center'} justify={'center'}>{p.n}</Flex>)}
            </Flex>
            <Flex mt={2} wrap={'wrap'} columnGap={4} rowGap={1}>
                {parts.map(p => (
                    <Flex key={p.label} align={'center'} gap={1} fontSize={'sm'}>
                        <Box w={'10px'} h={'10px'} borderRadius={'full'} bg={p.color}/>
                        <Text>{`${p.label} (${p.hint})`}</Text>
                    </Flex>
                ))}
            </Flex>
        </Box>
    )
}

export interface Series {
    name: string
    points: { round: number, total: number }[]
}

/** Running score of every player; the selected player is drawn thick. */
export const CumulativeLine = ({series, highlight}: { series: Series[], highlight: string }) => {
    const W = 320, H = 180, L = 36, R = 10, T = 12, B = 24
    const maxRound = Math.max(...series.flatMap(s => s.points.map(p => p.round)), 1)
    const maxTotal = Math.max(...series.flatMap(s => s.points.map(p => p.total)), 1)
    const x = (round: number) => L + (round / maxRound) * (W - L - R)
    const y = (total: number) => H - B - (total / maxTotal) * (H - T - B)
    const color = (i: number) => SERIES_COLORS[i % SERIES_COLORS.length]
    const step = Math.ceil(maxRound / 6)
    return (
        <Box>
            <svg viewBox={`0 0 ${W} ${H}`} width={'100%'} role={'img'} aria-label={'Total score after each round'}>
                {[0, 0.5, 1].map(f => (
                    <g key={f}>
                        <line x1={L} x2={W - R} y1={y(maxTotal * f)} y2={y(maxTotal * f)} stroke={'#e2e8f0'}/>
                        <text x={L - 4} y={y(maxTotal * f) + 4} fontSize={13} textAnchor={'end'} fill={'#4a5568'}>
                            {Math.round(maxTotal * f)}
                        </text>
                    </g>
                ))}
                {Array.from({length: Math.floor(maxRound / step) + 1}, (_, i) => i * step).filter(r => r > 0).map(r => (
                    <text key={r} x={x(r)} y={H - 6} fontSize={13} textAnchor={'middle'} fill={'#4a5568'}>{r}</text>
                ))}
                {series.map((_, i) => i)
                    .sort((a, b) => Number(series[a].name === highlight) - Number(series[b].name === highlight))
                    .map(i => {
                        const s = series[i]
                        const strong = s.name === highlight
                        return <polyline key={s.name} fill={'none'} stroke={color(i)} strokeLinejoin={'round'}
                                         strokeWidth={strong ? 3.5 : 1.5} opacity={strong ? 1 : 0.7}
                                         points={[{round: 0, total: 0}, ...s.points]
                                             .map(p => `${x(p.round)},${y(p.total)}`).join(' ')}/>
                    })}
            </svg>
            <Flex wrap={'wrap'} columnGap={4} rowGap={1}>
                {series.map((s, i) => (
                    <Flex key={s.name} align={'center'} gap={1} fontSize={'sm'}
                          fontWeight={s.name === highlight ? 'bold' : 'normal'}>
                        <Box w={'14px'} h={'4px'} borderRadius={'full'} bg={color(i)}/>
                        <Text>{s.name}</Text>
                    </Flex>
                ))}
            </Flex>
        </Box>
    )
}
