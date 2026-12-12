// Runs the Playwright suite against a throwaway in-memory MongoDB.
// A fresh mongod per run means the collections are empty before every E2E run.
import { spawn } from 'node:child_process';
import { MongoMemoryServer } from 'mongodb-memory-server';

const mongod = await MongoMemoryServer.create();
const env = { ...process.env, MONGODB_URI: mongod.getUri() };

const child = spawn('npx', ['playwright', 'test', ...process.argv.slice(2)], {
  stdio: 'inherit',
  env,
  shell: true,
});

const shutdown = async (code) => {
  await mongod.stop();
  process.exit(code ?? 1);
};

child.on('exit', (code) => {
  void shutdown(code);
});
child.on('error', (error) => {
  console.error(error);
  void shutdown(1);
});
