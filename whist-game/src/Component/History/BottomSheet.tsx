import React from "react";
import {Modal, ModalContent, ModalOverlay} from "@chakra-ui/react";
import "../screens.css";
import "./history.css";

interface BottomSheetProps {
    title: string
    onClose: () => void
    initialFocusRef?: React.RefObject<HTMLElement>
    dark?: boolean
    alert?: boolean          // a confirmation ("alertdialog") rather than a plain picker
    children: React.ReactNode
}

/** A sheet from the bottom of the screen on a dark scrim (the one ReplaceGameSheet uses): Escape and a tap outside close it. */
export const BottomSheet = ({title, onClose, initialFocusRef, dark, alert, children}: BottomSheetProps) => (
    <Modal isOpen onClose={onClose} initialFocusRef={initialFocusRef} isCentered={false}>
        <ModalOverlay bg={'var(--scrim)'}/>
        <ModalContent className={`sheetBox ${dark ? 'dark' : ''}`} role={alert ? 'alertdialog' : 'dialog'} aria-label={title}
                      sx={{position: 'fixed', top: 'auto', bottom: 0, left: 0, right: 0, m: '0 auto', w: '100%', maxW: '30rem',
                          maxH: 'calc(100dvh - 12px)', overflowY: 'auto', borderRadius: '22px 22px 0 0', boxShadow: '0 0 0 1px var(--edge)', p: '16px'}}>
            {children}
        </ModalContent>
    </Modal>
)
