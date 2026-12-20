import {Box, Button, Flex, Heading, IconButton, Skeleton, Tab, TabList, TabPanel, TabPanels, Tabs, Text} from "@chakra-ui/react";
import {ArrowBackIcon} from "@chakra-ui/icons";
import React, {useState} from "react";
import {Link, useParams} from "react-router-dom";
import {rankPlayers, summarize} from "../../Utils/gameStats";
import {Card, GameTab, Section} from "./GameTab";
import {PlayersTab} from "./PlayersTab";
import {SkillShape} from "./SkillShape";
import {useStatsData} from "./useStatsData";
import "./stats.css";

// Open decision: keep the original radar as a "Skill shape" card at the end of the Players tab (true), or drop it (false).
const SHOW_SKILL_SHAPE = true

const tabStyle = {
    minH: '44px', borderRadius: '11px', fontWeight: 'bold', fontSize: '14px', color: 'gray.600',
    _selected: {bg: 'white', color: '#046865', boxShadow: '0 2px 8px -3px rgba(16,11,0,.35)'},
    _focusVisible: {boxShadow: '0 0 0 3px #694873'},
}

const Loading = () => (
    <Box aria-busy aria-label={'Loading the statistics'} role={'status'}>
        <Skeleton h={'24px'} w={'40%'} mt={5} mb={2} borderRadius={'md'}/>
        <Skeleton h={'170px'} borderRadius={'18px'}/>
        <Skeleton h={'24px'} w={'40%'} mt={5} mb={2} borderRadius={'md'}/>
        <Skeleton h={'230px'} borderRadius={'18px'}/>
    </Box>
)

/** The statistics page: "The game" and "Players" tabs. /stats/:player opens the Players tab on that player. */
export const Stats = () => {
    const {player: playerParam} = useParams()
    const {data, reload} = useStatsData()
    const [selected, setSelected] = useState<number | null>(null)
    const select = (player: number) => {
        setSelected(player)
        // keep the address in step with the chosen player, so a reload comes back to the same one; the router is
        // not told on purpose (a route change would remount the page and reload the data)
        if (data.status === 'ready') window.history.replaceState(null, '', `#/stats/${encodeURIComponent(data.names[player])}`)
    }

    let body: React.ReactNode
    if (data.status === 'loading') {
        body = <Loading/>
    } else if (data.status === 'error') {
        body = (
            <Card mt={4} textAlign={'center'}>
                <Text mb={3}>The statistics could not be loaded.</Text>
                <Button variant={'main'} minH={'44px'} onClick={reload}>Try again</Button>
            </Card>
        )
    } else if (data.names.length === 0 || data.playerRounds.every(rs => rs.length === 0)) {
        body = (
            <Card mt={4} textAlign={'center'}>
                <Text mb={3}>{data.names.length === 0 ? 'There is no game yet.' : 'No round has been completed yet. Fill in the calls and tricks of a round and its statistics appear here.'}</Text>
                <Link to={data.names.length === 0 ? '/setup' : '/game'}>
                    <Button variant={'main'} minH={'44px'}>{data.names.length === 0 ? 'Start a game' : 'Back to the game'}</Button>
                </Link>
            </Card>
        )
    } else {
        const {names, playerRounds} = data
        const fromUrl = playerParam ? names.indexOf(playerParam) : -1
        const best = rankPlayers(playerRounds.map(rs => summarize(rs).total)).order[0]
        const current = selected !== null && selected < names.length ? selected : fromUrl >= 0 ? fromUrl : best
        body = (
            <Tabs isFitted isLazy defaultIndex={fromUrl >= 0 ? 1 : 0} variant={'unstyled'} mt={2}>
                <TabList bg={'#edf2f7'} borderRadius={'14px'} p={1}>
                    <Tab {...tabStyle}>The game</Tab>
                    <Tab {...tabStyle}>Players</Tab>
                </TabList>
                <TabPanels>
                    <TabPanel px={0} pt={0}><GameTab names={names} playerRounds={playerRounds}/></TabPanel>
                    <TabPanel px={0} pt={3}>
                        <PlayersTab names={names} playerRounds={playerRounds} selected={current} onSelect={select}>
                            {SHOW_SKILL_SHAPE && summarize(playerRounds[current]).played > 0 && (
                                <Section level={'h3'} title={'Skill shape'} hint={'accuracy, precision and sensitivity'}>
                                    <Card><SkillShape player={names[current]}/></Card>
                                </Section>
                            )}
                        </PlayersTab>
                    </TabPanel>
                </TabPanels>
            </Tabs>
        )
    }

    return (
        <Box className={'pageSection'}>
            <Flex align={'center'} justify={'center'} position={'relative'}>
                <Link to={'/endGame'} aria-label={'Back to the end of the game'} style={{position: 'absolute', left: 0}}>
                    <IconButton as={'span'} variant={'main'} aria-label={'back'} icon={<ArrowBackIcon/>} minW={'44px'} h={'44px'}/>
                </Link>
                <Heading as={'h1'} textAlign={'center'} fontFamily={'"Lucida Console", "Courier New", monospace'}>Stats</Heading>
            </Flex>
            <Box w={'100%'} maxW={'44rem'} mx={'auto'}>{body}</Box> {/* a phone-sized column, centred on wide screens */}
        </Box>
    )
}
