import React from "react";

// One colour per seat, as in the approved start-screen designs.
const SEAT_COLORS = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)', 'var(--s6)']

export const SeatAvatar = ({name, seat, border}: { name: string, seat: number, border?: string }) => (
    <span className={'av'} aria-hidden style={{background: SEAT_COLORS[seat % SEAT_COLORS.length], border}}>
        {(Array.from(name)[0] ?? '?').toUpperCase()}
    </span>
)
