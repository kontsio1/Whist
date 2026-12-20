const test = require('node:test')
const assert = require('node:assert')
const {createSerialQueue} = require('../queue')
const {asyncHandler} = require('../asyncHandler')

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

test('queued jobs never overlap and keep their order', async () => {
    const enqueue = createSerialQueue()
    let running = 0, maxRunning = 0
    const order = []
    const job = (name, ms) => async () => {
        running++
        maxRunning = Math.max(maxRunning, running)
        await sleep(ms)
        order.push(name)
        running--
        return name
    }
    const results = await Promise.all([enqueue(job('a', 30)), enqueue(job('b', 5)), enqueue(job('c', 15))])
    assert.deepStrictEqual(results, ['a', 'b', 'c'])
    assert.deepStrictEqual(order, ['a', 'b', 'c'])
    assert.strictEqual(maxRunning, 1)
})

test('a failing job rejects only its own caller and the queue carries on', async () => {
    const enqueue = createSerialQueue()
    const failing = enqueue(async () => { throw new Error('boom') })
    const next = enqueue(async () => 'still works')
    await assert.rejects(failing, /boom/)
    assert.strictEqual(await next, 'still works')
    assert.strictEqual(await enqueue(async () => 'and later too'), 'and later too')
})

test('asyncHandler sends a rejection to next() instead of leaving it unhandled', async () => {
    const error = new Error('db down')
    const seen = await new Promise(resolve => asyncHandler(async () => { throw error })({}, {}, resolve))
    assert.strictEqual(seen, error)
    // a synchronous throw inside the handler is covered too
    const seenSync = await new Promise(resolve => asyncHandler(() => { throw error })({}, {}, resolve))
    assert.strictEqual(seenSync, error)
})

test('asyncHandler passes a successful handler through without calling next', async () => {
    let nextCalled = false
    const res = {sent: undefined, send(v) { this.sent = v }}
    await asyncHandler(async (req, r) => r.send('ok'))({}, res, () => { nextCalled = true })
    await sleep(5)
    assert.strictEqual(res.sent, 'ok')
    assert.strictEqual(nextCalled, false)
})
