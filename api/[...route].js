/* Vercel Node.js serverless entry for the ImportGuard Hono API when the
 * Vercel project Root Directory is the repository root.
 */
import { getRequestListener } from '@hono/node-server';
import { getVercelApp } from '../fullstack/backend/src/vercel-app.js';

export const config = { maxDuration: 60 };

let listenerPromise = null;

function getListener() {
  if (!listenerPromise) {
    listenerPromise = getVercelApp().then((app) => getRequestListener(app.fetch));
  }
  return listenerPromise;
}

export default function vercelApi(req, res) {
  getListener()
    .then((listener) => listener(req, res))
    .catch((err) => {
      console.error('ImportGuard API failed to start:', err);
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify({
          message: 'The ImportGuard API is not configured. Add DATABASE_URL and BLOB_READ_WRITE_TOKEN in the Vercel project.',
        }));
      } else {
        res.end();
      }
    });
}
