export type ForecastInput = {
  spend: number;
  reportDay: number;
  daysInMonth: number;
  startDay?: number;
  dailyBudget?: number;
};

export type ForecastResult = {
  projected: number;
  activeDays: number;
  remainingDays: number;
  actualDailyAverage: number;
  forecastDaily: number;
  method: "capacity" | "paced" | "active-average" | "month-average";
};

export function monthlyBudgetCapacity(dailyBudget: number | undefined, daysInMonth: number) {
  return dailyBudget && dailyBudget > 0 ? dailyBudget * daysInMonth : 0;
}

export function forecastCampaign({ spend, reportDay, daysInMonth, startDay, dailyBudget }: ForecastInput): ForecastResult {
  const safeReportDay = Math.max(1, Math.min(daysInMonth, reportDay || 1));
  const validStartDay = startDay && startDay >= 1 && startDay <= safeReportDay ? startDay : undefined;
  const validDailyBudget = dailyBudget && dailyBudget > 0 ? dailyBudget : undefined;
  const activeDays = validStartDay ? Math.max(1, safeReportDay - validStartDay + 1) : safeReportDay;
  const remainingDays = Math.max(0, daysInMonth - safeReportDay);
  const actualDailyAverage = spend / activeDays;

  if (validDailyBudget) {
    // İlk iki aktif günde gerçekleşen harcama yanıltıcı olabilir; tanımlı kapasiteyi kullan.
    if (validStartDay && activeDays < 3) {
      return { projected: spend + remainingDays * validDailyBudget, activeDays, remainingDays, actualDailyAverage, forecastDaily: validDailyBudget, method: "capacity" };
    }

    // Bir haftalık geçmişte gerçek pace yeterince güçlüdür. 3–6 günlük kısa
    // geçmişte bütçeyle yumuşatılır; günlük bütçe her durumda yalnızca üst sınırdır.
    const pacedDaily = activeDays >= 7 ? actualDailyAverage : actualDailyAverage * 0.7 + validDailyBudget * 0.3;
    const forecastDaily = Math.min(validDailyBudget, Math.max(0, pacedDaily));
    return { projected: spend + remainingDays * forecastDaily, activeDays, remainingDays, actualDailyAverage, forecastDaily, method: "paced" };
  }

  if (validStartDay) {
    return { projected: spend + remainingDays * actualDailyAverage, activeDays, remainingDays, actualDailyAverage, forecastDaily: actualDailyAverage, method: "active-average" };
  }

  const monthDailyAverage = spend / safeReportDay;
  return { projected: spend + remainingDays * monthDailyAverage, activeDays, remainingDays, actualDailyAverage: monthDailyAverage, forecastDaily: monthDailyAverage, method: "month-average" };
}
