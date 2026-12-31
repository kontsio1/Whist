exports.handleCustomErrors = (err, req, res, next) => {
    if (err.msg !== undefined) {
        res.status( err.status ).send({ msg: err.msg });
    } else {
        next(err)
    }
};
// A body that is not valid JSON (or too large) is the caller's mistake, not a server fault.
exports.handleBadRequestBody = (err, req, res, next) => {
    if (err && err.type && /^entity\./.test(err.type)) {
        res.status(err.status || 400).send({ msg: "Invalid request body" });
    } else {
        next(err)
    }
};
exports.finalHandleErrors = (err, req, res, next) => {
    console.error("Request failed:", err && err.message ? err.message : err)
    res.status(500).send({ msg: "Server went bzz bzz..." + (err && err.msg) });
};
// Reached by any request no route answered (it used to be a three-argument error handler that never ran).
exports.handleWrongPath = (req, res) => {
    res.status(404).send({msg: 'Invalid url my friend'})
}
