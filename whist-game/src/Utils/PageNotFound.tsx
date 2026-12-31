import React from "react";
import {Link} from "react-router-dom";
import {SettingsMenu} from "../Component/SettingsMenu";
import "./pageNotFound.css";

/** The three texts of the screen, all in one place so they are easy to translate. */
export const PAGE_NOT_FOUND_TEXT = {
    title: 'WRONG TURN',
    message: "You've wandered past the last table. Nothing out here but trumps and tumbleweed.",
    home: 'TAKE ME HOME',
}

/** "Neon night": the screen for an address that does not exist. Dark mode gets the spotlight look (white 4s, pink
 *  spade, a pool of light, a flickering sign); light mode the daylight glow. The colours come from the theme
 *  variables (--nf-*), so it follows the Light / Dark setting; the spade tips over now and then, and the flicker
 *  only shows in dark. All movement stops with reduced motion. */
export const PageNotFound = () => (
    <main className={'pnf'}>
        <SettingsMenu className={'smCorner'}/>
        <h1 className={'pnfTitle'}>{PAGE_NOT_FOUND_TEXT.title}</h1>
        <div>
            <div className={'pnfSign'} role={'img'} aria-label={'404'}>
                <span aria-hidden={'true'}>4</span><span className={'pnfSuit'} aria-hidden={'true'}>{'\u2660\uFE0E'}</span><span aria-hidden={'true'}>4</span>
            </div>
            <div className={'pnfPool'} aria-hidden={'true'}/>
        </div>
        <p className={'pnfSay'}>{PAGE_NOT_FOUND_TEXT.message}</p>
        <Link to={'/'} className={'pnfBtn'}>{PAGE_NOT_FOUND_TEXT.home}</Link>
    </main>
)
