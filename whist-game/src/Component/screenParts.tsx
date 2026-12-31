import React from "react";
import {Link} from "react-router-dom";
import {useT} from "../i18n";

// One colour per seat, as in the approved start-screen designs.
const SEAT_COLORS = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)', 'var(--s6)']

export const SeatAvatar = ({name, seat, border}: { name: string, seat: number, border?: string }) => (
    <span className={'av'} aria-hidden style={{background: SEAT_COLORS[seat % SEAT_COLORS.length], border}}>
        {(Array.from(name)[0] ?? '?').toUpperCase()}
    </span>
)

/** The three bars of the menu icon (the game screen draws the same icon). */
export const MenuIcon = () => (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"
         strokeLinejoin="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/></svg>
)

/** The menu icon at the top left of New game, Past games and Statistics: goes to the main menu. */
export const MenuLink = ({className}: { className?: string }) => {
    const {t} = useT()
    return <Link to={'/'} className={className} aria-label={t('game.menu')}><MenuIcon/></Link>
}
