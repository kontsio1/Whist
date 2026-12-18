import {Icon} from "@chakra-ui/react";
import {InfoIcon, NotAllowedIcon, WarningTwoIcon} from "@chakra-ui/icons";
import {motion} from "framer-motion";
import {CSSProperties, ReactNode} from "react";

export type RuleTone = 'error' | 'warn' | 'info'

// Chakra's colour variables, so the notes follow the theme
const tones = {
    error: {bg: 'red-50', border: 'red-300', color: 'red-800', icon: NotAllowedIcon},
    warn: {bg: 'orange-50', border: 'orange-300', color: 'orange-800', icon: WarningTwoIcon},
    info: {bg: 'teal-50', border: 'teal-200', color: 'teal-800', icon: InfoIcon},
}
const token = (name: string) => `var(--chakra-colors-${name})`

interface RuleNoteProps {
    tone: RuleTone
    children: ReactNode
    // change this number to make an error note shake again (the player tried the forbidden thing once more)
    attention?: number
    compact?: boolean
}

// A small card that says which rule is in play or broken. It slides in and out, so put it inside AnimatePresence.
export const RuleNote = ({tone, children, attention = 0, compact = false}: RuleNoteProps) => {
    const style = tones[tone]
    const box: CSSProperties = {
        background: token(style.bg), color: token(style.color),
        border: `1px solid ${token(style.border)}`, borderLeft: `4px solid ${token(style.border)}`,
        borderRadius: 12, padding: compact ? '6px 12px' : '10px 12px', fontSize: compact ? '0.875rem' : '1rem',
        width: '100%', textAlign: 'left',
    }
    return (
        <motion.div
            role={tone === 'error' ? 'alert' : 'status'}
            initial={{opacity: 0, y: -8, scale: 0.97}}
            animate={{opacity: 1, y: 0, scale: 1}}
            exit={{opacity: 0, y: -8, scale: 0.97}}
            transition={{duration: 0.2}}
            layout
            style={box}
        >
            <motion.div key={attention} animate={attention > 0 ? {x: [0, -6, 6, -4, 4, 0]} : undefined}
                        transition={{duration: 0.4}} style={{display: 'flex', alignItems: 'center', gap: 10}}>
                <Icon as={style.icon} flexShrink={0}/>
                <span>{children}</span>
            </motion.div>
        </motion.div>
    )
}
