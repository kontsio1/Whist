import {Box, Center, Heading, SimpleGrid, Spinner, Text} from "@chakra-ui/react";
import React, {useEffect, useMemo, useState} from "react";
import api from "../../api";
import {user} from "../../Constants";
import {
    bestAndWorst, buildRounds, callBias, callBreakdown, cumulativeScores, currentStreak, DealerRow, hitRateByHandSize,
    HAND_SIZES, longestStreak, RoundRow
} from "../../Utils/gameStats";
import {BiasBar, CumulativeLine, RateBars, RoundScoreBars, StreakStrip} from "./Visuals/Insights/Charts";

interface GameData {
    users: user[]
    calls: RoundRow[]
    tricks: RoundRow[]
    dealer: DealerRow[]
}

const Card = ({title, headline, children}: { title: string, headline?: string, children: React.ReactNode }) => (
    <Box bg={'white'} borderRadius={'xl'} boxShadow={'sm'} p={4} minW={0}>
        <Heading as={'h3'} size={'sm'} color={'brand.100'}>{title}</Heading>
        {headline && <Text fontSize={'lg'} fontWeight={'semibold'} mb={2}>{headline}</Text>}
        {children}
    </Box>
)

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

export const GameInsights = ({player}: { player: string }) => {
    const [data, setData] = useState<GameData>()
    const [failed, setFailed] = useState(false)

    useEffect(() => {
        let cancelled = false
        // /dealer is optional (it 404s while empty): without it only the hand-size card disappears
        Promise.all([api.get('/users'), api.get('/calls'), api.get('/tricks'), api.get('/dealer').catch(() => ({data: []}))])
            .then(([users, calls, tricks, dealer]) => {
                if (!cancelled) setData({users: users.data, calls: calls.data, tricks: tricks.data, dealer: dealer.data})
            })
            .catch(e => {
                console.log('Could not load game insights', e)
                if (!cancelled) setFailed(true)
            })
        return () => {
            cancelled = true
        }
    }, [])

    const insights = useMemo(() => {
        if (!data) return undefined
        const index = data.users.findIndex(u => u.username === player)
        if (index < 0) return undefined
        const roundsFor = (i: number) => buildRounds(`player${i + 1}`, data.calls, data.tricks, data.dealer)
        const rounds = roundsFor(index)
        return {
            rounds,
            streak: longestStreak(rounds),
            current: currentStreak(rounds),
            calls: callBreakdown(rounds),
            byCards: hitRateByHandSize(rounds),
            bw: bestAndWorst(rounds),
            bias: callBias(rounds),
            series: data.users.map((u, i) => ({name: u.username, points: cumulativeScores(roundsFor(i))})),
        }
    }, [data, player])

    if (failed) return <Text textAlign={'center'}>Round-by-round insights could not be loaded.</Text>
    if (!data) return <Center py={6}><Spinner color={'brand.100'}/></Center>
    if (!insights || insights.rounds.length === 0) {
        return <Text textAlign={'center'}>Insights appear once a round has been played.</Text>
    }
    const {rounds, streak, current, calls, byCards, bw, bias, series} = insights
    const avg = Math.abs(bias.avgDiff).toFixed(2)
    const tendency = bias.avgDiff > 0 ? `${player} calls ${avg} too few tricks per round on average`
        : bias.avgDiff < 0 ? `${player} calls ${avg} too many tricks per round on average` : 'Misses even out on average'

    return (
        <Box>
            <Heading as={'h2'} size={'md'} textAlign={'center'} mb={3}>Round by round</Heading>
            <SimpleGrid columns={{base: 1, md: 2}} spacing={4}>
                <Card title={'Hot streak'}
                      headline={`${plural(streak.length, 'correct call')} in a row at best` +
                          (streak.startRound !== null && streak.length > 1 ? ` (rounds ${streak.startRound}-${streak.endRound})` : '')}>
                    <StreakStrip rounds={rounds} streak={streak}/>
                    <Text fontSize={'sm'} mt={2}>{`Current streak: ${current}. Ringed rounds are the best run.`}</Text>
                </Card>
                <Card title={'Success rate per call'} headline={'How often each call came true'}>
                    <RateBars rows={calls} label={k => plural(k, 'trick')}/>
                </Card>
                {bw && <Card title={'Best and worst rounds'}
                             headline={bw.best.round === bw.worst.round ? `Round ${bw.best.round}: ${bw.best.score} pts`
                                 : `Best: round ${bw.best.round} (${bw.best.score} pts). Worst: round ${bw.worst.round} (${bw.worst.score} pts)`}>
                    <RoundScoreBars rounds={rounds} bestRound={bw.best.round} worstRound={bw.worst.round}/>
                </Card>}
                <Card title={'Ambitious or modest?'} headline={tendency}>
                    <BiasBar bias={bias}/>
                </Card>
                {byCards.length > 0 && <Card title={'Success by hand size'} headline={'Small, medium or big hands?'}>
                    <RateBars rows={byCards} label={k => HAND_SIZES[k].label}/>
                </Card>}
                {series.length > 1 && <Card title={'Score race'} headline={'Total points after each round'}>
                    <CumulativeLine series={series} highlight={player}/>
                </Card>}
            </SimpleGrid>
        </Box>
    )
}
