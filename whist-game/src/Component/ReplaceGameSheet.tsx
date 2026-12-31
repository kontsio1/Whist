import React, {useRef} from "react";
import {Modal, ModalContent, ModalOverlay} from "@chakra-ui/react";
import {abandonWarning, SavedGame} from "../Utils/savedGame";
import "./screens.css";

interface ReplaceGameSheetProps {
    game: SavedGame | null // the game in progress; null keeps the sheet closed
    onBack: () => void     // "Back to my game" (also Escape and a tap outside)
    onStart: () => void    // "Start a new game"
}

/** "Start a new game?": says the game in progress will be kept as abandoned, with "Back to my game" first and focused.
 *  Used by Home and Game setup. */
export const ReplaceGameSheet = ({game, onBack, onStart}: ReplaceGameSheetProps) => {
    const backRef = useRef<HTMLButtonElement>(null)
    return (
        <Modal isOpen={game !== null} onClose={onBack} initialFocusRef={backRef} isCentered={false}>
            <ModalOverlay bg={'rgba(16,11,0,.55)'}/>
            <ModalContent className={'sheetBox'} role={'alertdialog'} aria-labelledby={'replaceTitle'} aria-describedby={'replaceText'}
                          sx={{position: 'fixed', top: 'auto', bottom: 0, left: 0, right: 0, m: '0 auto', w: '100%', maxW: '30rem',
                              borderRadius: '22px 22px 0 0', boxShadow: 'none', p: '16px'}}>
                <h2 id={'replaceTitle'}>Start a new game?</h2>
                <p id={'replaceText'} className={'sub'}>{game ? abandonWarning(game) : ''}</p>
                <button ref={backRef} className={'btn pri'} onClick={onBack}>Back to my game</button>
                <button className={'btn sec'} onClick={onStart}>Start a new game</button>
            </ModalContent>
        </Modal>
    )
}
