import {classifyGesture} from "./useStageGestures";

describe('classifyGesture', () => {
    it('swipes back to the left by default direction', () => {
        expect(classifyGesture(-120, 10, false, 'left')).toBe('swipe-back')
        expect(classifyGesture(120, 10, false, 'left')).toBe('none')
    })

    it('swipes back to the right when that is the setting', () => {
        expect(classifyGesture(120, 10, false, 'right')).toBe('swipe-back')
        expect(classifyGesture(-120, 10, false, 'right')).toBe('none')
    })

    it('needs a long, mostly horizontal drag', () => {
        expect(classifyGesture(-40, 0, false, 'left')).toBe('none')
        expect(classifyGesture(-100, 90, false, 'left')).toBe('none')
    })

    it('taps on empty space but not on buttons or the number grid', () => {
        expect(classifyGesture(2, 3, false)).toBe('tap')
        expect(classifyGesture(2, 3, true)).toBe('none')
    })
})
