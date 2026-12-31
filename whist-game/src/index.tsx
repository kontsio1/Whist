import React from 'react';
import ReactDOM from 'react-dom/client';
import './theme.css';
import './index.css';
import App from './App';
import reportWebVitals from './reportWebVitals';
import {HashRouter} from "react-router-dom";
import {ChakraProvider, useColorMode} from "@chakra-ui/react";
import {theme} from "./Utils/styles";
import {currentTheme, useTheme} from "./Utils/theme";
import {LanguageProvider} from "./i18n";


/** Chakra keeps its own colour mode (its modals, tabs and skeletons have light and dark looks): it follows the app's theme.
 *  The app is the one place that stores the pick, so Chakra's own saving is switched off. */
const colorModeManager = {type: 'localStorage' as const, get: () => currentTheme(), set: () => undefined}

const ThemeSync = () => {
    const {theme: shown} = useTheme()
    const {setColorMode} = useColorMode()
    React.useEffect(() => setColorMode(shown), [shown, setColorMode])
    return null
}

const root = ReactDOM.createRoot(
    document.getElementById('root') as HTMLElement
);
root.render(
    <React.StrictMode>
        {/*<HashRouter basename={process.env.PUBLIC_URL}>*/}
            <HashRouter>
            <ChakraProvider theme={theme} colorModeManager={colorModeManager}>
                <ThemeSync/>
                <LanguageProvider>
                    <App/>
                </LanguageProvider>
            </ChakraProvider>
        </HashRouter>
    </React.StrictMode>
);

// If you want to start measuring performance in your app, pass a function
// to log results (for example: reportWebVitals(console.log))
// or send to an analytics endpoint. Learn more: https://bit.ly/CRA-vitals
reportWebVitals();
