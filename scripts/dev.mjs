import { spawn } from 'node:child_process';
import { createServer } from 'vite';
import esbuild from 'esbuild';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import electronPath from 'electron';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

let electronProcess = null;
let restartTimer = null;

function stopElectron() {
  if (!electronProcess) return;
  const proc = electronProcess;
  electronProcess = null;
  proc.removeAllListeners('exit');
  try {
    if (process.platform === 'win32' && proc.pid) {
      spawn('taskkill', ['/PID', String(proc.pid), '/T', '/F'], {
        stdio: 'ignore',
        windowsHide: true,
      });
    } else {
      proc.kill('SIGTERM');
    }
  } catch {
    // Ignore already-exited process
  }
}

function launchElectron(devUrl) {
  stopElectron();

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

  // esbuild.watch() fires one initial build per context; wait for both main + preload before first launch
  let pendingInitialBuilds = 2;
  const restartPlugin = {
    name: 'restart-electron',
    setup(build) {
      build.onEnd((result) => {
        if (result.errors.length > 0) return;
        if (pendingInitialBuilds > 0) {
          pendingInitialBuilds -= 1;
          if (pendingInitialBuilds === 0) {
            console.log('[kimp] Starting Electron in dev mode...');
            launchElectron(devUrl);
          }
          return;
        }
        if (restartTimer) clearTimeout(restartTimer);
        restartTimer = setTimeout(() => {
          restartTimer = null;
          console.log('[kimp] Electron code rebuilt, restarting app...');
          launchElectron(devUrl);
        }, 120);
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

  await Promise.all([mainCtx.watch(), preloadCtx.watch()]);

  const cleanup = async () => {
    if (restartTimer) clearTimeout(restartTimer);
    stopElectron();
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
