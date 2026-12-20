// Hammers the API: N players, R rounds. For each round all players' calls are posted at once, then all tricks at
// once, calls and tricks of different rounds overlap, and every cell is written twice. Prints status counts and
// whether the server is still alive. Usage: node hammer.js <rounds> <players> [concurrentRounds]
const http = require('http')
const [R, N, OVERLAP] = [Number(process.argv[2] || 10), Number(process.argv[3] || 4), Number(process.argv[4] || 1)]
const call = (method, path, body) => new Promise(resolve => {
    const data = body ? JSON.stringify(body) : null
    const req = http.request({host: '127.0.0.1', port: 8111, path: '/api' + path, method,
        headers: {'content-type': 'application/json', ...(data ? {'content-length': Buffer.byteLength(data)} : {})}, agent: false},
        res => { let b = ''; res.on('data', c => b += c); res.on('end', () => resolve({status: res.statusCode, body: b})) })
    req.on('error', e => resolve({status: 'ERR ' + e.code, body: ''}))
    if (data) req.write(data)
    req.end()
})
const safe = t => { try { return JSON.parse(t) } catch (e) { return 'not json' } }
const names = Array.from({length: N}, (_, i) => ({username: 'P' + (i + 1)}))
const counts = {}
const tally = r => { counts[r.status] = (counts[r.status] || 0) + 1; return r }
;(async () => {
    await call('POST', '/users', names)
    await call('POST', '/dealer', {firstToDeal: 1})
    const dealer = JSON.parse((await call('GET', '/dealer')).body || '[]')
    if (!Array.isArray(dealer) || !dealer.length) { console.log(JSON.stringify({error: 'no dealer table (server down?)', statuses: counts})); return }
    const rounds = Math.min(R, dealer.length)
    const doRound = async r => {
        const c = dealer[r - 1].cards
        const posts = []
        for (let p = 1; p <= N; p++) {
            const v = Math.floor(Math.random() * (c + 1))
            posts.push(call('POST', '/call', {roundNo: r, ['player' + p]: v}).then(tally))
            posts.push(call('POST', '/call', {roundNo: r, ['player' + p]: v}).then(tally)) // same cell twice
        }
        await Promise.all(posts)
        const tposts = []
        for (let p = 1; p <= N; p++) {
            const v = Math.floor(Math.random() * (c + 1))
            tposts.push(call('POST', '/trick', {roundNo: r, ['player' + p]: v}).then(tally))
            tposts.push(call('GET', '/scores').then(tally))
        }
        await Promise.all(tposts)
    }
    if (OVERLAP > 1) { // several rounds at once, writes may arrive before the row they update exists
        for (let r = 1; r <= rounds; r += OVERLAP) await Promise.all(Array.from({length: Math.min(OVERLAP, rounds - r + 1)}, (_, k) => doRound(r + k)))
    } else for (let r = 1; r <= rounds; r++) await doRound(r)
    await new Promise(r => setTimeout(r, 1500))
    const alive = await call('GET', '/')
    const calls = safe((await call('GET', '/calls')).body), scores = safe((await call('GET', '/scores')).body)
    console.log(JSON.stringify({rounds, players: N, statuses: counts, serverAlive: alive.status, callRows: Array.isArray(calls) ? calls.length : calls, scoreRows: Array.isArray(scores) ? scores.length : scores}))
})()
