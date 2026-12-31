import {Box, chakra, Flex, Heading, Text} from "@chakra-ui/react";
import React, {useEffect, useMemo, useRef} from "react";
import {ordinal, RoundResult, summarize, rankPlayers} from "../../Utils/gameStats";
import {Card, Section} from "./GameTab";
import {signed, tendencyLabel} from "./statsCopy";
import {t} from "../../i18n";
import {AccuracyRing, Avatar, CalledWonGrid, RateBars, TendencyGauge} from "./Visuals/Insights/Charts";
import {colorOf} from "./Visuals/Insights/playerColors";
import "./stats.css";

interface PlayersTabProps {
    names: string[]
    playerRounds: RoundResult[][]
    selected: number
    onSelect: (player: number) => void
    children?: React.ReactNode // extra cards at the end (the optional "Skill shape")
}

const Tile = ({value, label, delay}: { value: number, label: string, delay: number }) => (
    <Flex className={'stats-pop'} direction={'column'} align={'center'} bg={'var(--surface)'} border={'1.5px solid'}
          borderColor={'var(--line)'} borderRadius={'16px'} px={2} py={'10px'} textAlign={'center'} style={{animationDelay: `${delay}ms`}}>
        <Text as={'b'} fontFamily={'"Lucida Console", monospace'} fontSize={'26px'} lineHeight={1.1} color={'var(--accent-2)'}>{value}</Text>
        <Text fontSize={'12px'} lineHeight={1.2} color={'var(--muted-2)'} mt={'3px'}>{label}</Text>
    </Flex>
)

/** "Players" tab: pick a player, then see their accuracy, streaks, calls and best and worst rounds. */
export const PlayersTab = ({names, playerRounds, selected, onSelect, children}: PlayersTabProps) => {
    const summaries = useMemo(() => playerRounds.map(summarize), [playerRounds])
    const {ranks} = useMemo(() => rankPlayers(summaries.map(s => s.total)), [summaries])
    const rounds = playerRounds[selected]
    const chipsRef = useRef<HTMLDivElement>(null)
    useEffect(() => { // keep the chosen player's chip visible in the sideways-scrolling row
        const row = chipsRef.current
        const chip = row?.children[selected] as HTMLElement | undefined
        if (row && chip && row.scrollTo) row.scrollTo({left: chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2})
    }, [selected])
    const s = summaries[selected]
    const name = names[selected]
    const tied = ranks.filter(r => r === ranks[selected]).length > 1
    const rows = [...s.best.map(r => ({r, worst: false})), ...(s.worst ? [{r: s.worst, worst: true}] : [])]

    return (
        <Box className={'stats-fade'}>
            <Flex ref={chipsRef} className={'stats-scroller'} gap={2} overflowX={'auto'} position={'relative'} py={'2px'} role={'group'} aria-label={t('stats.choose')}>
                {names.map((n, p) => (
                    <chakra.button key={p} type={'button'} display={'flex'} alignItems={'center'} gap={2} flexShrink={0}
                                   minH={'44px'} maxW={'12rem'} pl={'6px'} pr={'14px'} borderRadius={'full'} fontWeight={'bold'}
                                   fontSize={'14px'} border={'2px solid'} aria-pressed={p === selected}
                                   borderColor={p === selected ? 'var(--accent)' : 'var(--line)'} bg={p === selected ? 'var(--sel-bg)' : 'var(--surface)'}
                                   onClick={() => onSelect(p)} _active={{transform: 'scale(.96)'}}
                                   _focusVisible={{outline: '3px solid var(--accent-2)', outlineOffset: '2px'}}>
                        <Avatar player={p} name={n}/>
                        <Text noOfLines={1} minW={0}>{n}</Text>
                    </chakra.button>
                ))}
            </Flex>

            {s.played === 0 ? (
                <Card mt={4} textAlign={'center'}>
                    <Text fontWeight={'bold'}>{name}</Text>
                    <Text color={'var(--muted-2)'}>{t('stats.noneYet')}</Text>
                </Card>
            ) : (
                <>
                    <Flex align={'center'} gap={4} mt={4} key={selected}>
                        <AccuracyRing value={s.accuracy} caption={t('stats.exactCaption')}/>
                        <Box minW={0}>
                            <Heading as={'h2'} fontFamily={'"Lucida Console", "Courier New", monospace'} fontSize={'24px'}
                                     wordBreak={'break-word'} sx={{borderLeft: `6px solid ${colorOf(selected)}`, paddingLeft: '8px'}}>{name}</Heading>
                            <Text fontSize={'sm'} color={'var(--muted-2)'}>{t(tied ? 'stats.placeJoint' : 'stats.place', {place: ordinal(ranks[selected]), points: t('unit.points', {count: s.total})})}</Text>
                            <Text fontSize={'sm'} color={'var(--muted-2)'}>{t('stats.onNose', {hits: s.hits, count: s.played})}</Text>
                        </Box>
                    </Flex>

                    <Box display={'grid'} gridTemplateColumns={'repeat(3, minmax(0, 1fr))'} gap={2} mt={4}>
                        <Tile value={s.longestStreak.length} label={t('stats.longest')} delay={0}/>
                        <Tile value={s.currentStreak} label={t('stats.streakNow')} delay={80}/>
                        <Tile value={s.nearMisses} label={t('stats.missedOne')} delay={160}/>
                    </Box>

                    <Section level={'h3'} title={t('stats.calledWon')} hint={t('stats.tapSquare')}>
                        <Card><CalledWonGrid rounds={rounds}/></Card>
                    </Section>

                    <Section level={'h3'} title={t('stats.byCall')}>
                        <Card><RateBars rows={s.byCall} label={k => t('stats.callN', {k})}/></Card>
                    </Section>

                    <Section level={'h3'} title={t('stats.tendency')}>
                        <Card>
                            <Text as={'b'} fontFamily={'"Lucida Console", monospace'}>{tendencyLabel(name, s.gap)}</Text>
                            <Text as={'span'} color={'var(--muted-2)'} fontSize={'sm'}>{t('stats.tendencyGap', {gap: signed(s.gap)})}</Text>
                            <TendencyGauge gap={s.gap}/>
                        </Card>
                    </Section>

                    <Section level={'h3'} title={t('stats.bestWorst')}>
                        <Card py={'4px'}>
                            {rows.map(({r, worst}, i) => (
                                <Flex key={r.round} align={'center'} gap={3} py={'10px'} borderTop={i ? '1px solid' : undefined} borderColor={'var(--line)'}>
                                    <Text as={'b'} fontFamily={'"Lucida Console", monospace'} color={'var(--accent-2)'} w={'36px'} flexShrink={0}>{t('game.roundShort', {round: r.round})}</Text>
                                    <Box flex={1} minW={0} fontSize={'sm'} lineHeight={1.3}>
                                        <Text>{r.cards !== undefined ? t('stats.roundCards', {title: t(worst ? 'stats.toughest' : 'stats.bestRound'), cards: t('unit.cards', {count: r.cards})}) : t(worst ? 'stats.toughest' : 'stats.bestRound')}</Text>
                                        <Text color={'var(--muted-2)'} fontSize={'xs'}>{t('stats.calledWonLine', {call: r.call, tricks: r.tricks}) + (r.dealt ? t('stats.wasDealer') : '')}</Text>
                                    </Box>
                                    <Text as={'b'} fontFamily={'"Lucida Console", monospace'} fontSize={'20px'}
                                          color={worst ? 'var(--loss)' : 'var(--win)'}>{r.score}</Text>
                                </Flex>
                            ))}
                        </Card>
                    </Section>
                </>
            )}
            {children}
        </Box>
    )
}
