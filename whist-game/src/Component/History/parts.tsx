import React from "react";
import {Link, useNavigate} from "react-router-dom";
import {SeatAvatar} from "../screenParts";
import {SettingsMenu} from "../SettingsMenu";
import "../screens.css";
import "./history.css";

/** The title bar of these screens: Back, a title and a small line under it. */
export const HistoryBar = ({title, sub, back}: { title: string, sub?: string, back: string | (() => void) }) => {
    const navigate = useNavigate()
    return (
        <div className={'hBar'}>
            <button className={'ib'} aria-label={'Back'} onClick={() => typeof back === 'string' ? navigate(back) : back()}>‹</button>
            <div className={'hTitle'}><b>{title}</b>{sub !== undefined && <span>{sub}</span>}</div>
            <SettingsMenu/>
        </div>
    )
}

/** Games | Players: the two sides of the History screen. */
export const HistoryTabs = ({on}: { on: 'games' | 'players' }) => (
    <div className={'hSeg'} role={'tablist'}>
        <Link className={on === 'games' ? 'on' : ''} to={'/history'} role={'tab'} aria-selected={on === 'games'}>Games</Link>
        <Link className={on === 'players' ? 'on' : ''} to={'/players'} role={'tab'} aria-selected={on === 'players'}>Players</Link>
    </div>
)

/** A player's round avatar; an anonymised player is grey. */
export const PlayerAvatar = ({name, id, anonymised}: { name: string, id: number, anonymised: boolean }) => (
    anonymised
        ? <span className={'av anon'} aria-hidden>{(Array.from(name)[0] ?? '?').toUpperCase()}</span>
        : <SeatAvatar name={name} seat={id}/>
)

/** What a screen shows while it loads and when the server cannot be reached. */
export const LoadState = ({state, retry, what}: { state: 'loading' | 'error', retry: () => void, what: string }) => (
    state === 'loading'
        ? <div className={'hEmpty'} role={'status'} aria-busy>Loading {what}…</div>
        : <div className={'hEmpty'} role={'alert'}><b>Can't load {what}</b>Check your connection. Nothing is lost.
            <button className={'btn pri'} onClick={retry}>Try again</button></div>
)
