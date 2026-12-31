import {Box, chakra, Flex, Text} from "@chakra-ui/react";
import React, {useEffect, useState} from "react";
import {calledWonMatrix, chunk, RateRow, roundsWhere, RoundResult} from "../../../../Utils/gameStats";
import {signed} from "../../statsCopy";
import {colorOf, onColor} from "./playerColors";
import "../../stats.css";

// Small, dependency-free SVG/CSS charts. They scale with their container, so they stay readable from 320px phones
// up to desktop and never force a sideways page scroll.

const HEAD_FONT = '"Lucida Console", "Courier New", monospace'
const MUTED = 'var(--muted-2)'
const TEAL = 'var(--accent)'

export const Avatar = ({player, name, size = 34}: { player: number, name: string, size?: number }) => (
    <Flex aria-hidden w={`${size}px`} h={`${size}px`} flexShrink={0} borderRadius={'full'} align={'center'}
          justify={'center'} bg={colorOf(player)} color={onColor(player)} fontFamily={HEAD_FONT} fontWeight={'bold'}
          fontSize={`${Math.round(size * 0.42)}px`}>
        {(Array.from(name.trim())[0] ?? '?').toUpperCase()}
    </Flex>
)

/** Horizontal bars, one per row: bar length is the success rate, the text shows hits/attempts. */
export const RateBars = ({rows, label}: { rows: RateRow[], label: (key: number) => string }) => (
    <Flex direction={'column'} gap={'9px'}>
        {rows.map((row, i) => (
            <Flex key={row.key} align={'center'} gap={3} fontSize={'sm'} role={'img'}
                  aria-label={`${label(row.key)}: ${row.hits} of ${row.count} exact`}>
                <Text as={'b'} w={'4.2rem'} flexShrink={0} fontFamily={HEAD_FONT} aria-hidden>{label(row.key)}</Text>
                <Box flex={1} minW={0} h={'14px'} bg={'var(--surface-2)'} borderRadius={'7px'} overflow={'hidden'} aria-hidden>
                    <Box className={'stats-grow'} h={'100%'} w={`${Math.max(Math.round(row.rate * 100), 3)}%`}
                         borderRadius={'7px'} bgGradient={'linear(to-r, var(--accent-fill), var(--mint))'}
                         style={{animationDelay: `${i * 70}ms`}}/>
                </Box>
                <Text w={'5.6rem'} flexShrink={0} textAlign={'right'} color={MUTED} aria-hidden>
                    {`${row.hits}/${row.count} \u00B7 ${Math.round(row.rate * 100)}%`}
                </Text>
            </Flex>
        ))}
    </Flex>
)

/** A ring filled to `value` (0-1) with the percentage in the middle. */
export const AccuracyRing = ({value, caption}: { value: number, caption: string }) => {
    const C = 2 * Math.PI * 42
    const [shown, setShown] = useState(0)
    useEffect(() => {
        const id = requestAnimationFrame(() => setShown(value)) // fill after mount so it animates
        return () => cancelAnimationFrame(id)
    }, [value])
    return (
        <Box className={'stats-ring'} position={'relative'} w={'96px'} h={'96px'} flexShrink={0} role={'img'}
             aria-label={`${Math.round(value * 100)}% ${caption}`}>
            <svg viewBox={'0 0 100 100'} width={'100%'} height={'100%'} style={{transform: 'rotate(-90deg)'}}>
                <circle cx={50} cy={50} r={42} fill={'none'} stroke={'var(--surface-2)'} strokeWidth={10}/>
                <circle className={'fg'} cx={50} cy={50} r={42} fill={'none'} stroke={TEAL} strokeWidth={10}
                        strokeLinecap={'round'} strokeDasharray={C} strokeDashoffset={C * (1 - shown)}/>
            </svg>
            <Flex position={'absolute'} inset={0} align={'center'} justify={'center'} textAlign={'center'}
                  fontFamily={HEAD_FONT} fontSize={'21px'} fontWeight={'bold'} color={TEAL} lineHeight={1}>
                <span>{`${Math.round(value * 100)}%`}<Text as={'small'} display={'block'} fontSize={'11px'} mt={'2px'}
                                                            color={MUTED} fontFamily={'body'} fontWeight={500}>{caption}</Text></span>
            </Flex>
        </Box>
    )
}

