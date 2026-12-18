import {Award, AwardId} from "../../Utils/gameStats";

// All the wording of the statistics screen's awards and tendency lines lives here, so the tone is easy to change
// (for example to make the awards drier, edit `title` and `detail` below; `icon` is an emoji or empty string).

interface AwardCopy {
    icon: string
    title: string
    gradient: string
    detail: (a: Award) => string
}

const times = (n: number) => `${n} time${n === 1 ? '' : 's'}`

export const AWARD_COPY: Record<AwardId, AwardCopy> = {
    streak: {
        icon: '\u{1F525}', title: 'Streak king', gradient: 'linear-gradient(135deg,#100b00,#3d2f33)',
        detail: a => `${a.value} exact calls in a row`,
    },
    sharpshooter: {
        icon: '\u{1F3AF}', title: 'Sharpshooter', gradient: 'linear-gradient(135deg,#046865,#0b8a85)',
        detail: a => `${Math.round(a.value * 100)}% of calls were exact`,
    },
    boldest: {
        icon: '\u{1F981}', title: 'Boldest bidder', gradient: 'linear-gradient(135deg,#694873,#8b62a0)',
        detail: a => `Calls ${a.value.toFixed(1)} above what they win`,
    },
    safe: {
        icon: '\u{1F634}', title: 'Plays it safe', gradient: 'linear-gradient(135deg,#1f7560,#2f8f77)',
        detail: a => `Calls ${a.value.toFixed(1)} below what they win`,
    },
    unlucky: {
        icon: '\u{1F62C}', title: 'So unlucky', gradient: 'linear-gradient(135deg,#8a5a14,#b7791f)',
        detail: a => `Missed the call by just one, ${times(a.value)}`,
    },
    bestRound: {
        icon: '\u26A1', title: 'Best round', gradient: 'linear-gradient(135deg,#5b45a8,#7a62c9)',
        detail: a => `${a.value} points in round ${a.round}`,
    },
}

/** "Ann", "Ann & Ben" or "Ann & 2 others". */
export const winnerLabel = (names: string[], winners: number[]): string =>
    winners.length <= 2 ? winners.map(w => names[w]).join(' & ') : `${names[winners[0]]} & ${winners.length - 1} others`

/** A signed number for a gap: "+0.31", "-1.20" (a real minus sign) or "0.00" when it rounds to nothing. */
export const signed = (x: number, digits = 2): string => {
    const text = Math.abs(x).toFixed(digits)
    return Number(text) === 0 ? text : `${x > 0 ? '+' : '\u2212'}${text}`
}

export const tendencyLabel = (name: string, gap: number): string =>
    gap > 0.15 ? `${name} aims high` : gap < -0.15 ? `${name} plays it safe` : `${name} reads the table well`
