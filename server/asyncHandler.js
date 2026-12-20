// Express 4 does not catch a rejected promise from an async route handler: it would end up as an unhandled
// rejection. This wraps a handler so any rejection is passed to the error middleware instead.
const asyncHandler = (handler) => (req, res, next) => {
    Promise.resolve()
        .then(() => handler(req, res, next))
        .catch(next)
}

module.exports = {asyncHandler}
