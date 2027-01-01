import React from "react";
import {t} from "../../i18n";

// TEMPORARY: replaced by part B (Medals). Until then the cabinet shows nine empty medals; part B draws the real ones
// from `medalProgress(playerId, games)` and opens the cabinet page.
const NINE = Array.from({length: 9}, (_, i) => i)

/** The medal area of the landing and of a career page: nine medals, all empty for now. */
export const MedalCabinet = ({title = t('hub.medals')}: { title?: string }) => (
    <section className={'card hubMedals'} aria-label={title}>
        <div className={'hubMedalsHead'}><b>{title}</b><span>{t('hub.medalsSoon')}</span></div>
        <div className={'hubMedalRow'} aria-hidden>{NINE.map(i => <i key={i}/>)}</div>
    </section>
)
