import type { Request, Response } from 'express';
import { handleApiRequest } from '../server.ts';

type VercelRequest = Request & { _body?: boolean };

export default async function handler(req: VercelRequest, res: Response): Promise<void> {
  const parsedUrl = new URL(req.url || '/', 'http://notenest.local');
  const rewrittenPath = parsedUrl.searchParams.get('__path');

  if (rewrittenPath !== null) {
    parsedUrl.searchParams.delete('__path');
    const cleanPath = rewrittenPath.replace(/^\/+/, '');
    const qs = parsedUrl.searchParams.toString();
    req.url = `/api/${cleanPath}${qs ? `?${qs}` : ''}`;
  } else if (req.url && !req.url.startsWith('/api')) {
    req.url = `/api${req.url.startsWith('/') ? req.url : `/${req.url}`}`;
  }

  // If Vercel runtime pre-parsed JSON body before invoking Express, avoid re-reading consumed stream
  if (req.body !== undefined && !req._body) {
    req._body = true;
  }

  await handleApiRequest(req, res);
}
