// Runs async jobs strictly one after another. A job that fails rejects only its own caller: the queue goes on.
const createSerialQueue = () => {
    let tail = Promise.resolve()
    return (job) => {
        const run = tail.then(job)
        tail = run.catch(() => {})
        return run
    }
}

module.exports = {createSerialQueue}
