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
const names = Array.from({length: N}, (_, i) => 'P' + (i + 1))
const counts = {}
const tally = r => { counts[r.status] = (counts[r.status] || 0) + 1; return r }
;(async () => {
    const made = await call('POST', '/games', {players: names, firstToDeal: 1})
    const game = safe(made.body)
    if (made.status !== 201 || !Array.isArray(game.rounds)) { console.log(JSON.stringify({error: 'no game (server down?)', statuses: counts})); return }
    const base = '/games/' + game.id
    const rounds = Math.min(R, game.rounds.length)
    const doRound = async r => {
        const c = game.rounds[r - 1].cards
        const posts = []
        for (let p = 1; p <= N; p++) {
            const v = Math.floor(Math.random() * (c + 1))
            posts.push(call('POST', base + '/call', {roundNo: r, ['player' + p]: v}).then(tally))
            posts.push(call('POST', base + '/call', {roundNo: r, ['player' + p]: v}).then(tally)) // same cell twice
        }
        await Promise.all(posts)
        const tposts = []
        for (let p = 1; p <= N; p++) {
            const v = Math.floor(Math.random() * (c + 1))
            tposts.push(call('POST', base + '/trick', {roundNo: r, ['player' + p]: v}).then(tally))
            tposts.push(call('GET', base).then(tally))
        }
        await Promise.all(tposts)
    }
    if (OVERLAP > 1) { // several rounds at once, writes may arrive before the row they update exists
        for (let r = 1; r <= rounds; r += OVERLAP) await Promise.all(Array.from({length: Math.min(OVERLAP, rounds - r + 1)}, (_, k) => doRound(r + k)))
    } else for (let r = 1; r <= rounds; r++) await doRound(r)
    await new Promise(r => setTimeout(r, 1500))
    const alive = await call('GET', '/')
    const detail = safe((await call('GET', base)).body)
    const scored = Array.isArray(detail.rounds) ? detail.rounds.filter(r => r.entries.every(e => e.score !== null)).length : detail
    console.log(JSON.stringify({rounds, players: N, statuses: counts, serverAlive: alive.status, scoredRounds: scored}))
})()
