import { ClubConfig } from '../types';

export type PriceUnitMinutes = 30 | 60 | 90;

export const getPriceUnitMinutes = (config?: Partial<ClubConfig> | null): PriceUnitMinutes => {
  const unit = config?.priceUnitMinutes;
  if (unit === 30 || unit === 60 || unit === 90) {
    return unit;
  }
  return 30;
};

export const calculateCourtPrice = (
  unitPrice: number,
  durationMinutes: number,
  unitMinutes: number = 30
): number => {
  if (!Number.isFinite(unitPrice) || unitPrice <= 0) return 0;
  if (!Number.isFinite(durationMinutes) || durationMinutes <= 0) return 0;
  const safeUnit = unitMinutes > 0 ? unitMinutes : 30;
  return Math.round((unitPrice / safeUnit) * durationMinutes);
};

export const formatDurationLabel = (minutes: number): string => {
  if (!minutes || minutes <= 0) return '0 min';
  if (minutes === 60) return '1 hora (60 min)';
  if (minutes === 90) return '1h 30m (90 min)';
  if (minutes === 120) return '2 horas (120 min)';
  if (minutes === 150) return '2h 30m (150 min)';
  if (minutes === 180) return '3 horas (180 min)';
  return `${minutes} min`;
};
