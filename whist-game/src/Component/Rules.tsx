import {Box, Flex, Heading, ListItem, Stack, Text, UnorderedList} from "@chakra-ui/react";
import {SettingsMenu} from "./SettingsMenu";
import {useT} from "../i18n";

export const Rules = () => {
    const {t} = useT()
    return (
        <Box className={'pageSection'}>
            <Flex align={'center'} justify={'center'} position={'relative'} px={'44px'}>
                <Heading textAlign={'center'}>{t('rulesPage.0')}</Heading>
                <SettingsMenu className={'smEnd'}/>
            </Flex>
            <Stack spacing={4} maxW={'4xl'} mx={'auto'}>
            <Text>{t('rulesPage.1')}</Text>
            <Heading size={'md'}>{t('rulesPage.2')}</Heading>
            <Text>{t('rulesPage.3')}</Text>
            <Text>{t('rulesPage.4')}</Text>
            <Text>{t('rulesPage.5')}</Text>
            <Heading size={'md'}>{t('rulesPage.6')}</Heading>
            <Text>{t('rulesPage.7')}</Text>
            <Heading size={'sm'}>{t('rulesPage.8')}</Heading>
            <Text>{t('rulesPage.9')}</Text>
            <Heading size={'md'}>{t('rulesPage.10')}</Heading>
            <Text>{t('rulesPage.11')}</Text>
            <Text>{t('rulesPage.12')}</Text>
            <Text>{t('rulesPage.13')}</Text>
            <Heading size={'md'}>{t('rulesPage.14')}</Heading>
            <Text>{t('rulesPage.15')}</Text>
            <Text>{t('rulesPage.16')}</Text>
            <Text>{t('rulesPage.17')}</Text>
            <Text>{t('rulesPage.18')}</Text>
            <Heading size={'md'}>{t('rulesPage.19')}</Heading>
            <UnorderedList pl={4} spacing={2}>
                <ListItem>{t('rulesPage.20')}</ListItem>
                <ListItem>{t('rulesPage.21')}</ListItem>
                <ListItem>{t('rulesPage.22')}</ListItem>
                <ListItem>{t('rulesPage.23')}</ListItem>
                <ListItem>{t('rulesPage.24')}</ListItem>
            </UnorderedList>
            </Stack>
        </Box>

    )
}