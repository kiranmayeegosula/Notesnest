import type { Request, Response } from 'express';
import { handleApiRequest } from '../server.ts';

export default async function handler(req: Request, res: Response): Promise<void> {
  if (req.url && !req.url.startsWith('/api')) {
    req.url = `/api${req.url.startsWith('/') ? req.url : `/${req.url}`}`;
  }
  await handleApiRequest(req, res);
}
