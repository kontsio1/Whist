import React from 'react';
import {render, screen} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import App from './App';

// The app is rendered without a server: the api module is replaced, and a request that never answers keeps the start
// screen in its loading state. (axios and d3 ship as ES modules: package.json lets Jest transform them.)
jest.mock('./api', () => ({__esModule: true, default: {get: () => new Promise(() => {}), post: () => new Promise(() => {})}}));

test('opens on the main menu', () => {
    render(<MemoryRouter><App/></MemoryRouter>);
    expect(screen.getByText('♠ WHIST')).toBeInTheDocument();
    expect(screen.getByRole('status', {name: 'Loading…'})).toBeInTheDocument(); // the cards wait for the server
});
