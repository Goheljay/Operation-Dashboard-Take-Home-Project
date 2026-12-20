import serverless from 'serverless-http';
import app from '../../server/app.js';

const baseHandler = serverless(app);
const FUNCTION_PREFIX = '/.netlify/functions/api';

export const handler = (event, context) => {
  // When Netlify rewrites /api/* -> /.netlify/functions/api/:splat, restore the /api prefix
  // so Express matches /api/data, /api/summary, and /api/quality identically to local dev.
  if (event?.path?.startsWith(FUNCTION_PREFIX)) {
    const suffix = event.path.slice(FUNCTION_PREFIX.length);
    return baseHandler({ ...event, path: `/api${suffix}` }, context);
  }
  return baseHandler(event, context);
};
