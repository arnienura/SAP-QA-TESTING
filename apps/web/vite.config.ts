import path from 'node:path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
  const envDir = path.resolve(__dirname, '../..');
  const env = loadEnv(mode, envDir, '');
  const apiTarget = `http://localhost:${env.PORT || '3001'}`;

  return {
    plugins: [react()],
    envDir,
    server: {
      proxy: {
        '/health': apiTarget,
        '/query-options': apiTarget,
        '/employee-time': apiTarget,
        '/safety-role': apiTarget,
        '/api-playground': apiTarget,
      },
    },
  };
});
