import React, { useState, useEffect, useRef } from 'react';
import { Layout } from './components/Layout';
import { Dashboard } from './components/Dashboard';
import { BookingModule } from './components/BookingModule';
import { POSModule } from './components/POSModule';
import { InventoryModule } from './components/InventoryModule';
import { ActivityModule } from './components/ActivityModule';
import { PublicBookingView } from './components/PublicBookingView';
import { CashboxModule } from './components/CashboxModule';
import { ReportsModule } from './components/ReportsModule';
import { SettingsView } from './components/SettingsView';
import { InstallPWA } from './components/InstallPWA';
import { DialogProvider, useDialog } from './components/DialogProvider';

import { INITIAL_CONFIG, COLOR_THEMES } from './constants';
import { User, Booking, Product, ClubConfig, Court, ActivityLogEntry, BookingStatus, PaymentMethod, CartItem, ActivityType, Expense, ActiveTab } from './types';
import { ArrowLeft, LayoutGrid, Lock, Bell, X, ShieldAlert, Loader2 } from 'lucide-react';

// --- IMPORTACIONES DE SEGURIDAD Y LICENCIA ---
import { useLicense } from './hooks/useLicense';

import { 
  subscribeBookings, subscribeCourts, subscribeProducts, subscribeConfig, subscribeUsers, subscribeActivity, subscribeExpenses, subscribeActiveTabs,
  addBooking, updateBooking, updateBookingStatus, hasBookingConflict,
  addProduct, updateProduct, deleteProduct, updateStock,
  updateConfig, updateCourtsList, updateUserList,
  logActivity as logActivityService, seedDatabase,
  addExpense, deleteExpense, updateActiveTab, clearActiveTab
} from './services/firestore';
import { addDaysToDateStr, getArgentinaTodayStr } from './utils/date';

// --- SONIDO DE NOTIFICACIÓN ---
const NOTIFICATION_SOUND = "https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3"; 

// --- COMPONENTE DE NOTIFICACIÓN ---
const NotificationToast = ({ message, onClose }: { message: string | null, onClose: () => void }) => {
    if (!message) return null;
    return (
        <div className="fixed top-4 right-4 z-[60] bg-blue-600 text-white p-4 rounded-xl shadow-2xl animate-in slide-in-from-top-4 flex items-center gap-3 max-w-sm border border-white/20 backdrop-blur-md">
            <div className="bg-white/20 p-2 rounded-full"><Bell size={20} className="animate-pulse"/></div>
            <div className="flex-1">
                <h4 className="font-bold text-sm">Nueva Actividad</h4>
                <p className="text-xs opacity-90">{message}</p>
            </div>
            <button onClick={onClose} className="p-1 hover:bg-white/20 rounded-full transition-colors"><X size={16}/></button>
        </div>
    );
};

// --- VISTA DE SUSPENSIÓN DE SERVICIO ---
const SuspendedView = () => (
  <div className="min-h-screen bg-slate-950 flex items-center justify-center p-6 text-center">
    <div className="max-w-md w-full bg-slate-900 border border-red-500/30 p-10 rounded-3xl shadow-2xl shadow-red-500/10 backdrop-blur-xl animate-in fade-in zoom-in-95">
      <div className="w-20 h-20 bg-red-500/10 rounded-full flex items-center justify-center mx-auto mb-6 border border-red-500/20">
        <ShieldAlert className="text-red-500 w-10 h-10 animate-pulse" />
      </div>
      <h1 className="text-3xl font-black text-white mb-4 tracking-tighter uppercase">Gestión Suspendida</h1>
      <p className="text-slate-400 leading-relaxed mb-8">
        El acceso a este sistema ha sido restringido por motivos administrativos. Todas las operaciones han sido bloqueadas.
      </p>
      <div className="bg-slate-950/50 p-4 rounded-xl border border-white/5 mb-8">
        <p className="text-xs text-slate-500 uppercase font-bold tracking-widest mb-1">Estado actual</p>
        <p className="text-sm text-red-400 font-medium italic">Regularización de servicio pendiente</p>
      </div>
      <p className="text-xs text-slate-600 font-medium italic">
        Comuníquese con el proveedor de software para restablecer el acceso.
      </p>
    </div>
  </div>
);

