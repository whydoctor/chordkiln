import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { defineConfig } from 'vite';
// One self-contained index.html: easy to host anywhere and to cache for offline use.
export default defineConfig({ base: './', plugins: [react(), viteSingleFile()] });
