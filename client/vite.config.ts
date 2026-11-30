import { rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/**
 * Vite copies everything in `public/` into the build. `public/AGENTS.md` is a
 * note for people working on the repo, not part of the site, so drop it.
 */
function dropPublicDocs(): Plugin {
  let outDir = 'dist';
  return {
    name: 'shopparr-drop-public-docs',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      rmSync(resolve(outDir, 'AGENTS.md'), { force: true });
    },
  };
}

export default defineConfig(({ mode }) => {
  // The empty prefix also exposes shell variables, so `API_PORT=4420 npm run dev` works.
  // `PORT` is not read here: in the repo's `.env` it is the Docker host port, not the dev API port.
  const env = loadEnv(mode, '..', '');
  const apiPort = env.API_PORT || '4322';
  return {
    plugins: [react(), dropPublicDocs()],
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: `http://127.0.0.1:${apiPort}`,
          changeOrigin: true,
        },
      },
    },
  };
});
