export type Spot = { name: string; area: string; served: boolean };
export const SPOTS: Spot[] = [
  { name: "Hazratganj", area: "Lucknow", served: true },
  { name: "Gomti Nagar", area: "Lucknow", served: true },
  { name: "Aminabad", area: "Lucknow", served: true },
  { name: "Indira Nagar", area: "Lucknow", served: true },
  { name: "Alambagh", area: "Lucknow", served: true },
  { name: "Civil Lines", area: "Kanpur", served: false },
  { name: "Connaught Place", area: "Delhi", served: false },
  { name: "Cantonment", area: "Varanasi", served: false },
];
export const spotLabel = (s: Spot) => `${s.name}, ${s.area}`;
