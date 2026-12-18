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
import {CSSProperties, useState} from "react";
import {cellCoords, maxCallsTricksForCell} from "./GameScreen";

interface tricksModalProps {
    isOpen: boolean,
    onClose: () => void
    handleChange?: (e: any) => void
    addCall: (n: number, cell: cellCoords | undefined) => any
    addTrick: (n: number, cell: cellCoords | undefined) => any
    disabled?: boolean
    selectedCell?: cellCoords
    setSelectedCell: (arg0: undefined) => void
    maxTricksAndCalls: maxCallsTricksForCell
}

enum cellButton {
    calls,
    tricks
}

export const CallsAndTricksModal = (props: tricksModalProps) => {
    const [loading, setLoading] = useState<boolean>(false)
    const modalSize = useBreakpointValue({base: 'full', md: 'md'})
    const circleSize = useBreakpointValue({base: '112px', md: '100px'})

    const submitValues = (inputStatus: cellButton) => {
        setLoading(true)
        if (inputStatus === cellButton.calls) {
            props.addCall(input.value, props.selectedCell).then(() => {
                setLoading(false)
                props.onClose()
            })
        } else if (inputStatus === cellButton.tricks) {
            props.addTrick(input.value, props.selectedCell).then(() => {
                setLoading(false)
                props.onClose()
            })
        } else {
            throw ReferenceError
        }
        props.setSelectedCell(undefined)
        // props.onClose()
    }
    const {getInputProps, getIncrementButtonProps, getDecrementButtonProps} =
        useNumberInput({
            step: 1,
            defaultValue: 0,
            min: 0,
            max: Math.max(props.maxTricksAndCalls.calls, props.maxTricksAndCalls.tricks, 13),
            precision: 0,
            inputMode: 'numeric',
            allowMouseWheel: true
        })
    const inc = getIncrementButtonProps()
    const dec = getDecrementButtonProps()
    const input = getInputProps()

    const containerStyle: CSSProperties = {
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        alignItems: "center",
    }

    return (
        <Modal isOpen={props.isOpen} onClose={props.onClose} isCentered size={modalSize} motionPreset={'slideInBottom'}>
            <ModalOverlay/>
            {/* vh first, dvh where supported (it excludes the phone's collapsing address bar) */}
            <ModalContent overflowY='auto' sx={{maxHeight: '100vh', '@supports (height: 100dvh)': {maxHeight: '100dvh'}}}>
                <ModalHeader className={'borderlessHeader'} style={{display: "inline-block"}}>
                    <p>How many?</p>
                </ModalHeader>
                <ModalCloseButton boxSize={{base: '44px', md: 8}}/>
                <ModalBody>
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
                            <Circle size={circleSize} bg='brand.200' color='black' _hover={{bg: "brand.100", color: "white"}}>
                                {
                                    loading ? <CircularProgress size={70} isIndeterminate trackColor='inherit' color='rgb(237, 242, 247)'/> :
                                        <Button isLoading={loading} variant='unstyled' w='100%' h='100%' borderRadius='full'
                                                fontSize={{base: 'lg', md: 'md'}}
                                                onClick={() => submitValues(cellButton.tricks)}>Tricks</Button>
                                }
                            </Circle>
                            <Circle size={circleSize} bg='brand.400' color='black' _hover={{bg: "brand.300", color: "white"}}>
                                {
                                    loading ? <CircularProgress size={70} isIndeterminate trackColor='inherit' color='rgb(237, 242, 247)'/> :
                                        <Button variant='unstyled' w='100%' h='100%' borderRadius='full'
                                                fontSize={{base: 'lg', md: 'md'}}
                                                onClick={() => submitValues(cellButton.calls)}>Calls</Button>
                                }
                            </Circle>
                        </Stack>
                    </div>
                </ModalBody>
            </ModalContent>
        </Modal>
    )
}