/** A bar from "calls too low" to "calls too high" with a pin at the average gap (clamped to one trick either way). */
export const TendencyGauge = ({gap}: { gap: number }) => {
    const [pos, setPos] = useState(50)
    const target = 50 + Math.max(-1, Math.min(1, gap)) * 40
    useEffect(() => {
        const id = requestAnimationFrame(() => setPos(target))
        return () => cancelAnimationFrame(id)
    }, [target])
    return (
        <Box role={'img'} aria-label={`Average gap between calls and tricks won: ${signed(gap)} tricks per round`}>
            <Box position={'relative'} h={'12px'} borderRadius={'7px'} mx={'6px'} mt={'26px'} mb={'6px'}
                 bgGradient={'linear(to-r, var(--bar-start), var(--surface-2) 50%, var(--bar-end))'}>
                <Box position={'absolute'} left={'50%'} top={'-4px'} bottom={'-4px'} w={'2px'} bg={'var(--muted)'} opacity={0.4}/>
                <Box className={'stats-pin'} position={'absolute'} top={'-7px'} w={'26px'} h={'26px'} ml={'-13px'}
                     borderRadius={'full'} bg={'var(--accent-fill)'} border={'4px solid var(--surface)'} boxShadow={'0 4px 10px -3px rgba(0,0,0,.5)'}
                     style={{left: `${pos}%`}}/>
            </Box>
            <Flex justify={'space-between'} fontSize={'xs'} color={MUTED} px={'2px'} aria-hidden>
                <span>calls too low</span><span>spot on</span><span>calls too high</span>
            </Flex>
        </Box>
    )
}

const CELL = 44 // touch target (px); a hand with many different numbers scrolls sideways inside the card

/** Rows = what was called, columns = what was won. The diagonal is every exact call. Tap a square to list its rounds. */
export const CalledWonGrid = ({rounds}: { rounds: RoundResult[] }) => {
    const matrix = calledWonMatrix(rounds)
    const [sel, setSel] = useState<{ i: number, j: number } | null>(null)
    useEffect(() => setSel(null), [rounds])
    const cols = matrix[0]?.length ?? 0
    const peak = Math.max(...matrix.flat(), 1)
    const caption = (() => {
        if (!sel) return <>The amber-edged diagonal is every exact call. Squares <b>right of it</b> are rounds won with more
            tricks than called; <b>left of it</b>, with fewer.</>
        const rs = roundsWhere(rounds, sel.i, sel.j)
        return <>Called <b>{sel.i}</b>, won <b>{sel.j}</b>: <b>{rs.length}</b> time{rs.length === 1 ? '' : 's'}
            {` (round${rs.length === 1 ? '' : 's'} ${rs.join(', ')}). `}
            {sel.i === sel.j ? 'An exact call, +10 bonus.' : sel.i > sel.j ? `${sel.i - sel.j} too high.` : `${sel.j - sel.i} too low.`}</>
    })()
    return (
        <Box>
            <Flex justify={'space-between'} fontSize={'xs'} color={MUTED} aria-hidden>
                <span>{'\u2193 called'}</span><span>{'won \u2192'}</span>
            </Flex>
            <Box overflowX={'auto'} className={'stats-scroller'} tabIndex={cols > 5 ? 0 : undefined}
                 aria-label={'Called versus won grid'} role={'group'}>
                <Box display={'grid'} gap={'3px'} mt={'6px'} minW={'100%'} w={'max-content'}
                     style={{gridTemplateColumns: `16px repeat(${cols}, minmax(${CELL}px, 1fr))`}}>
                    <span/>
                    {(matrix[0] ?? []).map((_, j) => <Text key={`h${j}`} fontSize={'xs'} color={MUTED} textAlign={'center'} alignSelf={'center'}>{j}</Text>)}
                    {matrix.map((row, i) => (
                        <React.Fragment key={i}>
                            <Text fontSize={'xs'} color={MUTED} alignSelf={'center'}>{i}</Text>
                            {row.map((count, j) => {
                                // every square is drawn, like the design: pale tiles for no rounds, an amber edge on the diagonal
                                if (count === 0) return (
                                    <Box key={j} aria-hidden data-testid={i === j ? 'empty-diagonal' : 'empty-square'} minH={`${CELL}px`} borderRadius={'8px'} bg={'var(--surface-2)'}
                                         boxShadow={i === j ? 'inset 0 0 0 2px var(--amber)' : undefined}/>
                                )
                                const strong = count / peak >= 0.5
                                const bg = i === j ? (strong ? 'var(--accent-fill)' : 'var(--accent-fill-weak)') : (strong ? 'var(--accent-2-fill)' : 'var(--accent-2-fill-weak)')
                                return (
                                    <chakra.button key={j} type={'button'} minH={`${CELL}px`} borderRadius={'8px'}
                                                   color={'var(--on-fill)'} fontSize={'sm'} fontWeight={'bold'} bg={bg}
                                                   boxShadow={i === j ? 'inset 0 0 0 2px var(--ring-warn)' : undefined}
                                                   outline={sel?.i === i && sel?.j === j ? '3px solid var(--text)' : undefined}
                                                   outlineOffset={'1px'} aria-pressed={sel?.i === i && sel?.j === j}
                                                   aria-label={`Called ${i}, won ${j}, ${count} time${count === 1 ? '' : 's'}`}
                                                   onClick={() => setSel({i, j})}
                                                   _focusVisible={{outline: '3px solid var(--accent-2)', outlineOffset: '2px'}}>
                                        {count}
                                    </chakra.button>
                                )
                            })}
                        </React.Fragment>
                    ))}
                </Box>
            </Box>
            <Text minH={'42px'} mt={3} fontSize={'sm'} color={MUTED} aria-live={'polite'}>{caption}</Text>
        </Box>
    )
}

