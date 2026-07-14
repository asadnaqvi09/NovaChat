function success(res, data = null, statusCode = 200) {
  return res.status(statusCode).json({
    success: true,
    data,
    error: null,
  });
}

function failure(res, message, statusCode = 400, code = 'ERROR', details = null) {
  return res.status(statusCode).json({
    success: false,
    data: null,
    error: { message, code, details },
  });
}

module.exports = { success, failure };
