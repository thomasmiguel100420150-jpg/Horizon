/** How busy the streets are by the hour: keyframes of [hour, share of the cap]. */
const TRAFFIC: [number, number][] = [[0, 0.35], [3, 0.2], [6, 0.6], [8, 1], [10, 0.75], [15, 0.8], [18, 1], [20, 0.8], [23, 0.45], [24, 0.35]];
const PEOPLE: [number, number][] = [[0, 0.25], [3, 0.12], [6, 0.4], [9, 0.8], [13, 1], [16, 0.85], [19, 1], [21, 0.8], [23, 0.4], [24, 0.25]];

const at = (table: [number, number][], hours: number): number => {
  for (let i = 1; i < table.length; i++) {
    const [h1, v1] = table[i];
    if (hours <= h1) {
      const [h0, v0] = table[i - 1];
      return v0 + ((v1 - v0) * (hours - h0)) / (h1 - h0);
    }
  }
  return table[table.length - 1][1];
};

export const trafficAt = (hours: number): number => at(TRAFFIC, hours);
export const peopleAt = (hours: number): number => at(PEOPLE, hours);
