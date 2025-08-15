import { getRandomNumber, calculateSum } from './mathUtils.js';
import { saveGameResult, loadGameHistory, fetchRandomFact } from './dataService.js';

export interface GameResult {
  roll: number;
  isWinning: boolean;
  fact?: string | undefined;
}

export async function playDiceGame(): Promise<GameResult> {
  const roll = getRandomNumber(1, 6);
  const isWinning = roll > 3;
  
  await saveGameResult(roll);
  
  let fact: string | undefined;
  if (isWinning) {
    fact = await fetchRandomFact();
  }
  
  return { roll, isWinning, fact };
}

export async function getGameStats(): Promise<any> {
  const history = await loadGameHistory();
  
  if (!history) {
    return { totalGames: 0, averageRoll: 0 };
  }
  
  return {
    lastGame: history,
    totalGames: 1,
    averageRoll: history.result
  };
}

export function generateMultipleRolls(count: number): number[] {
  const rolls: number[] = [];
  
  for (let i = 0; i < count; i++) {
    rolls.push(getRandomNumber(1, 6));
  }
  
  const sum = calculateSum(rolls);
  console.log(`Generated ${count} rolls with sum: ${sum}`);
  
  return rolls;
}