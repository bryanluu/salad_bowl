import { serve } from '@hono/node-server'
import { app } from './app.ts'
import { config } from './config.ts'

// 127.0.0.1 means only this machine can connect directly. Tailscale runs
// here too, and will forward public requests to this port.
serve({ fetch: app.fetch, port: config.port, hostname: '127.0.0.1' }, (info) => {
  console.log(`Listening on http://${info.address}:${info.port}`)
})
