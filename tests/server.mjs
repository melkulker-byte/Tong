// Starts a real server on a fresh database, with stand-ins for the speech and tutor models.
import { execSync, spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const say = (line, at) => line.split(' ').map((word, i) => ({ word, start: at + i * .4, end: at + i * .4 + .3 }));

export async function start(port, db, env = {}) {
  const audioDir = mkdtempSync(join(tmpdir(), 'tong-test-'));
  // `asleep` answers 503 that many times. `hear` turns a WAV into words, `tutor` answers a request, `wrong` says what the blind check rejects.
  const ai = { hear: () => [], tutor: () => ({ fixes: [] }), wrong: /soy de acuerdo/, asked: [], failSpeech: 0, asleep: 0 };
  const models = createServer((req, res) => {
    const parts = []; req.on('data', d => parts.push(d)).on('end', () => {
      const send = (code, v) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(v)); };
      const reply = v => send(200, { choices: [{ message: { content: JSON.stringify(v) } }] });
      if (req.url.endsWith('/audio/transcriptions')) {
        if (ai.asleep-- > 0) return send(503, {});
        if (ai.failSpeech-- > 0) return send(500, {});
        let b = Buffer.concat(parts);
        if (req.headers['content-type'].includes('json')) { const body = JSON.parse(b); ai.asked.push(body); b = Buffer.from(body.input_audio.data, 'base64'); }
        return send(200, { words: ai.hear(b.subarray(b.indexOf('RIFF') + 44)) });
      }
      const body = JSON.parse(Buffer.concat(parts)); ai.asked.push(body);
      const text = body.messages[1].content;
      if (body.response_format.json_schema.name === 'verdicts') return reply({ sentences: [...text.matchAll(/^(\d+)\. (.+)$/gm)].map(([, n, line]) => ({ n: +n, note: '', verdict: ai.wrong.test(line) ? 'mistake' : 'regional' })) });
      reply(ai.tutor(body));
    });
  }).listen(0, '127.0.0.1');
  await new Promise(r => models.once('listening', r));
  const url = `http://127.0.0.1:${models.address().port}/v1`;
  const sql = (q, on = 'postgres') => execSync(`docker compose exec -T db psql -U tong -d ${on} -qtAc "${q}"`, { stdio: 'pipe', cwd: root, encoding: 'utf8' }).trim();
  sql(`DROP DATABASE IF EXISTS ${db} WITH (FORCE)`); sql(`CREATE DATABASE ${db}`);
  const run = more => spawn(join(root, 'target/debug/tong-server'), { cwd: root, stdio: 'inherit', env: { ...process.env, MATCHING: '', MATCHING_CODE: '', LISTEN: `127.0.0.1:${port}`, DATABASE_URL: `postgres://tong:tong-local@127.0.0.1:5433/${db}`, SPEECH_URL: url + (env.ROUTER ?? ''), TUTOR_URL: url + (env.ROUTER ?? ''), OPENROUTER_API_KEY: '', AUDIO_DIR: audioDir, LIVEKIT_URL: 'ws://127.0.0.1:7880', LIVEKIT_API_KEY: 'devkey', LIVEKIT_API_SECRET: 'secret', PUBLIC_URL: '', ...env, ...more } });
  let server = run();
  const origin = `http://127.0.0.1:${port}`;
  const up = async () => {
    for (let i = 0; i < 80; i++) { try { if ((await fetch(origin + '/api/health')).ok) return; } catch { await sleep(100); } }
    throw new Error('The server did not start. Is the database up, and is it built?');
  };
  await up();
  /** The same database with other settings. */
  const restart = async more => { const gone = new Promise(r => server.once('exit', r)); server.kill('SIGKILL'); await gone; server = run(more); await up(); };
  return { ai, origin, audioDir, sql: q => sql(q, db), restart, stop() { server.kill(); models.close(); } };
}
