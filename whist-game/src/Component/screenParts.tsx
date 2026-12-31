import React from "react";

// One colour per seat, as in the approved start-screen designs.
const SEAT_COLORS = ['#046865', '#694873', '#2e8f77', '#7a62c9', '#9c5b17', '#3d2f33']

export const SeatAvatar = ({name, seat, border}: { name: string, seat: number, border?: string }) => (
    <span className={'av'} aria-hidden style={{background: SEAT_COLORS[seat % SEAT_COLORS.length], border}}>
        {(Array.from(name)[0] ?? '?').toUpperCase()}
    </span>
)
