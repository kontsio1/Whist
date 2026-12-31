import React, {useRef} from "react";
import {Modal, ModalContent, ModalOverlay} from "@chakra-ui/react";
import {abandonWarning, SavedGame} from "../Utils/savedGame";
import {useT} from "../i18n";
import "./screens.css";

interface ReplaceGameSheetProps {
    game: SavedGame | null // the game in progress; null keeps the sheet closed (unless `open` says otherwise)
    onBack: () => void     // "Back to my game" (also Escape and a tap outside)
    onStart: () => void    // "Start a new game"
    // wording and visibility for other screens that replace the game in progress (Past games); the defaults are Home's
    open?: boolean
    title?: string
    text?: string
    backLabel?: string
    startLabel?: string
}

/** "Start a new game?": says the game in progress will be kept as abandoned, with "Back to my game" first and focused.
 *  Used by Home and Game setup. */
export const ReplaceGameSheet = ({game, onBack, onStart, open, title, text, backLabel, startLabel}: ReplaceGameSheetProps) => {
    const {t} = useT()
    const backRef = useRef<HTMLButtonElement>(null)
    return (
        <Modal isOpen={open ?? game !== null} onClose={onBack} initialFocusRef={backRef} isCentered={false}>
            <ModalOverlay bg={'var(--scrim)'}/>
            <ModalContent className={'sheetBox'} role={'alertdialog'} aria-labelledby={'replaceTitle'} aria-describedby={'replaceText'}
                          sx={{position: 'fixed', top: 'auto', bottom: 0, left: 0, right: 0, m: '0 auto', w: '100%', maxW: '30rem',
                              borderRadius: '22px 22px 0 0', boxShadow: '0 0 0 1px var(--edge)', p: '16px'}}>
                <h2 id={'replaceTitle'}>{title ?? t('replace.title')}</h2>
                <p id={'replaceText'} className={'sub'}>{text ?? (game ? abandonWarning(game) : '')}</p>
                <button ref={backRef} className={'btn pri'} onClick={onBack}>{backLabel ?? t('replace.back')}</button>
                <button className={'btn sec'} onClick={onStart}>{startLabel ?? t('replace.start')}</button>
            </ModalContent>
        </Modal>
    )
}
