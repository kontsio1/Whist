import {Award, AwardId} from "../../Utils/gameStats";
import {formatNumber, Key, t} from "../../i18n";

// All the wording of the statistics screen's awards and tendency lines lives here, so the tone is easy to change
// (for example to make the awards drier, edit `title` and `detail` below; `icon` is an emoji or empty string).

interface AwardCopy {
    icon: string
    title: string
    gradient: string
    detail: (a: Award) => string
}

// the title is read through a getter so that it follows the chosen language
const copy = (id: AwardId, icon: string, gradient: string, detail: (a: Award) => string): AwardCopy =>
    ({icon, gradient, detail, get title() { return t(`award.${id}` as Key) }})

export const AWARD_COPY: Record<AwardId, AwardCopy> = {
    streak: copy('streak', '\u{1F525}', 'linear-gradient(135deg,#100b00,#3d2f33)',
        a => t('award.streak.detail', {count: a.value})),
    sharpshooter: copy('sharpshooter', '\u{1F3AF}', 'linear-gradient(135deg,#046865,#067a76)',
        a => t('award.sharpshooter.detail', {pct: Math.round(a.value * 100)})),
    boldest: copy('boldest', '\u{1F981}', 'linear-gradient(135deg,#694873,#8b62a0)',
        a => t('award.boldest.detail', {value: formatNumber(a.value, 2)})),
    safe: copy('safe', '\u{1F634}', 'linear-gradient(135deg,#1f7560,#26806a)',
        a => t('award.safe.detail', {value: formatNumber(a.value, 2)})),
    unlucky: copy('unlucky', '\u{1F62C}', 'linear-gradient(135deg,#8a5a14,#9a6516)',
        a => t('award.unlucky.detail', {count: a.value})),
    bestRound: copy('bestRound', '\u26A1', 'linear-gradient(135deg,#5b45a8,#7560c2)',
        a => t('award.bestRound.detail', {points: a.value, round: a.round ?? ''})),
}

/** "Ann", "Ann & Ben" or "Ann & 2 others". */
export const winnerLabel = (names: string[], winners: number[]): string =>
    winners.length <= 2 ? winners.map(w => names[w]).join(' & ') : t('award.others', {name: names[winners[0]], count: winners.length - 1})

/** A signed number for a gap: "+0.31", "-1.20" (a real minus sign) or "0.00" when it rounds to nothing. */
export const signed = (x: number, digits = 2): string => {
    const text = Math.abs(x).toFixed(digits)
    const shown = formatNumber(Math.abs(x), digits)
    return Number(text) === 0 ? shown : `${x > 0 ? '+' : '\u2212'}${shown}`
}

export const tendencyLabel = (name: string, gap: number): string =>
    t(gap > 0.15 ? 'tendency.high' : gap < -0.15 ? 'tendency.safe' : 'tendency.table', {name})
