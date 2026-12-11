export type Role = 'ADMIN' | 'OPERATOR' | 'PUBLIC';

export enum BookingStatus {
  PENDING = 'Pendiente',
  CONFIRMED = 'Confirmado',
  CANCELLED = 'Cancelado',
}

export enum PaymentMethod {
  CASH = 'Efectivo',
  TRANSFER = 'Transferencia',
  QR = 'QR Mercado Pago',
}

export interface User {
  id: string;
  name: string;
  username: string;
  password: string;
  role: 'ADMIN' | 'OPERATOR';
}

export interface Court {
  id: string;
  name: string;
  type: 'Indoor' | 'Outdoor';
  surfaceColor: 'blue' | 'green' | 'red' | 'yellow';
  status: 'AVAILABLE' | 'MAINTENANCE';
  basePrice: number;
  isOffer1Active: boolean;
  offer1Price: number;
  offer1Label?: string;
  isOffer2Active: boolean;
  offer2Price: number;
  offer2Label?: string;
}

export interface Booking {
  id: string;
  courtId: string;
  date: string;
  time: string;
  duration: number;
  customerName: string;
  customerPhone: string;
  status: BookingStatus;
  paymentMethod?: PaymentMethod;
  price: number;
  isRecurring: boolean;
  seriesId?: string;
}

export interface TournamentPlayer {
  id: string;
  name: string;
  points: number;
  matchesPlayed: number;
  category: string;
  position?: number;
}

export interface ClubConfig {
  name: string;
  logoUrl?: string;
  schedule: boolean[][];
  slotDuration: number;
  priceUnitMinutes?: 30 | 60 | 90;
  courtColorTheme: 'blue' | 'green' | 'red' | 'yellow';
  ownerPhone: string;
  bookingBackgroundImage?: string;
  gallery: string[]; // <--- NUEVA GALERÍA DE FOTOS
  tournamentRanking: TournamentPlayer[]; // <--- NUEVO RANKING
  ads: Advertisement[];
  adRotationInterval: number;
  promoActive: boolean;
  promoText: string;
  promoPrice: number;
  mpAlias: string;
  mpFeePercentage: number;
}

export interface Advertisement {
  id: string;
  imageUrl: string;
  linkUrl?: string;
  isActive: boolean;
}

export interface ActiveTab {
  id: string;
  items: CartItem[];
  lastUpdated: string;
}

export interface Product {
  id: string;
  name: string;
  category: string;
  price: number;
  stock: number;
  minStockAlert: number;
  imageUrl: string;
  barcode?: string;
}

export interface CartItem extends Product {
  quantity: number;
}

export type ActivityType = 'BOOKING' | 'SALE' | 'SHIFT' | 'SYSTEM' | 'STOCK';

export interface ActivityLogEntry {
  id: string;
  type: ActivityType;
  description: string;
  timestamp: string;
  user: string;
  amount?: number;
  method?: PaymentMethod;
}

export interface Expense {
  id: string;
  date: string;
  category: 'Sueldos' | 'Servicios' | 'Mantenimiento' | 'Alquiler' | 'Varios';
  description: string;
  amount: number;
}

export interface MonthlySummary {
  id: string;
  monthLabel: string;
  totalIncome: number;
  totalExpenses: number;
  operationCount: number;
  lastUpdated: string;
}
