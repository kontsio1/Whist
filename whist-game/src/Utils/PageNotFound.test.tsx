import React from "react";
import {fireEvent, render, screen} from "@testing-library/react";
import {MemoryRouter, Route, Routes} from "react-router-dom";
import {PAGE_NOT_FOUND_TEXT, PageNotFound} from "./PageNotFound";

const renderAt = (path: string) => render(
    <MemoryRouter initialEntries={[path]}>
        <Routes>
            <Route path="/" element={<div>start screen</div>}/>
            <Route path="*" element={<PageNotFound/>}/>
        </Routes>
    </MemoryRouter>
)

describe('PageNotFound', () => {
    it('shows the three texts, the 404 sign and the settings menu', () => {
        renderAt('/nowhere')
        expect(screen.getByRole('heading', {name: PAGE_NOT_FOUND_TEXT.title})).toBeInTheDocument()
        expect(screen.getByText(PAGE_NOT_FOUND_TEXT.message)).toBeInTheDocument()
        expect(screen.getByRole('link', {name: PAGE_NOT_FOUND_TEXT.home})).toBeInTheDocument()
        expect(screen.getByRole('img', {name: '404'})).toBeInTheDocument()
        expect(screen.getByRole('button', {name: 'Settings'})).toBeInTheDocument()
    })

    it('takes you to the start screen', () => {
        renderAt('/nowhere')
        fireEvent.click(screen.getByRole('link', {name: PAGE_NOT_FOUND_TEXT.home}))
        expect(screen.getByText('start screen')).toBeInTheDocument()
    })
})
