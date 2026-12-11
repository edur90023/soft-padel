import { db } from '../firebaseConfig';
import { collection, doc, setDoc, addDoc, updateDoc, deleteDoc, onSnapshot, query, orderBy, getDocs, writeBatch, where, limit, getDoc, Firestore } from 'firebase/firestore';
import { Booking, Product, Court, User, ActivityLogEntry, ClubConfig, BookingStatus, Expense, MonthlySummary, ActiveTab } from '../types';
import { MOCK_USERS, MOCK_COURTS, MOCK_PRODUCTS, MOCK_ACTIVITY, INITIAL_CONFIG, generateMockBookings } from '../constants';
import { addDaysToDateStr } from '../utils/date';

const BOOKINGS_COL = 'bookings';
const PRODUCTS_COL = 'products';
const COURTS_COL = 'courts';
const USERS_COL = 'users';
const ACTIVITY_COL = 'activity_logs';
const EXPENSES_COL = 'expenses';
const CONFIG_COL = 'club_config';
const SUMMARIES_COL = 'monthly_summaries';
const TABS_COL = 'active_tabs';
const CONFIG_DOC_ID = 'main_config';

// --- HELPERS ---
const sanitize = (data: any): any => {
    if (!data || typeof data !== 'object') return data;
    if (data instanceof Date) return data.toISOString();
    const cleanData = Array.isArray(data) ? [...data] : { ...data };
    Object.keys(cleanData).forEach(key => {
        if (cleanData[key] === undefined) cleanData[key] = null;
        else if (typeof cleanData[key] === 'object' && cleanData[key] !== null) cleanData[key] = sanitize(cleanData[key]);
    });
    return cleanData;
};

const serializeConfig = (config: ClubConfig) => {
    const safeConfig: any = sanitize(config);
    if (safeConfig.schedule && Array.isArray(safeConfig.schedule)) {
        const scheduleMap: any = {};
        safeConfig.schedule.forEach((dayHours: boolean[], index: number) => {
            scheduleMap[`day${index}`] = dayHours;
        });
        safeConfig.schedule = scheduleMap;
    }
    return safeConfig;
};

const deserializeConfig = (data: any): ClubConfig => {
    const config = { ...data } as ClubConfig;
    if (config.schedule && !Array.isArray(config.schedule)) {
        const scheduleArray: boolean[][] = [];
        const scheduleObj = config.schedule as any;
        for (let i = 0; i < 7; i++) {
            scheduleArray.push(scheduleObj[`day${i}`] || []);
        }
        config.schedule = scheduleArray;
    }
    if (config.mpAlias === undefined || config.mpAlias === null) config.mpAlias = INITIAL_CONFIG.mpAlias || '';
    if (!config.priceUnitMinutes) config.priceUnitMinutes = 90;
    if (!config.gallery) config.gallery = [];
    if (!config.tournamentRanking) config.tournamentRanking = [];
    return config;
};

// --- IN-MEMORY + LOCALSTORAGE FALLBACK STORE (when Firebase env vars are not set) ---
const loadLocal = <T>(key: string, fallback: T): T => {
    try {
        const raw = localStorage.getItem(`padel_${key}`);
        if (raw) return JSON.parse(raw) as T;
    } catch { /* ignore storage errors */ }
    return fallback;
};

const saveLocal = <T>(key: string, value: T) => {
    try {
        localStorage.setItem(`padel_${key}`, JSON.stringify(value));
    } catch { /* ignore storage errors */ }
};

type Listener<T> = (data: T) => void;

const localStore = {
    bookings: loadLocal<Booking[]>('bookings', generateMockBookings()),
    products: loadLocal<Product[]>('products', [...MOCK_PRODUCTS]),
    courts: loadLocal<Court[]>('courts', [...MOCK_COURTS]),
    users: loadLocal<User[]>('users', [...MOCK_USERS]),
    activities: loadLocal<ActivityLogEntry[]>('activities', [...MOCK_ACTIVITY]),
    expenses: loadLocal<Expense[]>('expenses', []),
    summaries: loadLocal<MonthlySummary[]>('summaries', []),
    tabs: loadLocal<ActiveTab[]>('tabs', []),
    config: loadLocal<ClubConfig>('config', { ...INITIAL_CONFIG }),
};

