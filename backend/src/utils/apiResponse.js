export function sendSuccess(res, { statusCode = 200, message = 'OK', data = null, meta = null } = {}) {
  const body = {
    success: true,
    message,
    data
  };
  if (meta) body.meta = meta;
  if (res.req?.requestId) body.requestId = res.req.requestId;
  return res.status(statusCode).json(body);
}

export function sendError(res, { statusCode = 500, code = 'INTERNAL_ERROR', message = 'Error', details = null } = {}) {
  const body = {
    success: false,
    error: {
      code,
      message,
      ...(details ? { details } : {})
    }
  };
  if (res.req?.requestId) body.requestId = res.req.requestId;
  return res.status(statusCode).json(body);
}
