import {
    Button,
    Input, Modal,
    ModalBody,
    ModalCloseButton,
    ModalContent, ModalFooter,
    ModalHeader,
    ModalOverlay,
    Stack
} from "@chakra-ui/react";

interface modalProps {
    isOpen: boolean,
    onClose: () => void
    handleChange: (e: any) => void
    addPlayer: () => void
    disabled: boolean
}
export class PlayerCard {
    username: string
    public constructor(playerName: string) {
        this.username = playerName
    }
}
export const AddPlayerModal = (props: modalProps) => {
    return (
        <Modal isOpen={props.isOpen} onClose={props.onClose}>
            <ModalOverlay/>
            <ModalContent>
                <ModalHeader className={"borderlessHeader"}>Add new player</ModalHeader>
                <ModalCloseButton/>
                <ModalBody>
                    <Stack spacing={3}>
                        <Input variant='outline' placeholder='Player name' onChange={props.handleChange}
                               autoFocus enterKeyHint='done'
                               onKeyDown={(e) => {
                                   if (e.key === 'Enter' && !props.disabled) props.addPlayer()
                               }}/>
                    </Stack>
                </ModalBody>

                <ModalFooter>
                    <Button isDisabled={props.disabled} variant={'main'} mr={3} onClick={props.addPlayer}>
                        Add
                    </Button>
                    <Button mr={3} onClick={props.onClose}>
                        Cancel
                    </Button>
                </ModalFooter>
            </ModalContent>
        </Modal>
    )
}