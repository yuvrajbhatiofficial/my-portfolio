import { defineConfig } from 'vite';
import { resolve } from 'node:path';

const page = (p) => resolve(import.meta.dirname, p);

export default defineConfig({
  base: './',
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    rollupOptions: {
      input: {
        home: page('index.html'),
        services: page('services.html'),
        feedback: page('feedback.html'),
        cases: page('case-studies.html'),
        platoria: page('work/platoria.html'),
        qylos: page('work/qylos.html'),
        chesson: page('work/chesson.html'),
        dns: page('work/dns.html'),
      },
    },
  },
});
