import fs from 'node:fs'
import path from 'node:path'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, type Plugin } from 'vite'

const DATA_DIR = path.resolve(import.meta.dirname, 'data')
const TOURNAMENTS_FILE = path.join(DATA_DIR, 'tournaments.json')

function localPersistencePlugin(): Plugin {
  return {
    name: 'local-tournament-persistence',
    configureServer(server) {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true })
      }

      server.middlewares.use('/api/tournaments', (req, res) => {
        res.setHeader('Content-Type', 'application/json')

        if (req.method === 'GET') {
          try {
            if (!fs.existsSync(TOURNAMENTS_FILE)) {
              res.end(JSON.stringify({ tournaments: [] }))
              return
            }
            const raw = fs.readFileSync(TOURNAMENTS_FILE, 'utf-8')
            const parsed = JSON.parse(raw)
            res.end(JSON.stringify({ tournaments: Array.isArray(parsed) ? parsed : [] }))
          } catch {
            res.end(JSON.stringify({ tournaments: [] }))
          }
          return
        }

        if (req.method === 'POST') {
          let body = ''
          req.on('data', (chunk) => {
            body += chunk
          })
          req.on('end', () => {
            try {
              const payload = JSON.parse(body || '{}')
              const list = Array.isArray(payload.tournaments) ? payload.tournaments : []
              fs.writeFileSync(TOURNAMENTS_FILE, JSON.stringify(list, null, 2), 'utf-8')
              res.end(JSON.stringify({ ok: true, count: list.length }))
            } catch (err) {
              res.statusCode = 400
              res.end(JSON.stringify({ ok: false, error: String(err) }))
            }
          })
          return
        }

        res.statusCode = 405
        res.end(JSON.stringify({ error: 'Method not allowed' }))
      })
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), localPersistencePlugin()],
})
