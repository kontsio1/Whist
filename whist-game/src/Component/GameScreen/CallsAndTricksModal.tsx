import {
    Button, Circle, CircularProgress, HStack, Input,
    Modal,
    ModalBody,
    ModalCloseButton,
    ModalContent,
    ModalHeader,
    ModalOverlay,
    Stack,
    useBreakpointValue,
    useNumberInput
} from "@chakra-ui/react";
import {AnimatePresence} from "framer-motion";
import {CSSProperties, useState} from "react";
import {cellCoords} from "./GameScreen";
import {RuleNote} from "../RuleNote";
import {Cell, checkCall, checkTrick, forbiddenCall, requiredTricks} from "../../Utils/gameRules";

// what the rules need to know about the cell that is being filled in
export interface cellRules {
    cards: number
    otherCalls: Cell[]
    otherTricks: Cell[]
    // what the cell holds now: a filled cell can be corrected, only the one that completes a round is forced
    currentTrick: Cell
}

interface tricksModalProps {
    isOpen: boolean,
    onClose: () => void
    // resolve to true when the value was saved; the dialog only closes then
    addCall: (n: number, cell: cellCoords | undefined) => Promise<boolean>
    addTrick: (n: number, cell: cellCoords | undefined) => Promise<boolean>
    selectedCell?: cellCoords
    setSelectedCell: (arg0: undefined) => void
    rules: cellRules
}

enum cellButton {
    calls,
    tricks
}

export const CallsAndTricksModal = (props: tricksModalProps) => {
    const modalSize = useBreakpointValue({base: 'full', md: 'md'})

    // the selection is cleared only once the dialog has finished closing, so its notes do not flicker while it slides away
    return (
        <Modal isOpen={props.isOpen} onClose={props.onClose} isCentered size={modalSize} motionPreset={'slideInBottom'}
               onCloseComplete={() => props.setSelectedCell(undefined)}>
            <ModalOverlay/>
            {/* vh first, dvh where supported (it excludes the phone's collapsing address bar) */}
            <ModalContent overflowY='auto' sx={{maxHeight: '100vh', '@supports (height: 100dvh)': {maxHeight: '100dvh'}}}>
                <ModalHeader className={'borderlessHeader'} style={{display: "inline-block"}}>
                    <p>How many?</p>
                </ModalHeader>
                <ModalCloseButton boxSize={{base: '44px', md: 8}}/>
                {/* its own component, so the stepper starts again at 0 every time the dialog opens */}
                <ModalBody>
                    <CallsAndTricksForm {...props}/>
                </ModalBody>
            </ModalContent>
        </Modal>
    )
}

