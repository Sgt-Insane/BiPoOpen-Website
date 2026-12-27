import { app } from './app';

const port = Number(process.env.PORT) || 3000;

app.listen({ port, hostname: '0.0.0.0' });
console.log(`API laeuft auf Port ${port}`);

// Ohne Handler ignoriert Node als erster Prozess im Container das Stoppen, und Docker wartet 10 Sekunden
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.on(signal, () => process.exit(0));
