import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';

import { cloudflare } from "@cloudflare/vite-plugin";

export default defineConfig({
  plugins: [react(), {
    name: 'gallery-music-middleware',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url) return next();

        // API endpoint listing all MP3/WAV/OGG files in ./music
        if (req.url.startsWith('/api/music')) {
          const musicDir = path.resolve(process.cwd(), 'music');
          let files: string[] = [];
          if (fs.existsSync(musicDir)) {
            files = fs
              .readdirSync(musicDir)
              .filter((f) => /\.(mp3|wav|ogg|flac|m4a)$/i.test(f));
          }
          res.setHeader('Content-Type', 'application/json');
          res.end(
            JSON.stringify(
              files.map((filename) => ({
                filename,
                title: filename
                  .replace(/\.(mp3|wav|ogg|flac|m4a)$/i, '')
                  .replace(/_/g, ' ')
                  .replace(/\s+/g, ' ')
                  .trim(),
                url: `/music/${encodeURIComponent(filename)}`,
              }))
            )
          );
          return;
        }

        // Serve audio files directly from ./music/ with Range support
        if (req.url.startsWith('/music/')) {
          const rawName = decodeURIComponent(req.url.slice('/music/'.length).split('?')[0]);
          const filePath = path.resolve(process.cwd(), 'music', path.basename(rawName));
          if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
            const stat = fs.statSync(filePath);
            const range = req.headers.range;
            res.setHeader('Accept-Ranges', 'bytes');
            res.setHeader('Content-Type', 'audio/mpeg');

            if (range) {
              const parts = range.replace(/bytes=/, '').split('-');
              const start = parseInt(parts[0], 10);
              const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
              const chunksize = end - start + 1;
              res.statusCode = 206;
              res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
              res.setHeader('Content-Length', chunksize);
              fs.createReadStream(filePath, { start, end }).pipe(res);
            } else {
              res.setHeader('Content-Length', stat.size);
              fs.createReadStream(filePath).pipe(res);
            }
            return;
          }
        }

        next();
      });
    },
  }, cloudflare()],
  server: {
    host: '0.0.0.0',
    port: 5175,
    strictPort: true,
    allowedHosts: ['gallery.trusik.link', '.trusik.link', 'localhost', '127.0.0.1'],
    watch: {
      ignored: ['**/music/**', '**/*.mp3', '**/*.wav', '**/*.flac'],
    },
  },
  preview: {
    host: '0.0.0.0',
    port: 5175,
    strictPort: true,
    allowedHosts: ['gallery.trusik.link', '.trusik.link', 'localhost', '127.0.0.1'],
  },
});