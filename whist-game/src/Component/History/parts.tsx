import React from "react";
import {Link, useNavigate} from "react-router-dom";
import {Key, t, useT} from "../../i18n";
import {SeatAvatar} from "../screenParts";
import {SettingsMenu} from "../SettingsMenu";
import "../screens.css";
import "./history.css";

/** The title bar of these screens: Back, a title and a small line under it. */
export const HistoryBar = ({title, sub, back}: { title: string, sub?: string, back: string | (() => void) }) => {
    const navigate = useNavigate()
    useT()
    return (
        <div className={'hBar'}>
            <button className={'ib'} aria-label={t('common.back')} onClick={() => typeof back === 'string' ? navigate(back) : back()}>‹</button>
            <div className={'hTitle'}><b>{title}</b>{sub !== undefined && <span>{sub}</span>}</div>
            <SettingsMenu/>
        </div>
    )
}

/** Games | Players: the two sides of the History screen. */
export const HistoryTabs = ({on}: { on: 'games' | 'players' }) => (
    <div className={'hSeg'} role={'tablist'}>
        <Link className={on === 'games' ? 'on' : ''} to={'/history'} role={'tab'} aria-selected={on === 'games'}>{t('hist.tabGames')}</Link>
        <Link className={on === 'players' ? 'on' : ''} to={'/players'} role={'tab'} aria-selected={on === 'players'}>{t('nav.players')}</Link>
    </div>
)

/** A player's round avatar; an anonymised player is grey. */
export const PlayerAvatar = ({name, id, anonymised}: { name: string, id: number, anonymised: boolean }) => (
    anonymised
        ? <span className={'av anon'} aria-hidden>{(Array.from(name)[0] ?? '?').toUpperCase()}</span>
        : <SeatAvatar name={name} seat={id}/>
)

/** What a screen shows while it loads and when the server cannot be reached. */
export const LoadState = ({state, retry, what}: { state: 'loading' | 'error', retry: () => void, what: 'round' | 'player' | 'players' }) => (
    state === 'loading'
        ? <div className={'hEmpty'} role={'status'} aria-busy>{t(`hist.loading.${what}` as Key)}</div>
        : <div className={'hEmpty'} role={'alert'}><b>{t(`hist.cantLoad.${what}` as Key)}</b>{t('hist.checkConn')}
            <button className={'btn pri'} onClick={retry}>{t('common.tryAgain')}</button></div>
)
