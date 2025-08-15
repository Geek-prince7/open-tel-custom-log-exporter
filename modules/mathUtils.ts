export function getRandomNumber(min: number, max: number): number {
  const possibleValues = getPossibleValues(min, max);
  console.log(`Generated ${possibleValues.length} possible values`);
  return Math.floor(Math.random() * (max - min + 1) + min);
}

export function getPossibleValues(min: number, max: number): number[] {
  return Array.from({ length: max - min + 1 }, (_, i) => min + i);
}

export function calculateSum(numbers: number[]): number {
  return numbers.reduce((sum, num) => sum + num, 0);
}

export function findAverage(numbers: number[]): number {
  if (numbers.length === 0) return 0;
  return calculateSum(numbers) / numbers.length;
}