import React, {useRef} from "react";
import {Modal, ModalContent, ModalOverlay} from "@chakra-ui/react";
import {eraseWarning, SavedGame} from "../Utils/savedGame";
import "./screens.css";

interface ReplaceGameSheetProps {
    game: SavedGame | null // null keeps the sheet closed
    onKeep: () => void     // "Keep my game" (also Escape and a tap outside)
    onErase: () => void    // "Erase it and start new"
}

/** "Replace this game?": says what will be erased, with "Keep my game" first and focused. Used by Home and Game setup. */
export const ReplaceGameSheet = ({game, onKeep, onErase}: ReplaceGameSheetProps) => {
    const keepRef = useRef<HTMLButtonElement>(null)
    return (
        <Modal isOpen={game !== null} onClose={onKeep} initialFocusRef={keepRef} isCentered={false}>
            <ModalOverlay bg={'rgba(16,11,0,.55)'}/>
            <ModalContent className={'sheetBox'} role={'alertdialog'} aria-labelledby={'replaceTitle'} aria-describedby={'replaceText'}
                          sx={{position: 'fixed', top: 'auto', bottom: 0, left: 0, right: 0, m: '0 auto', w: '100%', maxW: '30rem',
                              borderRadius: '22px 22px 0 0', boxShadow: 'none', p: '16px'}}>
                <h2 id={'replaceTitle'}>Replace this game?</h2>
                <p id={'replaceText'} className={'sub'}>{game ? eraseWarning(game) : ''}</p>
                <button ref={keepRef} className={'btn pri'} onClick={onKeep}>Keep my game</button>
                <button className={'btn danger'} onClick={onErase}>Erase it and start new</button>
            </ModalContent>
        </Modal>
    )
}
