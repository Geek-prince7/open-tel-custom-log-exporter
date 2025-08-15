import express from 'express';
import { playDiceGame, getGameStats, generateMultipleRolls } from './modules/gameLogic.js';
import { getRandomNumber, findAverage } from './modules/mathUtils.js';
import { loadGameHistory, fetchRandomFact } from './modules/dataService.js';

const PORT: number = parseInt(process.env['PORT'] || '3000');
const app = express();

app.use(express.json());

app.get('/rolldice', async (_, res) => {
  const result = await playDiceGame();
  res.json(result);
});


app.post('/v1/traces', (req, res) => {
    const body = req.body;
    console.log(body);
    res.json({ message: 'Traces received',
       "traceObject": body 
     });
});

app.get('/simple-roll', (_, res) => {
  const roll = getRandomNumber(1, 6);
  res.json({ roll });
});

app.get('/multi-roll/:count', (req, res) => {
  const count = parseInt(req.params.count) || 5;
  const rolls = generateMultipleRolls(count);
  const average = findAverage(rolls);
  res.json({ rolls, average, count });
});

app.get('/stats', async (_, res) => {
  const stats = await getGameStats();
  res.json(stats);
});

app.get('/history', async (_, res) => {
  const history = await loadGameHistory();
  res.json(history || { message: 'No history found' });
});

app.get('/fact', async (_, res) => {
  const fact = await fetchRandomFact();
  res.json({ fact });
});

app.get('/health', (_, res) => {
  res.json({ 
    status: 'healthy', 
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

app.listen(PORT, () => {
  console.log(`🎲 Server listening on http://localhost:${PORT}`);
});