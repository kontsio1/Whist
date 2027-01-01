import {Box, Button, Flex, Heading, IconButton, Tab, TabList, TabPanel, TabPanels, Tabs, Text} from "@chakra-ui/react";
import React from "react";
import {Link, useNavigate, useParams} from "react-router-dom";
import {rankPlayers, summarize} from "../../Utils/gameStats";
import {Card, GameTab} from "./GameTab";
import {PlayersTab} from "./PlayersTab";
import {useT} from "../../i18n";
import {useGameId} from "../../Utils/useGameId";
import {useStatsData} from "./useStatsData";
import {Loading, useMinLoop} from "../Loaders/Loading";
import {MenuIcon} from "../screenParts";
import "./stats.css";

const tabStyle = {
    minH: '44px', borderRadius: '11px', fontWeight: 'bold', fontSize: '14px', color: 'var(--muted-2)',
    _selected: {bg: 'var(--surface)', color: 'var(--accent)', boxShadow: '0 2px 8px -3px rgba(16,11,0,.35)'},
    _focusVisible: {boxShadow: '0 0 0 3px var(--accent-2)'},
}

/** The statistics page of a game: "The game" and "Players" tabs. /stats/:gameId/:player opens the Players tab on that player. */
export const Stats = () => {
    const {t} = useT()
    const {player: playerParam} = useParams()
    const gameId = useGameId()
    const {data, reload} = useStatsData(gameId)
    const navigate = useNavigate()
    // the address is the single source of truth for the chosen player: /stats/:gameId/:player? is one route, so changing
    // the segment does not remount the page (no data reload), and a reload or Back/Forward lands on the same player
    const select = (player: number) => {
        if (data.status === 'ready') navigate(`/stats/${gameId}/${encodeURIComponent(data.names[player])}`, {replace: true})
    }

    const hold = useMinLoop(data.status === 'loading')
    let body: React.ReactNode
    if (hold || data.status === 'loading') {
        body = <Loading/>
    } else if (data.status === 'error') {
        body = (
            <Card mt={4} textAlign={'center'}>
                <Text mb={3}>{data.problem === 'missing' ? t('err.gameNotFound') : t('stats.failed')}</Text>
                {data.problem === 'missing'
                    ? <Link to={'/'}><Button variant={'main'} minH={'44px'}>{t('end.home')}</Button></Link>
                    : <Button variant={'main'} minH={'44px'} onClick={reload}>{t('common.tryAgain')}</Button>}
            </Card>
        )
    } else if (data.playerRounds.every(rs => rs.length === 0)) {
        body = (
            <Card mt={4} textAlign={'center'}>
                <Text mb={3}>{t('stats.noRounds')}</Text>
                <Link to={`/game/${gameId}`}>
                    <Button variant={'main'} minH={'44px'}>{t('stats.backToGame')}</Button>
                </Link>
            </Card>
        )
    } else {
        const {names, playerRounds} = data
        const fromUrl = playerParam ? names.indexOf(playerParam) : -1
        const best = rankPlayers(playerRounds.map(rs => summarize(rs).total)).order[0]
        const current = fromUrl >= 0 ? fromUrl : best
        body = (
            <Tabs isFitted isLazy defaultIndex={fromUrl >= 0 ? 1 : 0} variant={'unstyled'} mt={2}>
                <TabList bg={'var(--surface-2)'} borderRadius={'14px'} p={1}>
                    <Tab {...tabStyle}>{t('stats.tabGame')}</Tab>
                    <Tab {...tabStyle}>{t('nav.players')}</Tab>
                </TabList>
                <TabPanels>
                    <TabPanel px={0} pt={0}><GameTab names={names} playerRounds={playerRounds}/></TabPanel>
                    <TabPanel px={0} pt={3}>
                        <PlayersTab names={names} playerRounds={playerRounds} selected={current} onSelect={select}/>
                    </TabPanel>
                </TabPanels>
            </Tabs>
        )
    }

    return (
        <Box className={'pageSection'}>
            <Flex align={'center'} justify={'center'} position={'relative'}>
                <Link to={'/'} aria-label={t('game.menu')} style={{position: 'absolute', left: 0}}>
                    <IconButton as={'span'} variant={'main'} aria-label={t('game.menu')} icon={<MenuIcon/>} minW={'44px'} h={'44px'}/>
                </Link>
                <Heading as={'h1'} textAlign={'center'} fontFamily={'"Lucida Console", "Courier New", monospace'}
                         fontSize={t('stats.title').length > 8 ? {base: 'xl', md: '3xl'} : undefined}>{t('stats.title')}</Heading>
            </Flex>
            <Box w={'100%'} maxW={'44rem'} mx={'auto'}>{body}</Box>
            <Box textAlign={'center'} mt={3}>
                {/* TEMPORARY entry: part A's landing and career pages show the cabinet; this keeps it reachable until they land */}
                <Link to={'/medals'} style={{color: 'var(--accent)', fontWeight: 700}}>{t('medals.cabinet')} ›</Link>
            </Box> {/* a phone-sized column, centred on wide screens */}
        </Box>
    )
}
