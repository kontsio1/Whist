import React from "react";
import {fireEvent, render, screen} from "@testing-library/react";
import {MemoryRouter, Route, Routes} from "react-router-dom";
import {PageNotFound} from "./PageNotFound";
import {en} from "../i18n/en";

const PAGE_NOT_FOUND_TEXT = {title: en['notFound.title'] as string, message: en['notFound.message'] as string, home: en['notFound.home'] as string}

const renderAt = (path: string) => render(
    <MemoryRouter initialEntries={[path]}>
        <Routes>
            <Route path="/" element={<div>start screen</div>}/>
            <Route path="*" element={<PageNotFound/>}/>
        </Routes>
    </MemoryRouter>
)

describe('PageNotFound', () => {
    it('shows the three texts, and the 404 sign', () => {
        renderAt('/nowhere')
        expect(screen.getByRole('heading', {name: PAGE_NOT_FOUND_TEXT.title})).toBeInTheDocument()
        expect(screen.getByText(PAGE_NOT_FOUND_TEXT.message)).toBeInTheDocument()
        expect(screen.getByRole('link', {name: PAGE_NOT_FOUND_TEXT.home})).toBeInTheDocument()
        expect(screen.getByRole('img', {name: '404'})).toBeInTheDocument()
        expect(screen.queryByRole('button', {name: 'Settings'})).toBeNull() // Theme and Language live on the main menu only
    })

    it('takes you to the start screen', () => {
        renderAt('/nowhere')
        fireEvent.click(screen.getByRole('link', {name: PAGE_NOT_FOUND_TEXT.home}))
        expect(screen.getByText('start screen')).toBeInTheDocument()
    })
})
