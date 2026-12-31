import {Box, Flex, Heading, Text} from "@chakra-ui/react";
import React, {useMemo} from "react";
import {buildAwards, buildRace, exactCallGrid, leadChanges, rankPlayers, summarize} from "../../Utils/gameStats";
import {AWARD_COPY, winnerLabel} from "./statsCopy";
import {t} from "../../i18n";
import {Avatar, ExactCallDots} from "./Visuals/Insights/Charts";
import {colorOf} from "./Visuals/Insights/playerColors";
import {ScoreRace} from "./Visuals/Insights/ScoreRace";
import {RoundResult} from "../../Utils/gameStats";
import "./stats.css";

export const Section = ({title, hint, level = 'h2', children}: { title: string, hint?: string, level?: 'h2' | 'h3', children: React.ReactNode }) => (
    <Box as={'section'}>
        <Heading as={level} fontFamily={'"Lucida Console", "Courier New", monospace'} fontSize={'14px'} mt={5} mb={2}>
            {title}{hint && <Text as={'small'} fontFamily={'body'} fontWeight={400} color={'var(--muted-2)'} fontSize={'12px'} ml={2}>{hint}</Text>}
        </Heading>
        {children}
    </Box>
)

export const Card = ({children, ...rest}: { children: React.ReactNode } & React.ComponentProps<typeof Box>) => (
    <Box bg={'var(--surface)'} border={'1.5px solid'} borderColor={'var(--line)'} borderRadius={'18px'} p={'14px'} minW={0} {...rest}>{children}</Box>
)

/** "The game" tab: standings, score race, awards and every exact call. */
export const GameTab = ({names, playerRounds}: { names: string[], playerRounds: RoundResult[][] }) => {
    const model = useMemo(() => {
        const summaries = playerRounds.map(summarize)
        const race = buildRace(playerRounds)
        return {
            summaries, race, changes: leadChanges(race), awards: buildAwards(summaries),
            hits: exactCallGrid(playerRounds, race), ...rankPlayers(summaries.map(s => s.total)),
        }
    }, [playerRounds])
    const {summaries, race, changes, awards, hits, order, ranks} = model
    const top = Math.max(...summaries.map(s => s.total), 1)

    return (
        <Box className={'stats-fade'}>
            <Section title={t('stats.final')} hint={t('stats.after', {count: race.rounds.length})}>
                <Card as={'ol'} listStyleType={'none'} display={'flex'} flexDirection={'column'} gap={'8px'}>
                    {order.map((p, i) => (
                        <Box as={'li'} key={p} display={'grid'} gap={'10px'} alignItems={'center'}
                             gridTemplateColumns={'22px 34px minmax(0, 1fr) auto'}>
                            <Text fontFamily={'"Lucida Console", monospace'} fontWeight={'bold'} color={'var(--muted-2)'}
                                  aria-label={t('stats.rank', {rank: ranks[p]})}>{ranks[p]}</Text>
                            <Avatar player={p} name={names[p]}/>
                            <Box minW={0}>
                                <Flex align={'baseline'} gap={2} minW={0}>
                                    <Text fontWeight={'bold'} fontSize={'sm'} noOfLines={2} wordBreak={'break-word'}>{names[p]}</Text>
                                    <Text fontSize={'xs'} color={'var(--muted-2)'} whiteSpace={'nowrap'} flexShrink={0}>
                                        {t('stats.exactPct', {pct: Math.round(summaries[p].accuracy * 100)})}</Text>
                                </Flex>
                                <Box h={'10px'} borderRadius={'6px'} bg={'var(--surface-2)'} overflow={'hidden'} mt={'4px'} aria-hidden>
                                    <Box className={'stats-grow'} h={'100%'} borderRadius={'6px'} bg={colorOf(p)}
                                         style={{width: `${(summaries[p].total / top) * 100}%`, animationDelay: `${i * 90}ms`}}/>
                                </Box>
                            </Box>
                            <Text as={'b'} fontFamily={'"Lucida Console", monospace'} fontSize={'18px'} color={'var(--accent)'}>
                                {summaries[p].total}</Text>
                        </Box>
                    ))}
                </Card>
            </Section>

            <Section title={t('stats.race')} hint={t('stats.raceHint')}>
                <Card><ScoreRace names={names} race={race} changes={changes}/></Card>
            </Section>

            {awards.length > 0 && (
                <Section title={t('stats.awards')} hint={t('stats.swipe')}>
                    <Flex className={'stats-scroller'} gap={'10px'} overflowX={'auto'} mx={-4} px={4} pt={'2px'} pb={'10px'}
                          sx={{scrollSnapType: 'x mandatory'}} tabIndex={0} role={'list'} aria-label={t('stats.awards')}>
                        {awards.map((a, i) => {
                            const copy = AWARD_COPY[a.id]
                            return (
                                <Flex key={a.id} role={'listitem'} className={'stats-pop'} direction={'column'} flex={'0 0 150px'}
                                      minH={'150px'} p={'14px'} borderRadius={'20px'} color={'var(--on-fill)'} position={'relative'}
                                      overflow={'hidden'} sx={{scrollSnapAlign: 'start'}}
                                      style={{background: copy.gradient, animationDelay: `${i * 70}ms`}}>
                                    {copy.icon && <Text fontSize={'30px'} lineHeight={1} aria-hidden>{copy.icon}</Text>}
                                    <Text as={'h3'} fontWeight={'bold'} fontSize={'15px'} mt={'10px'} mb={'2px'}>{copy.title}</Text>
                                    <Text fontSize={'13px'} lineHeight={1.3} opacity={0.95}>{copy.detail(a)}</Text>
                                    <Flex mt={'auto'} pt={'10px'} align={'center'} gap={2} fontWeight={'bold'} fontSize={'14px'}>
                                        <Box borderRadius={'full'} border={'2px solid rgba(255,255,255,.7)'} lineHeight={0}>
                                            <Avatar player={a.winners[0]} name={names[a.winners[0]]} size={26}/></Box>
                                        <Text noOfLines={2} minW={0}>{winnerLabel(names, a.winners)}</Text>
                                    </Flex>
                                </Flex>
                            )
                        })}
                    </Flex>
                </Section>
            )}

            <Section title={t('stats.exactCalls')} hint={t('stats.exactHint')}>
                <Card><ExactCallDots names={names} roundNumbers={race.rounds} hits={hits}/></Card>
            </Section>
        </Box>
    )
}
