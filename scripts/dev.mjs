import { spawn } from 'node:child_process';
import { createServer } from 'vite';
import esbuild from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import electronPath from 'electron';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

let electronProcess = null;

function launchElectron(devUrl) {
  if (electronProcess) {
    electronProcess.removeAllListeners('exit');
    electronProcess.kill();
    electronProcess = null;
  }

  electronProcess = spawn(String(electronPath), ['.'], {
    cwd: rootDir,
    stdio: 'inherit',
    env: {
      ...process.env,
      VITE_DEV_SERVER_URL: devUrl,
    },
  });

  electronProcess.on('exit', (code) => {
    if (code !== null) {
      process.exit(code);
    }
  });
}

async function startDev() {
  const viteServer = await createServer({
    root: rootDir,
    server: { port: 5173, strictPort: true },
  });
  await viteServer.listen();
  const address = viteServer.httpServer?.address();
  const port = typeof address === 'object' && address ? address.port : 5173;
  const devUrl = `http://localhost:${port}`;
  console.log(`[kimp] Vite dev server running at ${devUrl}`);

  let firstBuildDone = false;
  const restartPlugin = {
    name: 'restart-electron',
    setup(build) {
      build.onEnd((result) => {
        if (result.errors.length > 0) return;
        if (firstBuildDone) {
          console.log('[kimp] Electron code rebuilt, restarting app...');
          launchElectron(devUrl);
        }
      });
    },
  };

  const common = {
    bundle: true,
    platform: 'node',
    target: 'node20',
    format: 'cjs',
    sourcemap: true,
    external: ['electron'],
    logLevel: 'info',
  };

  const mainCtx = await esbuild.context({
    ...common,
    entryPoints: [path.join(rootDir, 'electron/main.ts')],
    outfile: path.join(rootDir, 'dist-electron/main.cjs'),
    plugins: [restartPlugin],
  });

  const preloadCtx = await esbuild.context({
    ...common,
    entryPoints: [path.join(rootDir, 'electron/preload.ts')],
    outfile: path.join(rootDir, 'dist-electron/preload.cjs'),
    plugins: [restartPlugin],
  });

  await Promise.all([mainCtx.rebuild(), preloadCtx.rebuild()]);
  firstBuildDone = true;
  await Promise.all([mainCtx.watch(), preloadCtx.watch()]);

  launchElectron(devUrl);

  const cleanup = async () => {
    if (electronProcess) {
      electronProcess.removeAllListeners('exit');
      electronProcess.kill();
    }
    await Promise.all([mainCtx.dispose(), preloadCtx.dispose(), viteServer.close()]);
    process.exit(0);
  };

  process.on('SIGINT', cleanup);
  process.on('SIGTERM', cleanup);
}

startDev().catch((err) => {
  console.error(err);
  process.exit(1);
});
