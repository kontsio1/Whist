import {
    Box, Button, IconButton, Menu, MenuButton, MenuItemOption, MenuList, MenuOptionGroup, Text, useDisclosure,
    useToast
} from "@chakra-ui/react";
import {useEffect, useRef, useState} from "react";
import {
    callsGetRequest,
    callsPostRequest, dealerGetRequest, dealerPostRequest,
    scoresGetRequest,
    tricksGetRequest,
    tricksPostRequest,
    user
} from "../../Constants";
import {CallsAndTricksModal} from "./CallsAndTricksModal";
import {GameTable} from "./GameTable";
import {Link} from "react-router-dom";
import {ArrowBackIcon, ViewIcon} from "@chakra-ui/icons";
import api from "../../api";
import {SkeletonLoader} from "../Loaders/SkeletonLoader";

export interface cellCoords {
    roundNo: number,
    player: string,
}

export interface maxCallsTricksForCell {
    calls: number,
    tricks: number
}

const HIDDEN_COLUMNS_KEY = 'whist.hiddenColumns'

// which of the optional columns the user has hidden; kept in the browser so it survives a reload
const readHiddenColumns = (): string[] => {
    try {
        const stored = JSON.parse(window.localStorage.getItem(HIDDEN_COLUMNS_KEY) ?? '[]')
        return Array.isArray(stored) ? stored.filter((c) => c === 'cards' || c === 'dealer') : []
    } catch {
        return []
    }
}

