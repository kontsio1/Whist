import {Alert, AlertDescription, AlertIcon, AlertTitle, Box, CloseButton, useToast} from "@chakra-ui/react";
import {t} from "../i18n";

type Toast = ReturnType<typeof useToast>

/** The red message that fades after 3 seconds. It is drawn here (not by Chakra's default) so that its Close button is in the chosen language. */
export const showError = (toast: Toast, title: string, description?: string) => toast({
    duration: 3000,
    render: ({onClose}) => (
        <Alert status={'error'} variant={'solid'} alignItems={'start'} borderRadius={'md'} boxShadow={'lg'} paddingEnd={8} textAlign={'start'} width={'auto'}>
            <AlertIcon/>
            <Box flex={1}>
                <AlertTitle>{title}</AlertTitle>
                {description && <AlertDescription display={'block'}>{description}</AlertDescription>}
            </Box>
            <CloseButton aria-label={t('common.close')} size={'sm'} position={'absolute'} insetEnd={1} top={1} onClick={onClose}/>
        </Alert>
    ),
})
