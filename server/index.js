import express from 'express';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { Server } from 'socket.io';
import { GameManager } from './game.js';

const app = express();
const httpServer = createServer(app);
const port = Number(process.env.PORT) || 3000;
const here = path.dirname(fileURLToPath(import.meta.url));
const clientDist = path.resolve(here, '../client/dist');
const origins = process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',').map((item) => item.trim()) : true;

app.disable('x-powered-by');
app.get('/healthz', (_req, res) => res.status(200).json({ ok: true, service: 'pyrospinozino', timestamp: Date.now() }));

const io = new Server(httpServer, {
  cors: { origin: origins, methods: ['GET', 'POST'] },
  transports: ['websocket', 'polling'],
  pingInterval: 25000,
  pingTimeout: 20000,
  maxHttpBufferSize: 1e5
});

const games = new GameManager(io);
io.on('connection', (socket) => games.bind(socket));

app.use(express.static(clientDist, { index: false, maxAge: process.env.NODE_ENV === 'production' ? '1h' : 0 }));
app.get('*', (_req, res, next) => {
  res.sendFile(path.join(clientDist, 'index.html'), (error) => {
    if (error) next();
  });
});

httpServer.listen(port, '0.0.0.0', () => {
  console.log(`Pyrospinozino server listening on ${port}`);
});

const shutdown = () => {
  clearInterval(games.tick);
  io.close(() => httpServer.close(() => process.exit(0)));
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
