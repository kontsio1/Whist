import {Box, Center, Spinner, Text, Tooltip, useBreakpointValue, VStack} from "@chakra-ui/react";
import {useEffect, useState} from "react";
import {getPlayerStats, PlayerStats} from "../../Utils/gamesApi";
import {calculateAverage} from "../../Utils/calculateAverage";
import {findMaxValue} from "../../Utils/findMaxValue";
import {Radar} from "./Visuals/Radar/Radar";
import {formatNumber, t} from "../../i18n";

const fmt = (x: number) => formatNumber(x, 2)

/** The original radar (accuracy, precision, recall from the server's statistics of the player in this game), kept as an optional card. */
export const SkillShape = ({gameId, playerId}: { gameId: number, playerId: number }) => {
    const [stats, setStats] = useState<PlayerStats>()
    const [failed, setFailed] = useState(false)
    const radarSize = useBreakpointValue({base: 190, sm: 260, md: 300}) ?? 190 // inside a card: 320px phone => ~270px wide

    useEffect(() => {
        let cancelled = false
        setStats(undefined)
        setFailed(false)
        getPlayerStats(gameId, playerId)
            .then(found => { if (cancelled) return; if (found) setStats(found); else setFailed(true) })
            .catch(e => {
                console.log("Could not load the skill shape", e)
                if (!cancelled) setFailed(true)
            })
        return () => {
            cancelled = true
        }
    }, [gameId, playerId])

    if (failed) return <Text color={'var(--muted-2)'}>{t('skill.failed')}</Text>
    if (!stats) return <Center py={6}><Spinner label={t('common.loading')} thickness='4px' speed='0.65s' emptyColor='var(--surface-2)' color='var(--accent)' size='lg'/></Center>

    // the server sends null for call values this player never used
    const orZero = (x: number | null) => x ?? 0
    const radarData = stats.precision.map((p, index) => ({
        precision: orZero(p), accuracy: stats.accuracy, recall: orZero(stats.recall[index]), name: `${index}-Calls`,
    }))
    const bestCall = findMaxValue(stats.F1Score.map(orZero))

    return (
        <Box>
            <VStack spacing={1} fontSize={'sm'}>
                <Tooltip label={t('skill.tipAccuracy')} placement='top' hasArrow>
                    <Text tabIndex={0}>{t('skill.accuracy', {value: fmt(stats.accuracy)})}</Text>
                </Tooltip>
                <Tooltip label={t('skill.tipPrecision')} placement='top' hasArrow>
                    <Text tabIndex={0}>{t('skill.precision', {value: fmt(calculateAverage(stats.precision.map(orZero)))})}</Text>
                </Tooltip>
                <Tooltip label={t('skill.tipSensitivity')} placement='top' hasArrow>
                    <Text tabIndex={0}>{t('skill.sensitivity', {value: fmt(calculateAverage(stats.recall.map(orZero)))})}</Text>
                </Tooltip>
                <Tooltip label={t('skill.tipScore')} placement='top' hasArrow>
                    <Text tabIndex={0}>{t('skill.score', {value: fmt(calculateAverage(stats.F1Score.map(orZero)))})}</Text>
                </Tooltip>
            </VStack>
            <Text mt={3} textAlign={'center'} fontSize={'sm'}>
                {t('skill.best', {call: bestCall.maxIndex, score: fmt(bestCall.max)})}
            </Text>
            <Center mt={2} overflowX={'auto'}>
                <Radar data={radarData} width={radarSize} height={radarSize}/>
            </Center>
        </Box>
    )
}