const listeners = {
    bookings: new Set<Listener<Booking[]>>(),
    newBooking: new Set<Listener<Booking>>(),
    products: new Set<Listener<Product[]>>(),
    courts: new Set<Listener<Court[]>>(),
    users: new Set<Listener<User[]>>(),
    activities: new Set<Listener<ActivityLogEntry[]>>(),
    expenses: new Set<Listener<Expense[]>>(),
    summaries: new Set<Listener<MonthlySummary[]>>(),
    tabs: new Set<Listener<ActiveTab[]>>(),
    config: new Set<Listener<ClubConfig>>(),
};

const notify = <K extends keyof typeof listeners>(key: K, payload: any) => {
    if (key in localStore) {
        saveLocal(key, payload);
    }
    (listeners[key] as Set<Listener<any>>).forEach(cb => cb(payload));
};

const getDb = (): Firestore | null => db;

export const hasBookingConflict = (
    bookings: Booking[],
    candidate: Pick<Booking, 'courtId' | 'date' | 'time' | 'duration'>,
    excludeId?: string
): boolean => {
    if (!candidate.courtId || !candidate.date || !candidate.time) return false;
    const newStart = new Date(`${candidate.date}T${candidate.time}`).getTime();
    const newEnd = newStart + candidate.duration * 60000;
    if (Number.isNaN(newStart) || Number.isNaN(newEnd)) return false;

    return bookings.some(b => {
        if (b.courtId !== candidate.courtId) return false;
        if (b.status === BookingStatus.CANCELLED) return false;
        if (excludeId && b.id === excludeId) return false;
        const bStart = new Date(`${b.date}T${b.time}`).getTime();
        const bEnd = bStart + b.duration * 60000;
        return bStart < newEnd && bEnd > newStart;
    });
};

export const checkBookingConflict = async (
    candidate: Pick<Booking, 'courtId' | 'date' | 'time' | 'duration'>,
    excludeId?: string
): Promise<boolean> => {
    const firestore = getDb();
    if (!firestore) {
        return hasBookingConflict(localStore.bookings, candidate, excludeId);
    }
    const prevDate = addDaysToDateStr(candidate.date, -1);
    const nextDate = addDaysToDateStr(candidate.date, 1);
    const q = query(
        collection(firestore, BOOKINGS_COL),
        where('courtId', '==', candidate.courtId),
        where('date', 'in', [prevDate, candidate.date, nextDate])
    );
    const snap = await getDocs(q);
    const nearby = snap.docs.map(d => ({ id: d.id, ...d.data() } as Booking));
    return hasBookingConflict(nearby, candidate, excludeId);
};

// --- BOOKINGS ---
export const subscribeBookings = (callback: (data: Booking[]) => void, onNewBooking?: (booking: Booking) => void) => {
    const firestore = getDb();
    if (!firestore) {
        listeners.bookings.add(callback);
        if (onNewBooking) listeners.newBooking.add(onNewBooking);
        callback([...localStore.bookings]);
        return () => {
            listeners.bookings.delete(callback);
            if (onNewBooking) listeners.newBooking.delete(onNewBooking);
        };
    }
    const q = query(collection(firestore, BOOKINGS_COL));
    let isFirstLoad = true;
    return onSnapshot(q, (snapshot) => {
        const bookings = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Booking));
        callback(bookings);
        if (!isFirstLoad && onNewBooking) {
            snapshot.docChanges().forEach((change) => {
                if (change.type === 'added') onNewBooking({ id: change.doc.id, ...change.doc.data() } as Booking);
            });
        }
        isFirstLoad = false;
    });
};

