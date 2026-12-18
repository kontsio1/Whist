import {
    Box, Button, IconButton, Menu, MenuButton, MenuItemOption, MenuList, MenuOptionGroup, Text, useDisclosure,
    useToast
} from "@chakra-ui/react";
import {useEffect, useRef, useState} from "react";
import {dealerPostRequest} from "../../Constants";
import {CallsAndTricksModal, cellRules} from "./CallsAndTricksModal";
import {GameTable} from "./GameTable";
import {Link} from "react-router-dom";
import {ArrowBackIcon, ViewIcon} from "@chakra-ui/icons";
import {SkeletonLoader} from "../Loaders/SkeletonLoader";
import {useGameData} from "../../Utils/useGameData";
import {Cell, othersOf, playerKeys, roundIssues, RuleResult} from "../../Utils/gameRules";
import {RuleNote} from "../RuleNote";
import {AnimatePresence} from "framer-motion";

export interface cellCoords {
    roundNo: number,
    player: string,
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
    // both resolve to true when the value was saved. A refusal or a failed request is shown here and gives false,
    // so the dialog stays open with its cell and the player can try again.
    const save = async (
        send: (roundNo: number, player: string, value: number) => Promise<RuleResult>,
        value: number | string, cell: cellCoords | undefined
    ): Promise<boolean> => {
        if (!cell) return false
        try {
            const verdict = await send(cell.roundNo, cell.player, Number(value))
            if (!verdict.ok) refuse(verdict.message)
            return verdict.ok
        } catch (error) {
            console.error(error)
            toast({title: 'Could not save that', description: 'Check the connection and try again.', status: 'error', duration: 4000, isClosable: true})
            return false
        }
    }
    const submitCall = (value: number | string, cell: cellCoords | undefined) => save(addCall, value, cell)
    const submitTrick = (value: number | string, cell: cellCoords | undefined) => save(addTrick, value, cell)
    const cellRulesFor = (cell: cellCoords | undefined): cellRules => {
        const callsRow = playerCalls?.find((c) => c.roundno === cell?.roundNo)
        const tricksRow = playerTricks?.find((t) => t.roundno === cell?.roundNo)
        const player = cell?.player ?? ''
        return {
            // 10 only stands in while the dialog is closed (no cell selected); the data hook skips its check without a round
            cards: roundInfo(cell?.roundNo ?? 0)?.cards ?? 10,
            otherCalls: othersOf(callsRow, player, playerNames.length),
            otherTricks: othersOf(tricksRow, player, playerNames.length),
            currentTrick: (tricksRow as Record<string, Cell> | undefined)?.[player],
        }
    }
    // rounds that are already entered but break a rule (for example after a number was corrected)
    const brokenRounds = (playerCalls ?? []).map((callsRow) => {
        const tricksRow = playerTricks?.find((t) => t.roundno === callsRow.roundno)
        const keys = playerKeys(playerNames.length)
        const cell = (row: object | undefined, key: string) => (row as Record<string, Cell> | undefined)?.[key]
        return {
            roundNo: callsRow.roundno,
            issues: roundIssues(roundInfo(callsRow.roundno)?.cards,
                keys.map((k) => cell(callsRow, k)), keys.map((k) => cell(tricksRow, k)))
        }
    }).filter((r) => r.issues.calls || r.issues.tricks)
    const onClickCell = (cell: cellCoords) => {
        setSelectedCell(cell)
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
                        <MenuButton as={IconButton} variant={'main'} aria-label='choose columns' icon={<ViewIcon/>}
                                    minW={{base: '44px', md: 10}}/>
                        {/* above the table's pinned header cells (z-index 2 and 3 on phones), or the lower rows cannot be tapped */}
                        <MenuList minW={'11rem'} zIndex={20} sx={{zIndex: 20}}>
                            <MenuOptionGroup title='Show columns' type='checkbox' value={shownColumns}
                                             onChange={onShownColumnsChange}>
                                <MenuItemOption value='cards' minH='44px'>Cards</MenuItemOption>
                                <MenuItemOption value='dealer' minH='44px'>Dealer</MenuItemOption>
                            </MenuOptionGroup>
                        </MenuList>
                    </Menu>
                    <Link to={'/autoplay'}><Button variant={'secondary'}>Autoplay</Button></Link>
                    <Link to={'/endGame'}><Button variant={'main'}>End Game</Button></Link>
                </div>
                <Text className={'helperText'}>On smaller screens, swipe horizontally to browse the score table.</Text>
                {/* one note however many rounds are wrong, so it cannot push the table off a phone screen */}
                <AnimatePresence initial={false}>
                    {brokenRounds.length > 0 && (
                        <RuleNote key='broken-rounds' tone='error'>
                            {brokenRounds.length === 1
                                ? <>{[brokenRounds[0].issues.calls, brokenRounds[0].issues.tricks].filter(Boolean).join(' ')} Tap a number in the round with the red edge to fix it.</>
                                : <>{brokenRounds.length} rounds break a rule (the ones with a red edge). Tap a number in one of them to fix it.</>}
                        </RuleNote>
                    )}
                </AnimatePresence>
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
                            brokenRounds={brokenRounds.map((r) => r.roundNo)}
                        />
                    </Box>
                </SkeletonLoader>
                <CallsAndTricksModal isOpen={isOpen} onClose={onClose} addCall={submitCall}
                                     addTrick={submitTrick} selectedCell={selectedCell}
                                     setSelectedCell={setSelectedCell}
                                     rules={cellRulesFor(selectedCell)}/>
            </div>
        </Box>
    )
}