export const GameScreen = () => {
    const initialDealerAndCardsState: dealerGetRequest[] = [{
        roundno: 0,
        cards: 1,
        dealerplayer: "dealer not found"
    }]
    const toast = useToast()
    const [playerNames, setPlayerNames] = useState<user[]>([])
    const [playerCalls, setPlayerCalls] = useState<callsGetRequest[]>()
    const [playerTricks, setPlayerTricks] = useState<tricksGetRequest[]>()
    const [selectedCell, setSelectedCell] = useState<cellCoords | undefined>()
    const [playerScores, setPlayerScores] = useState<scoresGetRequest[]>()
    const [dealerAndCards, setDealerAndCards] = useState<dealerGetRequest[]>(initialDealerAndCardsState)
    const [maxCallsTricksForCell, setMaxTricksCallsForCell] = useState<maxCallsTricksForCell>({calls: 0, tricks: 0})
    const [loading, setLoading] = useState<boolean>(true)
    const {isOpen, onOpen, onClose} = useDisclosure()
    const tableBox = useRef<HTMLDivElement>(null)
    const [hiddenColumns, setHiddenColumns] = useState<string[]>(readHiddenColumns)
    const shownColumns = ['cards', 'dealer'].filter((c) => !hiddenColumns.includes(c))
    const onShownColumnsChange = (value: string | string[]) => {
        const shown = Array.isArray(value) ? value : [value]
        const hidden = ['cards', 'dealer'].filter((c) => !shown.includes(c))
        setHiddenColumns(hidden)
        try {
            window.localStorage.setItem(HIDDEN_COLUMNS_KEY, JSON.stringify(hidden))
        } catch {
            // private mode or storage full: the choice just does not persist
        }
    }

    useEffect(() => {
        const fetchUsersAndDealers = async () => {
            const users = await getPlayersNames()
            const dealersAndCards = await getDealersAndCards();
            setDealerAndCards(dealersAndCards)
            setPlayerNames(users)
        }
        const fertchCallsAndScores = async () => {
            setLoading(true)
            const calls = await getPlayersCalls()
            const tricks = await getPlayersTricks()
            const scores = await getScores()
            setPlayerCalls(calls)
            setPlayerTricks(tricks)
            setPlayerScores(scores)
            setLoading(false)
        }
        fetchUsersAndDealers().catch(console.error)
        fertchCallsAndScores().catch(console.error)
    }, []);

    useEffect(() => {
        // On phones the table scrolls inside its own box: keep the current round (the last row) in view.
        // Wait a frame so the totals row, which renders after this effect, is counted.
        const box = tableBox.current
        if (!box) return
        const frame = requestAnimationFrame(() => { box.scrollTop = box.scrollHeight })
        return () => cancelAnimationFrame(frame)
    }, [loading, playerCalls?.length]);

    const updateUsersAndScores = async () => {
        // setLoading(true)
        getPlayersCalls().then((calls: callsGetRequest[]) => {
            setPlayerCalls(calls)
        })
        getPlayersTricks().then((tricks: tricksGetRequest[]) => {
            setPlayerTricks(tricks)
        })
        getScores().then((scores: scoresGetRequest[]) => {
            setPlayerScores(scores)
        })
        // setLoading(false)
    }
    const getPlayersCalls = async (): Promise<callsGetRequest[]> => {
        try {
            const resp = await api.get("/calls");
            return resp.data;
        } catch (error) {
            console.log(error)
            throw error
        }
    }
    const getScores = async (): Promise<scoresGetRequest[]> => {
        try {
            const resp = await api.get("/scores");
            return resp.data;
        } catch (error) {
            console.log(error)
            throw error
        }
    }
    const getPlayersTricks = async (): Promise<tricksGetRequest[]> => {
        try {
            const resp = await api.get("/tricks");
            return resp.data;
        } catch (error) {
            console.log(error)
            throw error
        }
    }
    const getPlayersNames = async (): Promise<user[]> => {
        try {
            const resp = await api.get("/users");
            return resp.data;
        } catch (error) {
            console.log(error)
            throw error
        }
    }
    const getDealersAndCards = async (): Promise<dealerGetRequest[]> => {
        try {
            const resp = await api.get("/dealer");
            return resp.data;
        } catch (error) {
            console.log("Error in get /dealer", error)
            throw error
        }
    }
    const addCall = async (value: number, cell: cellCoords | undefined) => {
        if (cell) {
            const newCall: callsPostRequest = {roundNo: cell.roundNo, [cell.player]: value}
            const dealerRound = dealerAndCards.find((d: dealerGetRequest) => d.roundno === cell.roundNo)
            let callsRound = playerCalls?.find((c: callsGetRequest) => c.roundno === cell.roundNo)
            if (callsRound) {
                callsRound = removeKeyFromObject(callsRound, cell.player as keyof callsGetRequest)
                const roundValues = Object.values(callsRound) as Array<number | null | undefined>
                const total = roundValues.reduce((acc: number, val) => {
                    if (val == null) {
                        return -100
                    }
                    return typeof val === 'number' ? acc + val : acc
                }, -callsRound.roundno);
                if (total + value === dealerRound?.cards) {
                    return toast({
                        title: 'Call sum matches total tricks',
                        description: `Sorry can't make that call`,
                        status: 'error',
                        duration: 2000,
                        isClosable: true,
                    })
                }
            } else {
                console.log("round is undefined")
            }
            try {
                await api.post("/call", newCall)
                await updateUsersAndScores()
            } catch (error) {
                console.log(error)
                throw error
            }
        } else {
            throw ReferenceError
        }
    }
    const addTrick = async (value: number, cell: cellCoords | undefined) => {
        if (cell) {
            const newTrick: tricksPostRequest = {roundNo: cell.roundNo, [cell.player]: value}
            try {
                await api.post("/trick", newTrick)
                await updateUsersAndScores()
            } catch (error) {
                console.log(error)
                throw error
            }
            return {msg: 'success'}
        } else {
            throw ReferenceError
        }
    }
    const onClickCell = (cell: cellCoords) => {
        setSelectedCell(cell)
        if (dealerAndCards.length !== 0) {
            const dealerRow = dealerAndCards.find((d: dealerGetRequest) => d.roundno === cell.roundNo)
            setMaxTricksCallsForCell({calls: dealerRow?.cards ?? 10, tricks: dealerRow?.cards ?? 10})
        }
        onOpen()
    }
    const addDealer = async (newDealer: dealerPostRequest) => {
        try {
            await api.post("/dealer", newDealer)
            // await getDealersAndCards() too fast a request issue
        } catch (error) {
            console.log(error)
            throw error
        }
    }

    function removeKeyFromObject(obj: callsGetRequest, keyToRemove: keyof callsGetRequest) {
        const newObj = {...obj};
        delete newObj[keyToRemove as keyof callsGetRequest];
        return newObj;
    }

    return (
        <Box className={'pageSection'}>
            <header>Game screen</header>
            <div className={"tableContainer"}>
                <div className={'gameActionBar'}>
                    <Link to={'/setup'}><IconButton variant={'main'} aria-label='go back' minW={{base: '44px', md: 10}}
                                                    icon={<ArrowBackIcon/>}>Back</IconButton></Link>
                    <Menu closeOnSelect={false}>
                        <MenuButton as={IconButton} variant={'secondary'} aria-label='choose columns' icon={<ViewIcon/>}
                                    minW={{base: '44px', md: 10}}/>
                        <MenuList minW={'11rem'}>
                            <MenuOptionGroup title='Show columns' type='checkbox' value={shownColumns}
                                             onChange={onShownColumnsChange}>
                                <MenuItemOption value='cards' minH='44px'>Cards</MenuItemOption>
                                <MenuItemOption value='dealer' minH='44px'>Dealer</MenuItemOption>
                            </MenuOptionGroup>
                        </MenuList>
                    </Menu>
                    <Link to={'/endGame'}><Button variant={'main'}>End Game</Button></Link>
                </div>
                <Text className={'helperText'}>On smaller screens, swipe horizontally to browse the score table.</Text>
                <SkeletonLoader isLoaded={!loading}>
                    <Box className={'tableScroll'} ref={tableBox}>
                        <GameTable
                            addDealer={addDealer}
                            playerNames={playerNames}
                            playerCalls={playerCalls}
                            playerTricks={playerTricks}
                            playerScores={playerScores}
                            dealersAndCards={dealerAndCards}
                            selectedCell={selectedCell}
                            onClickCell={onClickCell}
                            showCards={!hiddenColumns.includes('cards')}
                            showDealer={!hiddenColumns.includes('dealer')}
                        />
                    </Box>
                </SkeletonLoader>
                <CallsAndTricksModal isOpen={isOpen} onClose={onClose} addCall={addCall}
                                     addTrick={addTrick} selectedCell={selectedCell}
                                     setSelectedCell={setSelectedCell}
                                     maxTricksAndCalls={maxCallsTricksForCell}/>
            </div>
        </Box>
    )
}