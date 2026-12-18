import React from 'react';
import {fireEvent, render, screen} from '@testing-library/react';
import {AddPlayerModal} from './AddPlayerModal';

const setup = (disabled: boolean) => {
    const addPlayer = jest.fn()
    render(<AddPlayerModal isOpen={true} onClose={jest.fn()} handleChange={jest.fn()} addPlayer={addPlayer}
                           disabled={disabled}/>)
    return {addPlayer, input: screen.getByPlaceholderText('Player name')}
}

test('Enter adds the player', () => {
    const {addPlayer, input} = setup(false)
    fireEvent.keyDown(input, {key: 'Enter'})
    expect(addPlayer).toHaveBeenCalledTimes(1)
})

test('Enter does nothing while the name is empty (button disabled)', () => {
    const {addPlayer, input} = setup(true)
    fireEvent.keyDown(input, {key: 'Enter'})
    expect(addPlayer).not.toHaveBeenCalled()
})

test('Enter that confirms an IME composition does not add the player', () => {
    const {addPlayer, input} = setup(false)
    fireEvent.keyDown(input, {key: 'Enter', isComposing: true})
    expect(addPlayer).not.toHaveBeenCalled()
})