export const DOTS_PER_ROW = 13

/** A dot per round per player, filled when the call was exact. Long games wrap into blocks of 13 rounds. */
export const ExactCallDots = ({names, roundNumbers, hits}: { names: string[], roundNumbers: number[], hits: boolean[][] }) => (
    <Flex direction={'column'} gap={4} role={'img'}
          aria-label={names.map((name, p) => `${name}: exact calls in ${roundNumbers.filter((_, i) => hits[p][i]).join(', ') || 'no rounds'}`).join('. ')}>
        {chunk(roundNumbers.map((_, i) => i), DOTS_PER_ROW).map((block, b) => (
            <Box key={b} display={'grid'} gap={'4px 3px'} alignItems={'center'}
                 style={{gridTemplateColumns: `28px repeat(${DOTS_PER_ROW}, minmax(0, 1fr))`}}>
                <span/>
                {block.map(i => <Text key={i} fontSize={'11px'} color={MUTED} textAlign={'center'}>{roundNumbers[i]}</Text>)}
                {block.length < DOTS_PER_ROW && <span style={{gridColumn: `span ${DOTS_PER_ROW - block.length}`}}/>}
                {names.map((name, p) => (
                    <React.Fragment key={p}>
                        <Avatar player={p} name={name} size={22}/>
                        {block.map((i, k) => (
                            <Box key={i} justifySelf={'center'} w={'100%'} maxW={'20px'} sx={{aspectRatio: '1'}}
                                 borderRadius={'full'} border={'2px solid'} borderColor={hits[p][i] ? 'transparent' : 'var(--line)'}
                                 className={hits[p][i] ? 'stats-pop' : undefined}
                                 style={hits[p][i] ? {background: colorOf(p), animationDelay: `${k * 30 + p * 60}ms`} : undefined}/>
                        ))}
                        {block.length < DOTS_PER_ROW && <span style={{gridColumn: `span ${DOTS_PER_ROW - block.length}`}}/>}
                    </React.Fragment>
                ))}
            </Box>
        ))}
    </Flex>
)
