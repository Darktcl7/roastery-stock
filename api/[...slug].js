import { handleApiRequest } from '../apiHandler.js';

export default async function handler(req, res) {
  try {
    return await handleApiRequest(req, res);
  } catch (err) {
    console.error('SERVERLESS_SLUG_ERROR:', err);
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: err.message || 'Internal Server Error' }));
  }
}