export const addBooking = async (booking: Booking): Promise<{ ok: boolean; reason?: 'conflict' }> => {
    const conflict = await checkBookingConflict(booking);
    if (conflict) {
        return { ok: false, reason: 'conflict' };
    }

    const firestore = getDb();
    if (!firestore) {
        const item: Booking = {
            ...booking,
            id: booking.id && !booking.id.startsWith('temp') && !booking.id.startsWith('web')
                ? booking.id
                : `b-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
        };
        localStore.bookings = [...localStore.bookings, item];
        notify('bookings', [...localStore.bookings]);
        listeners.newBooking.forEach(cb => cb(item));
        return { ok: true };
    }
    const data = sanitize(booking);
    if (booking.id && !booking.id.startsWith('temp') && !booking.id.startsWith('web')) {
        await setDoc(doc(firestore, BOOKINGS_COL, booking.id), data);
    } else {
        const { id, ...rest } = data;
        await addDoc(collection(firestore, BOOKINGS_COL), rest);
    }
    return { ok: true };
};

export const updateBooking = async (b: Booking) => {
    const firestore = getDb();
    if (!firestore) {
        localStore.bookings = localStore.bookings.map(item => item.id === b.id ? { ...b } : item);
        notify('bookings', [...localStore.bookings]);
        return;
    }
    return updateDoc(doc(firestore, BOOKINGS_COL, b.id), sanitize(b));
};

export const updateBookingStatus = async (id: string, status: BookingStatus) => {
    const firestore = getDb();
    if (!firestore) {
        localStore.bookings = localStore.bookings.map(item => item.id === id ? { ...item, status } : item);
        notify('bookings', [...localStore.bookings]);
        return;
    }
    return updateDoc(doc(firestore, BOOKINGS_COL, id), { status });
};

export const toggleBookingRecurring = async (id: string, v: boolean) => {
    const firestore = getDb();
    if (!firestore) {
        localStore.bookings = localStore.bookings.map(item => item.id === id ? { ...item, isRecurring: !v } : item);
        notify('bookings', [...localStore.bookings]);
        return;
    }
    return updateDoc(doc(firestore, BOOKINGS_COL, id), { isRecurring: !v });
};

// --- CONSUMOS (ACTIVE TABS) ---
export const subscribeActiveTabs = (callback: (tabs: ActiveTab[]) => void) => {
    const firestore = getDb();
    if (!firestore) {
        listeners.tabs.add(callback);
        callback([...localStore.tabs]);
        return () => { listeners.tabs.delete(callback); };
    }
    return onSnapshot(collection(firestore, TABS_COL), (snapshot) => {
        callback(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ActiveTab)));
    });
};

export const updateActiveTab = async (courtId: string, items: any[]) => {
    const firestore = getDb();
    if (!firestore) {
        if (items.length === 0) {
            localStore.tabs = localStore.tabs.filter(t => t.id !== courtId);
        } else {
            const nextTab: ActiveTab = { id: courtId, items, lastUpdated: new Date().toISOString() };
            const exists = localStore.tabs.some(t => t.id === courtId);
            localStore.tabs = exists
                ? localStore.tabs.map(t => t.id === courtId ? nextTab : t)
                : [...localStore.tabs, nextTab];
        }
        notify('tabs', [...localStore.tabs]);
        return;
    }
    if (items.length === 0) {
        await deleteDoc(doc(firestore, TABS_COL, courtId));
    } else {
        await setDoc(doc(firestore, TABS_COL, courtId), {
            items: sanitize(items),
            lastUpdated: new Date().toISOString()
        });
    }
};

export const clearActiveTab = async (courtId: string) => {
    const firestore = getDb();
    if (!firestore) {
        localStore.tabs = localStore.tabs.filter(t => t.id !== courtId);
        notify('tabs', [...localStore.tabs]);
        return;
    }
    return deleteDoc(doc(firestore, TABS_COL, courtId));
};

// --- PRODUCTS ---
export const subscribeProducts = (cb: (d: Product[]) => void) => {
    const firestore = getDb();
    if (!firestore) {
        listeners.products.add(cb);
        cb([...localStore.products].sort((a, b) => a.name.localeCompare(b.name)));
        return () => { listeners.products.delete(cb); };
    }
    return onSnapshot(query(collection(firestore, PRODUCTS_COL), orderBy('name')), (s) => cb(s.docs.map(d => ({ id: d.id, ...d.data() } as Product))));
};

export const addProduct = async (p: Product) => {
    const firestore = getDb();
    if (!firestore) {
        const item = { ...p, id: p.id || `p-${Date.now()}` };
        localStore.products = [...localStore.products, item];
        notify('products', [...localStore.products].sort((a, b) => a.name.localeCompare(b.name)));
        return;
    }
    const { id, ...r } = sanitize(p);
    await addDoc(collection(firestore, PRODUCTS_COL), r);
};

export const updateProduct = async (p: Product) => {
    const firestore = getDb();
    if (!firestore) {
        localStore.products = localStore.products.map(item => item.id === p.id ? { ...p } : item);
        notify('products', [...localStore.products].sort((a, b) => a.name.localeCompare(b.name)));
        return;
    }
    return updateDoc(doc(firestore, PRODUCTS_COL, p.id), sanitize(p));
};

export const deleteProduct = async (id: string) => {
    const firestore = getDb();
    if (!firestore) {
        localStore.products = localStore.products.filter(item => item.id !== id);
        notify('products', [...localStore.products].sort((a, b) => a.name.localeCompare(b.name)));
        return;
    }
    return deleteDoc(doc(firestore, PRODUCTS_COL, id));
};

export const updateStock = async (id: string, n: number) => {
    const firestore = getDb();
    if (!firestore) {
        localStore.products = localStore.products.map(item => item.id === id ? { ...item, stock: n } : item);
        notify('products', [...localStore.products].sort((a, b) => a.name.localeCompare(b.name)));
        return;
    }
    return updateDoc(doc(firestore, PRODUCTS_COL, id), { stock: n });
};

// --- COURTS ---
export const subscribeCourts = (cb: (d: Court[]) => void) => {
    const firestore = getDb();
    if (!firestore) {
        listeners.courts.add(cb);
        cb([...localStore.courts].sort((a, b) => a.name.localeCompare(b.name)));
        return () => { listeners.courts.delete(cb); };
    }
    return onSnapshot(query(collection(firestore, COURTS_COL), orderBy('name')), (s) => cb(s.docs.map(d => ({ id: d.id, ...d.data() } as Court))));
};

export const updateCourtsList = async (courts: Court[]) => {
    const firestore = getDb();
    if (!firestore) {
        localStore.courts = [...courts];
        notify('courts', [...localStore.courts].sort((a, b) => a.name.localeCompare(b.name)));
        return;
    }
    const existingSnap = await getDocs(collection(firestore, COURTS_COL));
    const keepIds = new Set(courts.map(c => c.id));
    const batch = writeBatch(firestore);
    existingSnap.forEach(docSnap => {
        if (!keepIds.has(docSnap.id)) {
            batch.delete(docSnap.ref);
        }
    });
    for (const c of courts) {
        batch.set(doc(firestore, COURTS_COL, c.id), sanitize(c));
    }
    await batch.commit();
};

// --- USERS ---
export const subscribeUsers = (cb: (d: User[]) => void) => {
    const firestore = getDb();
    if (!firestore) {
        listeners.users.add(cb);
        cb([...localStore.users]);
        return () => { listeners.users.delete(cb); };
    }
    return onSnapshot(collection(firestore, USERS_COL), (s) => cb(s.docs.map(d => ({ id: d.id, ...d.data() } as User))));
};

export const updateUserList = async (users: User[]) => {
    const firestore = getDb();
    if (!firestore) {
        localStore.users = [...users];
        notify('users', [...localStore.users]);
        return;
    }
    const existingSnap = await getDocs(collection(firestore, USERS_COL));
    const keepIds = new Set(users.map(u => u.id));
    const batch = writeBatch(firestore);
    existingSnap.forEach(docSnap => {
        if (!keepIds.has(docSnap.id)) {
            batch.delete(docSnap.ref);
        }
    });
    for (const u of users) {
        batch.set(doc(firestore, USERS_COL, u.id), sanitize(u));
    }
    await batch.commit();
};

export const deleteUser = async (id: string) => {
    const firestore = getDb();
    if (!firestore) {
        localStore.users = localStore.users.filter(u => u.id !== id);
        notify('users', [...localStore.users]);
        return;
    }
    return deleteDoc(doc(firestore, USERS_COL, id));
};

// --- CONFIG ---
export const subscribeConfig = (callback: (data: ClubConfig) => void) => {
    const firestore = getDb();
    if (!firestore) {
        listeners.config.add(callback);
        callback({ ...localStore.config });
        return () => { listeners.config.delete(callback); };
    }
    return onSnapshot(doc(firestore, CONFIG_COL, CONFIG_DOC_ID), (docSnap) => {
        if (docSnap.exists()) {
            callback(deserializeConfig(docSnap.data()));
        } else {
            const initial = serializeConfig(INITIAL_CONFIG);
            setDoc(doc(firestore, CONFIG_COL, CONFIG_DOC_ID), initial);
            callback(INITIAL_CONFIG);
        }
    });
};

export const updateConfig = async (config: ClubConfig) => {
    const firestore = getDb();
    if (!firestore) {
        localStore.config = { ...config };
        notify('config', { ...localStore.config });
        return;
    }
    return setDoc(doc(firestore, CONFIG_COL, CONFIG_DOC_ID), serializeConfig(config));
};

// --- ACTIVITY (OPTIMIZADO) ---
export const subscribeActivity = (cb: (d: ActivityLogEntry[]) => void) => {
    const firestore = getDb();
    if (!firestore) {
        listeners.activities.add(cb);
        cb([...localStore.activities].sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, 500));
        return () => { listeners.activities.delete(cb); };
    }
    const q = query(collection(firestore, ACTIVITY_COL), orderBy('timestamp', 'desc'), limit(500));
    return onSnapshot(q, (s) => cb(s.docs.map(d => ({ id: d.id, ...d.data() } as ActivityLogEntry))));
};

export const logActivity = async (entry: ActivityLogEntry) => {
    const firestore = getDb();
    if (!firestore) {
        localStore.activities = [entry, ...localStore.activities];
        notify('activities', [...localStore.activities].sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, 500));
        return;
    }
    const { id, ...r } = sanitize(entry);
    await addDoc(collection(firestore, ACTIVITY_COL), r);
};

// --- GASTOS ---
export const subscribeExpenses = (cb: (d: Expense[]) => void) => {
    const firestore = getDb();
    if (!firestore) {
        listeners.expenses.add(cb);
        cb([...localStore.expenses].sort((a, b) => b.date.localeCompare(a.date)));
        return () => { listeners.expenses.delete(cb); };
    }
    return onSnapshot(query(collection(firestore, EXPENSES_COL), orderBy('date', 'desc')), (s) => cb(s.docs.map(d => ({ id: d.id, ...d.data() } as Expense))));
};

export const addExpense = async (e: Expense) => {
    const firestore = getDb();
    if (!firestore) {
        const item = { ...e, id: e.id || `exp-${Date.now()}` };
        localStore.expenses = [item, ...localStore.expenses];
        notify('expenses', [...localStore.expenses].sort((a, b) => b.date.localeCompare(a.date)));
        return;
    }
    const { id, ...r } = sanitize(e);
    await addDoc(collection(firestore, EXPENSES_COL), r);
};

export const deleteExpense = async (id: string) => {
    const firestore = getDb();
    if (!firestore) {
        localStore.expenses = localStore.expenses.filter(item => item.id !== id);
        notify('expenses', [...localStore.expenses].sort((a, b) => b.date.localeCompare(a.date)));
        return;
    }
    return deleteDoc(doc(firestore, EXPENSES_COL, id));
};

// --- MANTENIMIENTO Y RESÚMENES ---
export const subscribeSummaries = (callback: (data: MonthlySummary[]) => void) => {
    const firestore = getDb();
    if (!firestore) {
        listeners.summaries.add(callback);
        callback([...localStore.summaries].sort((a, b) => b.id.localeCompare(a.id)));
        return () => { listeners.summaries.delete(callback); };
    }
    const q = query(collection(firestore, SUMMARIES_COL), orderBy('id', 'desc'));
    return onSnapshot(q, (snapshot) => {
        const summaries = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as MonthlySummary));
        callback(summaries);
    });
};

// --- NUEVA FUNCIÓN: BORRADO TOTAL DE FINANZAS PARA REINICIO ---
export const resetFinancialData = async () => {
    const firestore = getDb();
    if (!firestore) {
        localStore.activities = [];
        localStore.expenses = [];
        localStore.summaries = [];
        localStore.tabs = [];
        notify('activities', []);
        notify('expenses', []);
        notify('summaries', []);
        notify('tabs', []);
        return;
    }
    const batch = writeBatch(firestore);
    
    const activitySnap = await getDocs(collection(firestore, ACTIVITY_COL));
    activitySnap.forEach(d => batch.delete(d.ref));
    
    const expensesSnap = await getDocs(collection(firestore, EXPENSES_COL));
    expensesSnap.forEach(d => batch.delete(d.ref));
    
    const summariesSnap = await getDocs(collection(firestore, SUMMARIES_COL));
    summariesSnap.forEach(d => batch.delete(d.ref));

    const tabsSnap = await getDocs(collection(firestore, TABS_COL));
    tabsSnap.forEach(d => batch.delete(d.ref));

    await batch.commit();
};

export const runMaintenance = async () => {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - 15); 
    const cutoffStr = cutoffDate.toISOString();

    const firestore = getDb();
    if (!firestore) {
        const oldLogs = localStore.activities.filter(a => a.timestamp < cutoffStr && a.type !== 'SHIFT');
        if (oldLogs.length === 0) return;

        const summariesMap: { [key: string]: MonthlySummary } = {};
        localStore.summaries.forEach(s => { summariesMap[s.id] = { ...s }; });

        oldLogs.forEach(data => {
            const date = new Date(data.timestamp);
            const monthKey = `${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, '0')}`;
            if (!summariesMap[monthKey]) {
                const monthName = date.toLocaleString('es-AR', { month: 'long', year: 'numeric' });
                summariesMap[monthKey] = {
                    id: monthKey,
                    monthLabel: monthName.charAt(0).toUpperCase() + monthName.slice(1),
                    totalIncome: 0,
                    totalExpenses: 0,
                    operationCount: 0,
                    lastUpdated: new Date().toISOString()
                };
            }
            if (data.amount && (data.type === 'SALE' || data.type === 'BOOKING')) {
                summariesMap[monthKey].totalIncome += data.amount;
            }
            summariesMap[monthKey].operationCount += 1;
            summariesMap[monthKey].lastUpdated = new Date().toISOString();
        });

        const removeIds = new Set(oldLogs.map(o => o.id));
        localStore.activities = localStore.activities.filter(a => !removeIds.has(a.id));
        localStore.summaries = Object.values(summariesMap);
        notify('activities', [...localStore.activities].sort((a, b) => b.timestamp.localeCompare(a.timestamp)).slice(0, 500));
        notify('summaries', [...localStore.summaries].sort((a, b) => b.id.localeCompare(a.id)));
        return;
    }

    try {
        const oldLogsQuery = query(
            collection(firestore, ACTIVITY_COL),
            where('timestamp', '<', cutoffStr),
            limit(500)
        );
        
        const snapshot = await getDocs(oldLogsQuery);
        if (snapshot.empty) {
            return;
        }

        const batch = writeBatch(firestore);
        const summariesCache: { [key: string]: MonthlySummary } = {};
        let compactedCount = 0;

        for (const docSnap of snapshot.docs) {
            const data = docSnap.data() as ActivityLogEntry;
            // Preservar registros de apertura/cierre de caja (SHIFT) para no romper turnos abiertos o auditorías
            if (data.type === 'SHIFT') {
                continue;
            }

            const date = new Date(data.timestamp);
            const monthKey = `${date.getFullYear()}-${(date.getMonth() + 1).toString().padStart(2, '0')}`;
            
            if (!summariesCache[monthKey]) {
                const summaryRef = doc(firestore, SUMMARIES_COL, monthKey);
                const summarySnap = await getDoc(summaryRef);
                
                if (summarySnap.exists()) {
                    summariesCache[monthKey] = summarySnap.data() as MonthlySummary;
                } else {
                    const monthName = date.toLocaleString('es-AR', { month: 'long', year: 'numeric' });
                    summariesCache[monthKey] = {
                        id: monthKey,
                        monthLabel: monthName.charAt(0).toUpperCase() + monthName.slice(1),
                        totalIncome: 0,
                        totalExpenses: 0,
                        operationCount: 0,
                        lastUpdated: new Date().toISOString()
                    };
                }
            }

            if (data.amount) {
                if (data.type === 'SALE' || data.type === 'BOOKING') {
                    summariesCache[monthKey].totalIncome += data.amount;
                }
            }
            summariesCache[monthKey].operationCount += 1;
            batch.delete(docSnap.ref);
            compactedCount += 1;
        }

        if (compactedCount === 0) {
            return;
        }

        Object.values(summariesCache).forEach(summary => {
            const ref = doc(firestore, SUMMARIES_COL, summary.id);
            summary.lastUpdated = new Date().toISOString();
            batch.set(ref, summary);
        });

        await batch.commit();
    } catch (error) {
        console.error("Error en mantenimiento:", error);
    }
};

// --- SEED ---
export const seedDatabase = async () => {
    const firestore = getDb();
    if (!firestore) return;
    try {
        const uSnap = await getDocs(collection(firestore, USERS_COL));
        if (uSnap.empty) for (const u of MOCK_USERS) await setDoc(doc(firestore, USERS_COL, u.id), sanitize(u));
        const cSnap = await getDocs(collection(firestore, COURTS_COL));
        if (cSnap.empty) for (const c of MOCK_COURTS) await setDoc(doc(firestore, COURTS_COL, c.id), sanitize(c));
    } catch (e) { console.error("Error seeding", e); }
};
