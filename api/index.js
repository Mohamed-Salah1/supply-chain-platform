// Vercel serverless entry: every /api/* request is rewritten here (see vercel.json). No state lives in the function:
// data comes from Supabase on every request, with a short in-memory cache per warm instance.
import { app } from '../server/src/app.js';
export default app;
