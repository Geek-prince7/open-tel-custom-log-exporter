import fs from 'fs/promises';
import axios from 'axios';

export async function saveGameResult(result: number): Promise<void> {
  const data = {
    result,
    timestamp: new Date().toISOString(),
    gameId: Math.random().toString(36).substring(7)
  };
  
  await fs.writeFile('./game-results.json', JSON.stringify(data, null, 2));
  console.log('Game result saved to file');
}

export async function loadGameHistory(): Promise<any> {
  try {
    const data = await fs.readFile('./game-results.json', 'utf-8');
    return JSON.parse(data);
  } catch (error) {
    console.log('No previous game history found');
    return null;
  }
}

export async function fetchRandomFact(): Promise<string> {
  try {
    const response = await axios.get('https://uselessfacts.jsph.pl/random.json?language=en');
    return response.data.text;
  } catch (error) {
    console.log('Failed to fetch random fact');
    return 'No fact available';
  }
}

export async function validateDiceRoll(roll: number): Promise<boolean> {
  await new Promise(resolve => setTimeout(resolve, 100));
  return roll >= 1 && roll <= 6;
}