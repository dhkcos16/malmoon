import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import aitDevtools from '@apps-in-toss/devtools/unplugin';

export default defineConfig({
  // devtools 플러그인은 개발 서버에서만 mock SDK와 패널을 켜고, 배포 번들에는 아무것도 넣지 않아요.
  plugins: [aitDevtools.vite(), react({ jsxImportSource: '@emotion/react' })],
  base: './',
  build: {
    outDir: 'dist',
    target: 'es2017',
  },
});
