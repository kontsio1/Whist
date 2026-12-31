import {defineStyle, defineStyleConfig, extendTheme} from "@chakra-ui/react";
// https://coolors.co/100b00-694873-97d8c4-dcccff-046865

const mainButton = defineStyle(()=> {
    return {
        bg: 'var(--accent-fill)',
        color: 'var(--on-fill)',
        margin: 1,
        px: 5,
        py: 6,
        minH: '44px',
        borderRadius: 'xl',
        whiteSpace: 'normal',
        textAlign: 'center',
        transition: 'transform 0.2s ease, box-shadow 0.2s ease',
        '&:hover': {
            transform: 'translateY(-1px)',
            boxShadow: 'lg',
            bgGradient: 'linear(to-r, var(--accent-2-fill), var(--accent-fill))'
        },
        _active: {
            transform: 'scale(0.98)',
        },
        _loading: { opacity: 0.8 },
    }
})
const secondaryButton = defineStyle(()=> {
    return {
        bg: 'brand.200',
        color: 'white',
        px: 5,
        py: 6,
        minH: '44px',
        borderRadius: 'xl',
        whiteSpace: 'normal',
        textAlign: 'center',
        transition: 'transform 0.2s ease, box-shadow 0.2s ease',
        '&:hover': {
            transform: 'translateY(-1px)',
            boxShadow: 'lg',
            bgGradient: 'linear(to-r, brand.200, brand.100)'
        },
        _active: {
            transform: 'scale(0.98)',
        },
    }
})
const addPlayerButton = defineStyle(()=> {
    return {
        color: 'var(--on-fill)',
        background: 'var(--accent-2-fill)',
        px: 5,
        py: 6,
        minH: '44px',
        borderRadius: 'xl',
        whiteSpace: 'normal',
        textAlign: 'center',
        transition: 'transform 0.2s ease, box-shadow 0.2s ease',
        '&:hover': {
            transform: 'translateY(-1px)',
            boxShadow: 'lg',
            bgGradient: 'linear(to-r, var(--pop), var(--accent-2-fill))'
        },
        _active: {
            transform: 'scale(0.98)',
        }
    }
})
const playerNameBadge = defineStyle(()=> {
    return {
        color: 'var(--on-fill)',
        bg: 'var(--accent-2-fill)',
        margin: 5,
    }
})

const buttonTheme = defineStyleConfig({
    variants: {
        main: mainButton,
        secondary: secondaryButton,
        custom: addPlayerButton,
    },
})
const badgeTheme = defineStyleConfig({
    variants: {
        main: playerNameBadge,
    },
})


export const theme = extendTheme({
    config: {
        initialColorMode: 'light',
        useSystemColorMode: false,
    },
    styles: {
        global: {
            body: {
                bg: 'var(--bg)',
                color: 'var(--text)',
            }
        }
    },
    colors: {
        brand: {
            100: "#046865",
            200: "#97d8c4",
            300: "#694873",
            400: "#dcccff",
            500: "#100b00",
        },
    },
    components: {
        Button: buttonTheme,
        Badge: badgeTheme
    }
})

