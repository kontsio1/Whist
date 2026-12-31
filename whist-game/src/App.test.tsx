import React from 'react';
import {render, screen} from '@testing-library/react';
import {MemoryRouter} from 'react-router-dom';
import App from './App';

// The app is rendered without a server: the api module is replaced, and a request that never answers keeps the start
// screen in its loading state. (axios and d3 ship as ES modules: package.json lets Jest transform them.)
jest.mock('./api', () => ({__esModule: true, default: {get: () => new Promise(() => {}), post: () => new Promise(() => {})}}));

test('opens on the start screen', () => {
    render(<MemoryRouter><App/></MemoryRouter>);
    expect(screen.getByText('Whiiist')).toBeInTheDocument();
    expect(screen.getByRole('button', {name: 'New game'})).toBeInTheDocument();
});