const CallsAndTricksForm = (props: tricksModalProps) => {
    const [loading, setLoading] = useState<boolean>(false)
    // the last time a refused value was submitted, so its message shows (and shakes again on a repeat)
    const [attempted, setAttempted] = useState<{kind: cellButton, value: number, count: number} | null>(null)
    const circleSize = useBreakpointValue({base: '112px', md: '100px'})
    const {cards, otherCalls, otherTricks} = props.rules

    const {getInputProps, getIncrementButtonProps, getDecrementButtonProps} =
        useNumberInput({
            step: 1,
            defaultValue: 0,
            min: 0,
            max: cards,
            precision: 0,
            // keep what was typed: the refusal note is about that number, and clamping on blur would save another one
            clampValueOnBlur: false,
            inputMode: 'numeric',
            allowMouseWheel: true
        })
    const inc = getIncrementButtonProps()
    const dec = getDecrementButtonProps()
    const input = getInputProps()
    const value = Number(input.value)

    const forbidden = forbiddenCall(cards, otherCalls)
    const required = requiredTricks(cards, otherTricks)
    const callVerdict = checkCall(cards, otherCalls, value)
    const trickVerdict = checkTrick(cards, otherTricks, value, props.rules.currentTrick)

    const submitValues = (inputStatus: cellButton) => {
        const verdict = inputStatus === cellButton.calls ? callVerdict : trickVerdict
        if (!verdict.ok) {
            setAttempted((last) => ({kind: inputStatus, value, count: (last?.count ?? 0) + 1}))
            return
        }
        setLoading(true)
        const send = inputStatus === cellButton.calls ? props.addCall : props.addTrick
        // on a failure (the screen shows a message) the dialog stays open with its cell, so the player can try again
        send(value, props.selectedCell).then((saved) => {
            setLoading(false)
            if (saved) props.onClose()
        }).catch(() => setLoading(false))
    }

    const containerStyle: CSSProperties = {
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        alignItems: "center",
    }

    return (
        <div style={containerStyle}>
            <HStack maxW='300px' style={{padding: 30, width: '100%', justifyContent: 'center'}}>
                <Button size={'lg'} {...dec}>-</Button>
                <Input size={'lg'} style={{textAlign: 'center'}} {...input}/>
                <Button size={'lg'} {...inc}>+</Button>
            </HStack>
            {/* gap, not spacing: the landscape rule below flips the direction, and spacing's margins would not follow */}
            <Stack direction={{base: 'column', md: 'row'}} spacing={0} gap={4} align={'center'}
                   // 480px: a phone held sideways is about 360-430px high, and the dialog needs ~420px stacked
                   sx={{'@media (max-height: 480px) and (orientation: landscape)': {flexDirection: 'row'}}}>
                <Circle size={circleSize} bg='brand.200' color='black' _hover={trickVerdict.ok ? {bg: "brand.100", color: "white"} : undefined}
                        opacity={trickVerdict.ok ? 1 : 0.45} transition='opacity 0.2s'>
                    {
                        loading ? <CircularProgress size={70} isIndeterminate trackColor='inherit' color='rgb(237, 242, 247)'/> :
                            <Button variant='unstyled' w='100%' h='100%' borderRadius='full'
                                    aria-disabled={!trickVerdict.ok}
                                    fontSize={{base: 'lg', md: 'md'}}
                                    onClick={() => submitValues(cellButton.tricks)}>Tricks</Button>
                    }
                </Circle>
                <Circle size={circleSize} bg='brand.400' color='black' _hover={callVerdict.ok ? {bg: "brand.300", color: "white"} : undefined}
                        opacity={callVerdict.ok ? 1 : 0.45} transition='opacity 0.2s'>
                    {
                        loading ? <CircularProgress size={70} isIndeterminate trackColor='inherit' color='rgb(237, 242, 247)'/> :
                            <Button variant='unstyled' w='100%' h='100%' borderRadius='full'
                                    aria-disabled={!callVerdict.ok}
                                    fontSize={{base: 'lg', md: 'md'}}
                                    onClick={() => submitValues(cellButton.calls)}>Calls</Button>
                    }
                </Circle>
            </Stack>
            {/* below the circles on purpose: notes appearing and going must not move the buttons under a thumb */}
            <Stack spacing={2} w='100%' maxW='320px' mt={5}>
                <AnimatePresence initial={false}>
                    {!callVerdict.ok ? (
                        <RuleNote key='call-no' tone='error' attention={attempted?.kind === cellButton.calls ? attempted.count : 0}>
                            Calls: {callVerdict.message}
                        </RuleNote>
                    ) : forbidden !== null && (
                        <RuleNote key='call-hint' tone='warn' compact>
                            You are last to call, so you can't call {forbidden}.
                        </RuleNote>
                    )}
                    {!trickVerdict.ok && attempted?.kind === cellButton.tricks && attempted.value === value ? (
                        <RuleNote key='trick-no' tone='error' attention={attempted.count}>
                            Tricks: {trickVerdict.message}
                        </RuleNote>
                    ) : required !== null && required >= 0 && (
                        <RuleNote key='trick-hint' tone='info' compact>
                            {typeof props.rules.currentTrick === 'number'
                                ? `Tricks have to add up to ${cards}: with the others, this one would be ${required}.`
                                : `Tricks have to add up to ${cards}, so this one is ${required}.`}
                        </RuleNote>
                    )}
                </AnimatePresence>
            </Stack>
        </div>
    )
}
