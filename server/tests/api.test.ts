import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../src/index.js';
import { buildSystemPrompt } from '../src/services/ai.js';
import { sanitizeFilename, verifyMagicBytes } from '../src/middleware/upload.js';
import { getModelsRegistry } from '../src/config/models.js';

const app = createApp();

describe('NOVA AI Backend Security & Contract Tests', () => {
  test('GET /api/health returns healthy status without exposing secrets', async () => {
    const res = await request(app).get('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.app, 'NOVA AI');
    assert.equal(JSON.stringify(res.body).includes('KEY'), false);
  });

  test('GET /api/config returns honest model availability across providers', async () => {
    const res = await request(app).get('/api/config');
    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.body.models));
    assert.ok(res.body.models.some((m: any) => m.provider === 'gemini'));
    assert.ok(res.body.models.some((m: any) => m.provider === 'openai'));
    assert.ok(res.body.models.some((m: any) => m.provider === 'anthropic'));
    assert.ok(res.body.languages.some((l: any) => l.code === 'hinglish'));
    const unconf = getModelsRegistry().find((m) => m.provider === 'anthropic');
    if (!process.env.ANTHROPIC_API_KEY) assert.equal(unconf?.available, false);
  });

  test('Protected routes enforce 401 without Bearer token', async () => {
    const endpoints: Array<['post' | 'get' | 'delete', string]> = [
      ['post', '/api/chat/stream'],
      ['post', '/api/images/generate'],
      ['post', '/api/documents/parse'],
      ['get', '/api/search?q=test'],
      ['delete', '/api/account'],
      ['get', '/api/admin/overview'],
    ];
    for (const [m, url] of endpoints) {
      const res = await request(app)[m](url).send({});
      assert.equal(res.status, 401, `${m.toUpperCase()} ${url} must require auth`);
    }
  });

  test('Upload validation sanitizes names and verifies magic bytes', () => {
    assert.equal(sanitizeFilename('../../secret.pdf'), 'secret.pdf');
    assert.equal(verifyMagicBytes(Buffer.from('%PDF-1.7'), 'application/pdf'), true);
    assert.equal(verifyMagicBytes(Buffer.from('MZfake'), 'application/pdf'), false);
    assert.equal(verifyMagicBytes(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]), 'image/png'), true);
    assert.equal(verifyMagicBytes(Buffer.from('a,b\n1,2'), 'text/csv'), true);
    assert.equal(verifyMagicBytes(Buffer.from([0x00, 0x01, 0x02, 0x03]), 'text/csv'), false);
  });

  test('System prompt respects Hinglish, Hindi, coding mode, memories, and web search', () => {
    const p = buildSystemPrompt({
      language: 'hinglish',
      mode: 'code',
      memories: ['Prefers TypeScript and Tailwind CSS'],
      webSearch: true,
    });
    assert.ok(p.includes('Hinglish'));
    assert.ok(p.includes('coding assistant'));
    assert.ok(p.includes('TypeScript'));
    assert.ok(p.includes('sourced facts'));
  });

  test('Supabase SQL migration defines all 11 required tables with RLS enabled', () => {
    const sql = fs.readFileSync(path.resolve('../supabase/migrations/001_initial_schema.sql'), 'utf8');
    const tables = [
      'users', 'profiles', 'conversations', 'messages', 'memories',
      'uploaded_files', 'generated_images', 'user_settings', 'usage_logs', 'subscriptions', 'admin_roles',
    ];
    for (const t of tables) {
      assert.ok(sql.includes(`create table if not exists public.${t}`), `Missing table ${t}`);
      assert.ok(sql.includes(`alter table public.${t} enable row level security`), `Missing RLS for ${t}`);
    }
  });
});
