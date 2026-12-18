import {
    Box, Button, IconButton, Menu, MenuButton, MenuItemOption, MenuList, MenuOptionGroup, Text, useDisclosure,
    useToast
} from "@chakra-ui/react";
import {useEffect, useRef, useState} from "react";
import {dealerPostRequest} from "../../Constants";
import {CallsAndTricksModal} from "./CallsAndTricksModal";
import {GameTable} from "./GameTable";
import {Link} from "react-router-dom";
import {ArrowBackIcon, ViewIcon} from "@chakra-ui/icons";
import {SkeletonLoader} from "../Loaders/SkeletonLoader";
import {useGameData} from "../../Utils/useGameData";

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
    const toast = useToast()
    const {
        playerNames, playerCalls, playerTricks, playerScores, dealerAndCards, loading,
        roundInfo, addCall, addTrick, addDealer
    } = useGameData()
    const [selectedCell, setSelectedCell] = useState<cellCoords | undefined>()
    const [maxCallsTricksForCell, setMaxTricksCallsForCell] = useState<maxCallsTricksForCell>({calls: 0, tricks: 0})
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
        // On phones the table scrolls inside its own box: keep the current round (the last row) in view.
        // Wait a frame so the totals row, which renders after this effect, is counted.
        const box = tableBox.current
        if (!box) return
        const frame = requestAnimationFrame(() => { box.scrollTop = box.scrollHeight })
        return () => cancelAnimationFrame(frame)
    }, [loading, playerCalls?.length]);

    const refuse = (message?: string) => toast({
        title: 'That does not follow the rules',
        description: message,
        status: 'error',
        duration: 3000,
        isClosable: true,
    })
    // the dialog's stepper hands over its value as text, so make it a number before it is used
    const submitCall = async (value: number | string, cell: cellCoords | undefined) => {
        if (!cell) throw ReferenceError
        const verdict = await addCall(cell.roundNo, cell.player, Number(value))
        if (!verdict.ok) refuse(verdict.message)
    }
    const submitTrick = async (value: number | string, cell: cellCoords | undefined) => {
        if (!cell) throw ReferenceError
        const verdict = await addTrick(cell.roundNo, cell.player, Number(value))
        if (!verdict.ok) refuse(verdict.message)
        return {msg: verdict.ok ? 'success' : 'refused'}
    }
    const onClickCell = (cell: cellCoords) => {
        setSelectedCell(cell)
        const cards = roundInfo(cell.roundNo)?.cards ?? 10
        setMaxTricksCallsForCell({calls: cards, tricks: cards})
        onOpen()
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
                            addDealer={(dealer: dealerPostRequest) => addDealer(dealer).catch(console.error)}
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
                <CallsAndTricksModal isOpen={isOpen} onClose={onClose} addCall={submitCall}
                                     addTrick={submitTrick} selectedCell={selectedCell}
                                     setSelectedCell={setSelectedCell}
                                     maxTricksAndCalls={maxCallsTricksForCell}/>
            </div>
        </Box>
    )
}