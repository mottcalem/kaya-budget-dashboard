export type BudgetRow = { hotel: string; budget: number };

export const DEFAULT_HOTELS = [
  "KP Belek",
  "Kaya Belek",
  "Kaya Side",
  "Kaya İzmir",
  "Kaya Artemis",
  "KP Girne",
  "Kaya İstanbul",
  "Palazzo Mansions",
  "Golf Club",
  "Kaya GNH",
] as const;

export const defaultBudgets = (): BudgetRow[] =>
  DEFAULT_HOTELS.map(hotel => ({ hotel, budget: 0 }));

export function withDefaultHotels(saved: BudgetRow[] | undefined): BudgetRow[] {
  const savedByHotel = new Map(
    (saved ?? [])
      .filter(row => row && typeof row.hotel === "string")
      .map(row => [row.hotel, Number.isFinite(Number(row.budget)) ? Number(row.budget) : 0]),
  );

  const defaults = DEFAULT_HOTELS.map(hotel => ({
    hotel,
    budget: savedByHotel.get(hotel) ?? 0,
  }));
  const defaultNames = new Set<string>(DEFAULT_HOTELS);
  const additional = [...savedByHotel]
    .filter(([hotel]) => !defaultNames.has(hotel))
    .map(([hotel, budget]) => ({ hotel, budget }));

  return [...defaults, ...additional];
}
