import { v4 as uuidv4 } from 'uuid';

export function requestContext(req, res, next) {
  const requestId = req.headers['x-request-id'] || uuidv4();
  req.requestId = String(requestId);
  res.setHeader('X-Request-Id', req.requestId);
  req.reqMeta = {
    ipAddress: req.ip || req.socket?.remoteAddress || '',
    userAgent: req.headers['user-agent'] || '',
    requestId: req.requestId
  };
  next();
}
