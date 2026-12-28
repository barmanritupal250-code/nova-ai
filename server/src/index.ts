import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env, getProviderStatus } from './config/env.js';
import { apiLimiter } from './middleware/auth.js';
import { apiRouter } from './routes/api.js';

export function createApp() {
  const app = express();
  if (env.trustProxy) app.set('trust proxy', 1);

  app.use(helmet());
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin || !env.isProd || env.corsOrigins.includes(origin)) return cb(null, true);
        return cb(new Error('Not allowed by CORS'));
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '16mb' }));

  app.use('/api', apiLimiter, apiRouter);
  app.use('/api/*', (_req, res) => res.status(404).json({ error: 'API route not found.' }));

  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const status = err.status || 500;
    if (status >= 500) console.error('[NOVA AI Error]', err.message);
    res.status(status).json({ error: env.isProd && status >= 500 ? 'Internal server error.' : err.message });
  });

  return app;
}

const app = createApp();
const isMain = process.argv[1]?.endsWith('index.ts') || process.argv[1]?.endsWith('index.js');
if (isMain) {
  app.listen(env.port, '0.0.0.0', () => {
    const p = getProviderStatus();
    console.log(`\n✨ NOVA AI API running on http://localhost:${env.port}`);
    console.log(`   Supabase: ${p.supabase ? '✅' : '⚠️ not configured'} | Gemini: ${p.gemini ? '✅' : '⚠️'} | OpenAI: ${p.openai ? '✅' : '⚠️'} | Anthropic: ${p.anthropic ? '✅' : '⚠️'}\n`);
  });
}