// --- APP COMPONENT ---
const AppContent = () => {
  // 1. VERIFICACIÓN DE LICENCIA (Kill Switch)
  const { isLocked, loading: licenseLoading } = useLicense();
  const { showAlert, showConfirm } = useDialog();

  const [user, setUser] = useState<User | null>(null);
  const [activeView, setActiveView] = useState('dashboard');
  const [showLogin, setShowLogin] = useState(false);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [courts, setCourts] = useState<Court[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [config, setConfig] = useState<ClubConfig>(INITIAL_CONFIG);
  const [users, setUsers] = useState<User[]>([]);
  const [activities, setActivities] = useState<ActivityLogEntry[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [activeTabs, setActiveTabs] = useState<ActiveTab[]>([]); 
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const isLoggedInRef = useRef(false);

  useEffect(() => {
    isLoggedInRef.current = !!user;
  }, [user]);

  useEffect(() => {
    const clubTitle = config.name?.trim() || 'Padel Club Manager';
    document.title = clubTitle;
    const appleMeta = document.querySelector('meta[name="apple-mobile-web-app-title"]');
    if (appleMeta) {
      appleMeta.setAttribute('content', clubTitle);
    }
  }, [config.name]);

  useEffect(() => {
    seedDatabase();
    const unsubBookings = subscribeBookings(setBookings, handleNewBookingIncoming);
    const unsubCourts = subscribeCourts(setCourts);
    const unsubProducts = subscribeProducts(setProducts);
    const unsubConfig = subscribeConfig(setConfig);
    const unsubUsers = subscribeUsers(setUsers);
    const unsubActivity = subscribeActivity(setActivities);
    const unsubExpenses = subscribeExpenses(setExpenses);
    const unsubTabs = subscribeActiveTabs(setActiveTabs);

    return () => {
        unsubBookings(); unsubCourts(); unsubProducts(); unsubConfig(); unsubUsers(); unsubActivity(); unsubExpenses(); unsubTabs();
    };
  }, []);

  const showToast = (msg: string) => { setToast(msg); setTimeout(() => setToast(null), 3000); };
  
  const playNotificationSound = () => { 
    try { 
        const audio = new Audio(NOTIFICATION_SOUND); 
        audio.volume = 0.5; 
        const p = audio.play(); 
        if(p !== undefined) p.catch(() => {}); 
    } catch(e) {} 
  };

  const handleNewBookingIncoming = (nb: Booking) => {
      if (!isLoggedInRef.current) return;
      playNotificationSound();
      showToast(`Nueva Reserva: ${nb.customerName}`);
  };

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const foundUser = users.find(u => u.username === username && u.password === password);
    if (foundUser) { 
        setUser(foundUser); 
        setLoginError(''); 
        handleLogActivity('SYSTEM', `Inicio de sesión: ${foundUser.username}`); 
        playNotificationSound(); 
    } 
    else { setLoginError('Credenciales incorrectas'); }
  };

  const handleLogout = () => { 
    handleLogActivity('SYSTEM', `Cierre de sesión: ${user?.username}`); 
    setUser(null); 
    setUsername(''); 
    setPassword(''); 
    setActiveView('dashboard'); 
    setShowLogin(false); 
  };
  
  const handleLogActivity = (type: ActivityType, desc: string, amt?: number, method?: PaymentMethod) => { 
      const l: ActivityLogEntry = { id: Date.now().toString(), type, description: desc, timestamp: new Date().toISOString(), user: user?.username || 'Sistema', amount: amt, method }; 
      logActivityService(l); 
      if (type !== 'SYSTEM') showToast(desc); 
  };
  
  const handleUpdateStatus = async (id: string, s: BookingStatus) => {
      const bRef = bookings.find(b => b.id === id);
      const todayStr = getArgentinaTodayStr();
      
      // LOGICA DE LIMPIEZA AL CANCELAR
      if (s === BookingStatus.CANCELLED && bRef) {
          if (bRef.seriesId) {
              const cancelSeries = await showConfirm(
                  "Este turno pertenece a una serie fija semanal. ¿Deseas cancelar también todos los turnos futuros de esta serie?",
                  {
                      title: 'Cancelar turno fijo',
                      confirmLabel: 'Cancelar toda la serie',
                      cancelLabel: 'Solo este turno',
                      danger: true
                  }
              );
              if (cancelSeries) {
                  const futureBookings = bookings.filter(b => 
                      b.seriesId === bRef.seriesId && 
                      b.date >= bRef.date &&
                      b.status !== BookingStatus.CANCELLED
                  );
                  
                  await Promise.all(futureBookings.map(async (b) => {
                      await updateBookingStatus(b.id, BookingStatus.CANCELLED);
                      if (b.date === todayStr) {
                          await clearActiveTab(b.courtId);
                      }
                  }));
                  handleLogActivity('BOOKING', `Serie cancelada: ${bRef.customerName}`);
                  return;
              }
          }
          await updateBookingStatus(id, s);
          if (bRef.date === todayStr) {
              await clearActiveTab(bRef.courtId);
          }
      } else {
          await updateBookingStatus(id, s);
      }
      
      handleLogActivity('BOOKING', `Estado actualizado: ${s}`);
  };

  const handleConvertToSeries = async (booking: Booking) => {
      const seriesId = `series-${Date.now()}`;
      await updateBooking({ ...booking, isRecurring: true, seriesId });
      const skippedDates: string[] = [];
      let createdCount = 0;

      for (let i = 1; i < 8; i++) {
          const nextDate = addDaysToDateStr(booking.date, i * 7);
          const candidate: Booking = {
              ...booking,
              id: `b-${seriesId}-${i}`,
              date: nextDate,
              status: BookingStatus.PENDING,
              paymentMethod: undefined,
              isRecurring: true,
              seriesId
          };
          if (hasBookingConflict(bookings, candidate)) {
              skippedDates.push(nextDate);
              continue;
          }
          const res = await addBooking(candidate);
          if (res.ok) createdCount++;
          else skippedDates.push(nextDate);
      }
      handleLogActivity('BOOKING', `Turno convertido a Fijo: ${booking.customerName} (${createdCount + 1} semanas)`);
      if (skippedDates.length > 0) {
          await showAlert(
              `Se programaron ${createdCount} semanas futuras. Se omitieron ${skippedDates.length} fecha(s) por conflicto de horario: ${skippedDates.join(', ')}.`,
              'Serie creada parcialmente'
          );
      }
  };
  
  const handleUpdateBooking = async (b: Booking) => { 
      await updateBooking(b); 
      if (b.status === BookingStatus.CONFIRMED) {
          await clearActiveTab(b.courtId);
          if (b.paymentMethod) {
              handleLogActivity('BOOKING', `Cobro Reserva: ${b.customerName}`, b.price, b.paymentMethod);
          }
      } else {
          handleLogActivity('BOOKING', `Reserva modificada: ${b.customerName}`);
      }
  };

  const handleAddBooking = async (booking: Booking): Promise<boolean> => { 
      if (booking.isRecurring) {
          const seriesId = `series-${Date.now()}`;
          const skippedDates: string[] = [];
          let createdCount = 0;

          for (let i = 0; i < 8; i++) {
              const dateString = addDaysToDateStr(booking.date, i * 7);
              const candidate: Booking = {
                  ...booking,
                  id: `b-${seriesId}-${i}`,
                  date: dateString,
                  status: BookingStatus.PENDING,
                  paymentMethod: undefined,
                  seriesId: seriesId
              };
              if (hasBookingConflict(bookings, candidate)) {
                  skippedDates.push(dateString);
                  continue;
              }
              const res = await addBooking(candidate);
              if (res.ok) createdCount++;
              else skippedDates.push(dateString);
          }

          if (createdCount === 0) {
              await showAlert('Todas las fechas de esta serie presentan superposición con turnos existentes.', 'Sin disponibilidad');
              return false;
          }

          handleLogActivity('BOOKING', `Turno Fijo creado: ${booking.customerName} (${createdCount} semanas)`);
          if (skippedDates.length > 0) {
              await showAlert(
                  `Se crearon ${createdCount} turnos de la serie. Se omitieron ${skippedDates.length} fecha(s) ya ocupadas: ${skippedDates.join(', ')}.`,
                  'Serie creada con avisos'
              );
          }
          return true;
      } else {
          const res = await addBooking(booking);
          if (!res.ok) {
              await showAlert('Ese horario acaba de ser reservado en la misma cancha. Por favor elige otro bloque o cancha.', 'Horario ocupado');
              return false;
          }
          
          // --- CORRECCIÓN FINANCIERA IMPORTANTE ---
          if (booking.status === BookingStatus.CONFIRMED && booking.paymentMethod) { 
              // Si la reserva se crea ya pagada y confirmada, SI registramos el ingreso
              handleLogActivity('BOOKING', `Nueva Reserva Pagada: ${booking.customerName}`, booking.price, booking.paymentMethod); 
          }
          else { 
              // Si la reserva entra como "Pendiente" (ej: desde la web pública o admin manual), NO enviamos booking.price
              // De esta manera, el ingreso es $0 hasta que se cobre realmente.
              handleLogActivity('BOOKING', `Nueva Reserva: ${booking.customerName}`); 
          }
          return true;
      }
  };

  const handleProcessSale = (items: CartItem[], total: number, method: PaymentMethod) => { 
      items.forEach(i => { 
          const p = products.find(pr => pr.id === i.id); 
          if(p) updateStock(p.id, p.stock - i.quantity); 
      }); 
      handleLogActivity('SALE', `Venta POS (${items.length} items) - ${method}`, total, method); 
  };

  const handleAddProduct = (p: Product) => { addProduct(p); handleLogActivity('STOCK', `Producto agregado: ${p.name}`); };
  const handleUpdateProduct = (p: Product) => { updateProduct(p); handleLogActivity('STOCK', `Producto actualizado: ${p.name}`); };
  const handleDeleteProduct = (id: string) => { deleteProduct(id); handleLogActivity('STOCK', `Producto eliminado`); };
  const handleUpdateConfig = (c: ClubConfig) => updateConfig(c);
  const handleUpdateCourts = (c: Court[]) => updateCourtsList(c);
  const handleUpdateUsers = (u: User[]) => updateUserList(u);
  const handleAddExpense = (e: Expense) => { addExpense(e); showToast('Gasto registrado'); };
  const handleDeleteExpense = (id: string) => { deleteExpense(id); showToast('Gasto eliminado'); };

  // --- CONTROL DE BLOQUEO POR LICENCIA ---
  if (licenseLoading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <Loader2 className="animate-spin text-blue-500" size={48} />
      </div>
    );
  }

  if (isLocked) {
    return <SuspendedView />;
  }

  // --- FLUJO DE LOGIN / ADMINISTRACIÓN ---
  if (!user) {
    const theme = COLOR_THEMES[config.courtColorTheme];
    if (showLogin) {
        return (
            <div className={`min-h-screen bg-slate-950 flex items-center justify-center p-4 relative overflow-hidden`}>
                <div className={`absolute inset-0 bg-gradient-to-br ${theme.gradient} opacity-50`}></div>
                <div className="bg-slate-900 border border-white/10 p-8 rounded-2xl w-full max-w-md shadow-2xl relative z-10 backdrop-blur-xl animate-in fade-in zoom-in-95">
                    <button onClick={() => setShowLogin(false)} className="absolute top-4 left-4 text-slate-400 hover:text-white flex items-center gap-1 text-xs font-bold"><ArrowLeft size={16}/> Volver</button>
                    <div className="text-center mb-8 mt-4">
                        <div className={`w-16 h-16 ${theme.primary} rounded-2xl mx-auto flex items-center justify-center mb-4 shadow-lg shadow-blue-500/20`}>
                            {config.logoUrl ? <img src={config.logoUrl} className="w-full h-full object-cover rounded-2xl"/> : <LayoutGrid className="text-white h-8 w-8" />}
                        </div>
                        <h1 className="text-2xl font-bold text-white">{config.name}</h1>
                        <p className="text-slate-400">Acceso Administrativo</p>
                    </div>
                    <form onSubmit={handleLogin} className="space-y-4">
                        <div>
                            <label className="text-xs font-bold text-slate-500 uppercase block mb-1">Usuario</label>
                            <input type="text" value={username} onChange={e => setUsername(e.target.value)} className="w-full bg-slate-800 border border-white/10 rounded-xl p-3 text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all" placeholder="Ingrese su usuario"/>
                        </div>
                        <div>
                            <label className="text-xs font-bold text-slate-500 uppercase block mb-1">Contraseña</label>
                            <input type="password" value={password} onChange={e => setPassword(e.target.value)} className="w-full bg-slate-800 border border-white/10 rounded-xl p-3 text-white focus:ring-2 focus:ring-blue-500 outline-none transition-all" placeholder="Ingrese su contraseña"/>
                        </div>
                        {loginError && <p className="text-red-400 text-sm text-center">{loginError}</p>}
                        <button type="submit" className={`w-full ${theme.primary} text-white font-bold py-3 rounded-xl shadow-lg hover:opacity-90 transition-all active:scale-95`}>Ingresar</button>
                    </form>
                </div>
            </div>
        );
    }
    return (
        <div className="relative h-[100dvh] w-full overflow-hidden">
            <InstallPWA config={config} />
            <PublicBookingView config={config} courts={courts} bookings={bookings} onAddBooking={handleAddBooking} />
            <button onClick={() => setShowLogin(true)} className="absolute top-[calc(env(safe-area-inset-top)+1rem)] right-16 md:right-4 z-[60] p-2 text-white/20 hover:text-white/70 transition-colors rounded-full" title="Acceso Admin"><Lock size={16}/></button>
        </div>
    );
  }

  return (
    <>
        <NotificationToast message={toast} onClose={() => setToast(null)} />
        <InstallPWA config={config} />
        <Layout activeView={activeView} onChangeView={setActiveView} config={config} role={user.role} onLogout={handleLogout}>
            {activeView === 'dashboard' && <Dashboard bookings={bookings} products={products} config={config} />}
            {activeView === 'bookings' && <BookingModule bookings={bookings} courts={courts} config={config} onUpdateStatus={handleUpdateStatus} onUpdateBooking={handleUpdateBooking} onAddBooking={handleAddBooking} onConvertToSeries={handleConvertToSeries} />}
            {activeView === 'pos' && <POSModule products={products} config={config} courts={courts} activeTabs={activeTabs} onProcessSale={handleProcessSale} onUpdateActiveTab={updateActiveTab} />}
            {activeView === 'inventory' && <InventoryModule products={products} config={config} onAddProduct={handleAddProduct} onUpdateProduct={handleUpdateProduct} onDeleteProduct={handleDeleteProduct} />}
            {activeView === 'activity' && <ActivityModule activities={activities} config={config} />}
            
            {activeView === 'cashbox' && <CashboxModule config={config} role={user.role} activities={activities} expenses={expenses} onLogActivity={handleLogActivity} />}
            {activeView === 'reports' && <ReportsModule bookings={bookings} activities={activities} expenses={expenses} onAddExpense={handleAddExpense} onDeleteExpense={handleDeleteExpense} />}
            
            {activeView === 'settings' && <SettingsView config={config} courts={courts} users={users} onUpdateConfig={handleUpdateConfig} onUpdateCourts={handleUpdateCourts} onUpdateUsers={handleUpdateUsers} />}
            
            {activeView === 'public' && <PublicBookingView config={config} courts={courts} bookings={bookings} onAddBooking={handleAddBooking} />}
        </Layout>
    </>
  );
};

const App = () => (
  <DialogProvider>
    <AppContent />
  </DialogProvider>
);

export default App;
