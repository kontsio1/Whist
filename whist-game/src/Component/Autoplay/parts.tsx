import {ReactNode} from "react";

export const Icon = ({name}: {name: 'lock' | 'info' | 'check' | 'stop' | 'back' | 'table'}) => {
    const paths: Record<string, ReactNode> = {
        lock: <><rect x="5" y="11" width="14" height="9" rx="2.5"/><path d="M8 11V8a4 4 0 018 0v3"/></>,
        info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></>,
        check: <><circle cx="12" cy="12" r="9"/><path d="M8 12.5l3 3 5-6"/></>,
        stop: <><circle cx="12" cy="12" r="9"/><path d="M8 8l8 8"/></>,
        back: <path d="M15 5l-7 7 7 7"/>,
        table: <><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 10h18M9 4v16"/></>
    }
    return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"
             strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>
    )
}

// a round badge with the player's initial; the colour follows the seat so a player keeps theirs all game
export const Avatar = ({name, player, small}: {name: string, player: number, small?: boolean}) => (
    <div className={`apAvatar p${player % 4}${small ? ' sm' : ''}`} aria-hidden="true">{name.charAt(0).toUpperCase()}</div>
)

export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`
