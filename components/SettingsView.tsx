import React, { useState } from 'react';
import { ClubConfig, Court, User, Advertisement, TournamentPlayer } from '../types';
import { 
    Settings, LayoutGrid, Activity, Calendar, Users, Megaphone, Flame, 
    Info, CreditCard, Percent, ImageIcon, CheckCircle, Plus, Edit2, Trash2, 
    Eye, EyeOff, X, Upload, Trophy, Trash, AlertTriangle, Clock
} from 'lucide-react';
import { useDialog } from './DialogProvider';
import { getPriceUnitMinutes, calculateCourtPrice, PriceUnitMinutes } from '../utils/pricing';

interface SettingsViewProps {
    config: ClubConfig;
    courts: Court[];
    users: User[];
    onUpdateConfig: (c: ClubConfig) => void;
    onUpdateCourts: (c: Court[]) => void;
    onUpdateUsers: (u: User[]) => void;
}

const processImage = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Error leyendo imagen'));
        reader.readAsDataURL(file);
        reader.onload = (event) => {
            const img = new Image();
            img.onerror = () => reject(new Error('Imagen inválida'));
            img.src = event.target?.result as string;
            img.onload = () => {
                const canvas = document.createElement('canvas');
                const MAX_WIDTH = 600;
                const scaleSize = img.width > 0 ? Math.min(1, MAX_WIDTH / img.width) : 1;
                canvas.width = Math.max(1, Math.round(img.width * scaleSize));
                canvas.height = Math.max(1, Math.round(img.height * scaleSize));
                const ctx = canvas.getContext('2d');
                if (ctx) {
                    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
                    resolve(canvas.toDataURL('image/jpeg', 0.75)); 
                } else {
                    resolve(event.target?.result as string);
                }
            };
        };
    });
};

const THEME_BUTTON_CLASSES: Record<'blue' | 'green' | 'red' | 'yellow', string> = {
    blue: 'bg-blue-600',
    green: 'bg-green-600',
    red: 'bg-red-600',
    yellow: 'bg-yellow-500',
};

export const SettingsView: React.FC<SettingsViewProps> = ({ config, courts, users, onUpdateConfig, onUpdateCourts, onUpdateUsers }) => {
    const { showAlert, showConfirm } = useDialog();
    const priceUnit = getPriceUnitMinutes(config);
    const [newCourtName, setNewCourtName] = useState('');
    const [activeTab, setActiveTab] = useState<'general' | 'courts' | 'schedule' | 'users' | 'ads' | 'promos' | 'gallery' | 'ranking'>('general');
    
    const [editingAd, setEditingAd] = useState<Advertisement | null>(null);
    const [adForm, setAdForm] = useState<Partial<Advertisement>>({ linkUrl: '', imageUrl: '', isActive: true });
    
    const [editingCourt, setEditingCourt] = useState<Court | null>(null);
    const [editingUser, setEditingUser] = useState<User | null>(null);
    const [userForm, setUserForm] = useState<User>({ id: '', name: '', username: '', password: '', role: 'OPERATOR' });

    // --- ESTADOS PARA EL RANKING Y HORARIO MÓVIL ---
    const [playerForm, setPlayerForm] = useState<Partial<TournamentPlayer>>({ name: '', points: 0, matchesPlayed: 0, category: '' });
    const [selectedScheduleDay, setSelectedScheduleDay] = useState<number>(0);

    const handleAdImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            try {
                const optimized = await processImage(file);
                setAdForm(prev => ({ ...prev, imageUrl: optimized }));
            } catch (error) {
                console.error("Error optimizando imagen de publicidad", error);
                await showAlert("No se pudo procesar la imagen seleccionada.", "Error de imagen");
            }
        }
    };
    
    const handleSaveAd = async () => {
        if (!adForm.imageUrl) {
            await showAlert("Debes subir una imagen para el banner.", "Imagen requerida");
            return;
        }
        let updatedAds;
        if (editingAd) updatedAds = config.ads.map(ad => ad.id === editingAd.id ? { ...ad, ...adForm } as Advertisement : ad);
        else updatedAds = [...config.ads, { id: `ad-${Date.now()}`, imageUrl: adForm.imageUrl!, linkUrl: adForm.linkUrl, isActive: true }];
        onUpdateConfig({ ...config, ads: updatedAds });
        setEditingAd(null); 
        setAdForm({ linkUrl: '', imageUrl: '', isActive: true });
    };

    const handleDeleteAd = async (id: string) => {
        const ok = await showConfirm('¿Eliminar este banner publicitario?', { title: 'Eliminar publicidad', danger: true, confirmLabel: 'Eliminar' });
        if (ok) {
            onUpdateConfig({ ...config, ads: config.ads.filter(a => a.id !== id) });
            if (editingAd?.id === id) { setEditingAd(null); setAdForm({ linkUrl: '', imageUrl: '', isActive: true }); }
        }
    };

    const toggleAdStatus = (id: string) => {
        onUpdateConfig({ ...config, ads: config.ads.map(a => a.id === id ? { ...a, isActive: !a.isActive } : a) });
    };

    const handleAddCourt = () => { 
        if (!newCourtName.trim()) return; 
        onUpdateCourts([...courts, { 
            id: `c${Date.now()}`, name: newCourtName.trim(), type: 'Indoor', 
            surfaceColor: config.courtColorTheme as any, status: 'AVAILABLE', 
            basePrice: 0, isOffer1Active: false, offer1Price: 0, offer1Label: '',
            isOffer2Active: false, offer2Price: 0, offer2Label: ''
        }]); 
        setNewCourtName(''); 
    };

    const handleUpdateCourt = (c: Court) => { 
        onUpdateCourts(courts.map(x => x.id === c.id ? c : x)); 
        setEditingCourt(null); 
    };

    const toggleCourtStatus = (id: string) => 
        onUpdateCourts(courts.map(c => c.id === id ? { ...c, status: c.status === 'AVAILABLE' ? 'MAINTENANCE' : 'AVAILABLE' } as Court : c));

    const handleDeleteCourt = async (id: string) => { 
        const ok = await showConfirm('¿Eliminar esta cancha de forma permanente?', { title: 'Eliminar cancha', danger: true, confirmLabel: 'Eliminar' });
        if (ok) onUpdateCourts(courts.filter(c => c.id !== id)); 
    };

    const handlePriceUnitChange = async (newUnit: PriceUnitMinutes) => {
        if (newUnit === priceUnit) return;
        const hasExistingPrices = courts.some(c => (c.basePrice || 0) > 0 || (c.offer1Price || 0) > 0 || (c.offer2Price || 0) > 0);
        if (hasExistingPrices) {
            const convert = await showConfirm(
                `Estás cambiando la unidad de cobro de cada ${priceUnit} min a cada ${newUnit} min.\n\n¿Deseas convertir automáticamente los precios actuales de las canchas para mantener exactamente el mismo valor por hora y hora y media?`,
                {
                    title: 'Ajustar precios de canchas',
                    confirmLabel: 'Sí, convertir precios',
                    cancelLabel: 'No, mantener importes',
                }
            );
            if (convert) {
                const factor = newUnit / priceUnit;
                const convertedCourts = courts.map(c => ({
                    ...c,
                    basePrice: Math.round((c.basePrice || 0) * factor),
                    offer1Price: Math.round((c.offer1Price || 0) * factor),
                    offer2Price: Math.round((c.offer2Price || 0) * factor),
                }));
                onUpdateCourts(convertedCourts);
            }
        }
        onUpdateConfig({ ...config, priceUnitMinutes: newUnit });
    };
    
    const handleSaveUser = async (e: React.FormEvent) => { 
        e.preventDefault();
        const cleanUsername = userForm.username.trim();
        const cleanName = userForm.name.trim();
        if (!cleanUsername || !cleanName || !userForm.password) return;

        const duplicate = users.some(u =>
            u.username.trim().toLowerCase() === cleanUsername.toLowerCase() &&
            u.id !== editingUser?.id
        );
        if (duplicate) {
            await showAlert(`Ya existe un usuario con el identificador "${cleanUsername}". Elige otro nombre de acceso.`, 'Usuario duplicado');
            return;
        }

        const sanitizedUser: User = { ...userForm, name: cleanName, username: cleanUsername };
        if (editingUser) onUpdateUsers(users.map(u => u.id === editingUser.id ? sanitizedUser : u)); 
        else onUpdateUsers([...users, { ...sanitizedUser, id: `u${Date.now()}` }]); 
        setEditingUser(null); 
        setUserForm({ id: '', name: '', username: '', password: '', role: 'OPERATOR' }); 
    };

    const handleDeleteUser = async (id: string) => { 
        if (users.length <= 1) {
            await showAlert("Debe haber al menos 1 usuario administrador activo.", "Acción no permitida");
            return;
        }
        const ok = await showConfirm('¿Eliminar este usuario del sistema?', { title: 'Eliminar usuario', danger: true, confirmLabel: 'Eliminar' });
        if (ok) onUpdateUsers(users.filter(u => u.id !== id)); 
    };
    
    const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => { 
        const file = e.target.files?.[0]; 
        if (file) { 
            try {
                const optimized = await processImage(file);
                onUpdateConfig({...config, logoUrl: optimized}); 
            } catch (error) {
                await showAlert("Error al procesar el logo. Intenta con otra imagen.", "Error de imagen");
            }
        }
    };

    const handleBgUpload = async (e: React.ChangeEvent<HTMLInputElement>) => { 
        const file = e.target.files?.[0]; 
        if (file) { 
            try {
                const optimized = await processImage(file);
                onUpdateConfig({...config, bookingBackgroundImage: optimized}); 
            } catch (error) {
                await showAlert("Error al procesar la imagen de fondo.", "Error de imagen");
            }
        }
    };

    // --- NUEVAS FUNCIONES DE GALERÍA Y RANKING ---
    const handleAddPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            try {
                const optimized = await processImage(file);
                const updatedGallery = [...(config.gallery || []), optimized];
                onUpdateConfig({ ...config, gallery: updatedGallery });
            } catch (error) {
                await showAlert("Error al procesar la foto.", "Error de imagen");
            }
        }
    };

    const handleAddPlayer = async () => {
        if (!playerForm.name || !playerForm.category) {
            await showAlert("El nombre y la categoría son obligatorios.", "Datos incompletos");
            return;
        }
        const newPlayer: TournamentPlayer = {
            id: Date.now().toString(),
            name: playerForm.name,
            points: playerForm.points || 0,
            matchesPlayed: playerForm.matchesPlayed || 0,
            category: playerForm.category
        };
        const updatedRanking = [...(config.tournamentRanking || []), newPlayer];
        onUpdateConfig({ ...config, tournamentRanking: updatedRanking });
        setPlayerForm({ name: '', points: 0, matchesPlayed: 0, category: '' });
    };

    return (
        <div className="w-full max-w-6xl mx-auto space-y-4 sm:space-y-6 pb-24 animate-in fade-in">
            <div className="bg-slate-900/60 backdrop-blur-md p-4 sm:p-6 rounded-2xl border border-white/10 flex flex-col lg:flex-row justify-between items-stretch lg:items-center gap-4">
                <div><h2 className="text-xl sm:text-2xl font-bold text-white flex items-center gap-2"><Settings className="text-blue-400 shrink-0" /> Configuración</h2></div>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:flex lg:flex-wrap gap-1.5 bg-slate-800/50 p-1.5 rounded-xl border border-white/5 w-full lg:w-auto">
                    {[
                        { id: 'general', label: 'General', icon: LayoutGrid }, 
                        { id: 'courts', label: 'Canchas', icon: Activity }, 
                        { id: 'schedule', label: 'Horarios', icon: Calendar }, 
                        { id: 'gallery', label: 'Galería', icon: ImageIcon },
                        { id: 'ranking', label: 'Ranking', icon: Trophy },
                        { id: 'users', label: 'Usuarios', icon: Users }, 
                        { id: 'ads', label: 'Publicidad', icon: Megaphone }, 
                        { id: 'promos', label: 'Promos', icon: Flame }
                    ].map(tab => (
                        <button 
                            key={tab.id} 
                            onClick={() => setActiveTab(tab.id as any)} 
                            className={`flex items-center justify-center lg:justify-start gap-2 px-3 py-2.5 lg:py-2 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap min-w-0 ${activeTab === tab.id ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-400 hover:text-white hover:bg-white/5'}`}
                        >
                            <tab.icon size={16} className="shrink-0"/> <span className="truncate">{tab.label}</span>
                        </button>
                    ))}
                </div>
            </div>

            <div className="bg-slate-900/60 backdrop-blur-md p-4 sm:p-6 md:p-8 rounded-2xl border border-white/10 min-h-[420px] sm:min-h-[500px] w-full">
                {activeTab === 'general' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8 animate-in fade-in">
                        <div className="space-y-6">
                            <h3 className="text-white font-bold text-lg border-b border-white/10 pb-2 flex items-center gap-2"><Info size={18}/> Datos del Club</h3>
                            <div>
                                <label className="block text-slate-400 text-xs font-bold uppercase mb-2">Nombre</label>
                                <input type="text" value={config.name} onChange={e => onUpdateConfig({...config, name: e.target.value})} className="w-full bg-slate-800 border border-white/10 rounded-lg p-3 text-white font-bold"/>
                            </div>
                            <div>
                                <label className="block text-slate-400 text-xs font-bold uppercase mb-2">WhatsApp Admin</label>
                                <input type="tel" value={config.ownerPhone} onChange={e => onUpdateConfig({...config, ownerPhone: e.target.value})} className="w-full bg-slate-800 border border-white/10 rounded-lg p-3 text-white"/>
                            </div>
                            <div>
                                <label className="block text-slate-400 text-xs font-bold uppercase mb-2">Alias Mercado Pago</label>
                                <div className="relative">
                                    <div className="absolute left-3 top-1/2 -translate-y-1/2 text-purple-400"><CreditCard size={18}/></div>
                                    <input 
                                        type="text" 
                                        value={config.mpAlias || ''} 
                                        onChange={e => onUpdateConfig({...config, mpAlias: e.target.value})} 
                                        className="w-full bg-slate-800 border border-white/10 rounded-lg py-3 pl-10 text-white uppercase placeholder-slate-600 focus:ring-2 focus:ring-purple-500" 
                                        placeholder="ALIAS.EJEMPLO.MP"
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="block text-slate-400 text-xs font-bold uppercase mb-2">Comisión Mercado Pago (%)</label>
                                <div className="relative">
                                    <div className="absolute left-3 top-1/2 -translate-y-1/2 text-purple-400"><Percent size={18}/></div>
                                    <input type="number" min="0" value={config.mpFeePercentage || 0} onChange={e => onUpdateConfig({...config, mpFeePercentage: parseFloat(e.target.value) || 0})} className="w-full bg-slate-800 border border-white/10 rounded-lg py-3 pl-10 text-white font-mono placeholder-slate-600 focus:ring-2 focus:ring-purple-500"/>
                                </div>
                            </div>
                        </div>
                        <div className="space-y-6">
                            <h3 className="text-white font-bold text-lg border-b border-white/10 pb-2 flex items-center gap-2"><ImageIcon size={18}/> Visuales</h3>
                            <div className="bg-slate-800/30 p-4 rounded-xl border border-white/5 flex items-center gap-4">
                                <div className="w-16 h-16 bg-slate-800 rounded-lg flex items-center justify-center overflow-hidden border border-white/10">
                                    {config.logoUrl ? <img src={config.logoUrl} className="w-full h-full object-cover"/> : <ImageIcon className="text-slate-600"/>}
                                </div>
                                <div className="flex-1">
                                    <div className="text-sm font-bold text-white mb-1">Logo del Club</div>
                                    <label className="inline-block bg-blue-600/20 text-blue-400 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer hover:bg-blue-600/30 transition-colors">
                                        Subir Imagen <input type="file" className="hidden" onChange={handleLogoUpload}/>
                                    </label>
                                </div>
                            </div>
                            <div className="bg-slate-800/30 p-4 rounded-xl border border-white/5 flex items-center gap-4">
                                <div className="w-16 h-16 bg-slate-800 rounded-lg flex items-center justify-center overflow-hidden border border-white/10">
                                    {config.bookingBackgroundImage ? <img src={config.bookingBackgroundImage} className="w-full h-full object-cover"/> : <ImageIcon className="text-slate-600"/>}
                                </div>
                                <div className="flex-1">
                                    <div className="text-sm font-bold text-white mb-1">Fondo Reservas</div>
                                    <label className="inline-block bg-blue-600/20 text-blue-400 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer hover:bg-blue-600/30 transition-colors">
                                        Subir Imagen <input type="file" className="hidden" onChange={handleBgUpload}/>
                                    </label>
                                </div>
                            </div>
                            <div>
                                <label className="block text-slate-400 text-xs font-bold uppercase mb-2">Tema de Color</label>
                                <div className="grid grid-cols-4 gap-3">
                                    {(['blue','green','red','yellow'] as const).map((color) => (
                                        <button 
                                            key={color} 
                                            onClick={() => onUpdateConfig({...config, courtColorTheme: color})} 
                                            className={`h-12 rounded-lg border-2 flex items-center justify-center transition-all ${config.courtColorTheme === color ? 'border-white ring-2 ring-white/20' : 'border-transparent opacity-60 hover:opacity-100'} ${THEME_BUTTON_CLASSES[color]}`}
                                        >
                                            {config.courtColorTheme === color && <CheckCircle className="text-white drop-shadow-md" size={20}/>}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {activeTab === 'courts' && (
                    <div className="space-y-6 animate-in fade-in">
                        {/* Aviso y selector de fraccionamiento */}
                        <div className="bg-blue-500/10 border border-blue-500/25 p-4 sm:p-5 rounded-2xl space-y-4">
                            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                                <div className="flex items-start gap-3 min-w-0">
                                    <div className="bg-blue-500/20 p-2.5 rounded-xl text-blue-400 shrink-0 mt-0.5">
                                        <Clock size={20}/>
                                    </div>
                                    <div className="min-w-0">
                                        <h4 className="text-white font-bold text-sm uppercase tracking-wide">Fraccionamiento de Tarifa Base</h4>
                                        <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                                            Usa <strong className="text-white">cada 30 min</strong> para cubrir sin errores tanto turnos de <strong className="text-white">1 hora (2 bloques)</strong> como de <strong className="text-white">1h 30m (3 bloques)</strong>. Actualmente cada precio cargado equivale a <strong className="text-blue-300">{priceUnit} minutos</strong>.
                                        </p>
                                    </div>
                                </div>
                                <div className="grid grid-cols-3 gap-2 w-full md:w-auto shrink-0">
                                    {([
                                        { unit: 30 as PriceUnitMinutes, title: '30 min', sub: 'Recomendado' },
                                        { unit: 60 as PriceUnitMinutes, title: '60 min', sub: '1 hora' },
                                        { unit: 90 as PriceUnitMinutes, title: '90 min', sub: '1h 30m' },
                                    ]).map(opt => (
                                        <button
                                            key={opt.unit}
                                            type="button"
                                            onClick={() => handlePriceUnitChange(opt.unit)}
                                            className={`px-2 sm:px-3 py-2 rounded-xl border text-center transition-all ${priceUnit === opt.unit ? 'bg-blue-600 border-blue-400 text-white shadow-lg shadow-blue-600/20' : 'bg-slate-900/70 border-white/10 text-slate-400 hover:text-white hover:bg-slate-800'}`}
                                        >
                                            <div className="text-xs font-black">{opt.title}</div>
                                            <div className="text-[10px] opacity-80 truncate">{opt.sub}</div>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>

                        <div className="flex flex-col sm:flex-row gap-2">
                            <input type="text" value={newCourtName} onChange={e => setNewCourtName(e.target.value)} placeholder="Nombre nueva cancha..." className="flex-1 min-w-0 bg-slate-800 border border-white/10 rounded-xl px-4 py-3 text-white focus:ring-2 focus:ring-blue-500"/>
                            <button onClick={handleAddCourt} disabled={!newCourtName} className="bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white px-6 py-3 rounded-xl font-bold flex items-center justify-center gap-2 shrink-0"><Plus size={18}/> Crear</button>
                        </div>
                        <div className="grid gap-4">
                            {courts.map(c => {
                                const price60 = calculateCourtPrice(c.basePrice, 60, priceUnit);
                                const price90 = calculateCourtPrice(c.basePrice, 90, priceUnit);
                                return (
                                <div key={c.id} className="bg-slate-800/50 p-4 rounded-xl border border-white/5 flex flex-col md:flex-row items-center gap-4 hover:border-white/20 transition-all">
                                    <div className={`w-full h-1.5 md:w-2 md:h-auto md:self-stretch rounded-full shrink-0 ${c.status === 'AVAILABLE' ? 'bg-green-500' : 'bg-yellow-500'}`}></div>
                                    <div className="flex-1 min-w-0 w-full text-center md:text-left">
                                        <h4 className="font-bold text-white text-lg truncate">{c.name}</h4>
                                        <div className="flex flex-wrap gap-2 justify-center md:justify-start mt-1.5 text-xs">
                                            <span className="bg-white/10 px-2 py-0.5 rounded text-slate-300">{c.type === 'Indoor' ? 'Techada' : 'Descubierta'}</span>
                                            <span className="text-green-400 font-mono border border-green-500/30 px-2 py-0.5 rounded bg-green-500/10">${c.basePrice.toLocaleString()} / {priceUnit}m</span>
                                            <span className="text-slate-300 font-mono border border-white/10 px-2 py-0.5 rounded bg-slate-900/60">1h: ${price60.toLocaleString()}</span>
                                            <span className="text-slate-300 font-mono border border-white/10 px-2 py-0.5 rounded bg-slate-900/60">1h30: ${price90.toLocaleString()}</span>
                                        </div>
                                    </div>
                                    <div className="flex flex-wrap justify-center md:justify-end gap-2 w-full md:w-auto shrink-0">
                                        <button onClick={() => toggleCourtStatus(c.id)} className={`px-3 py-2 rounded-lg text-xs font-bold border transition-colors ${c.status === 'AVAILABLE' ? 'border-green-500/30 text-green-400 hover:bg-green-500/10' : 'border-yellow-500/30 text-yellow-400 hover:bg-yellow-500/10'}`}>{c.status === 'AVAILABLE' ? 'DISPONIBLE' : 'MANTENIMIENTO'}</button>
                                        <button onClick={() => setEditingCourt(c)} className="p-2 bg-blue-500/10 text-blue-400 rounded-lg hover:bg-blue-500/20"><Edit2 size={18}/></button>
                                        <button onClick={() => handleDeleteCourt(c.id)} className="p-2 bg-red-500/10 text-red-400 rounded-lg hover:bg-red-500/20"><Trash2 size={18}/></button>
                                    </div>
                                </div>
                                );
                            })}
                        </div>
                    </div>
                )}

                {activeTab === 'schedule' && (
                    <div className="space-y-6 animate-in fade-in">
                        <div className="bg-slate-800/50 p-4 sm:p-6 rounded-xl border border-white/5">
                            <h3 className="text-white font-bold text-lg mb-4 flex items-center gap-2"><Calendar size={20}/> Grilla de Disponibilidad</h3>

                            {/* Vista Móvil: Día por día sin scroll horizontal */}
                            <div className="md:hidden space-y-4">
                                <div className="grid grid-cols-7 gap-1">
                                    {['Lun', 'Mar', 'Mie', 'Jue', 'Vie', 'Sab', 'Dom'].map((day, dIndex) => (
                                        <button
                                            key={day}
                                            type="button"
                                            onClick={() => setSelectedScheduleDay(dIndex)}
                                            className={`py-2 rounded-lg text-[11px] font-bold uppercase transition-colors ${selectedScheduleDay === dIndex ? 'bg-blue-600 text-white shadow' : 'bg-slate-900/70 text-slate-400 hover:text-white border border-white/5'}`}
                                        >
                                            {day}
                                        </button>
                                    ))}
                                </div>
                                <p className="text-[11px] text-slate-400">Toca cada hora para habilitar o cerrar turnos del día seleccionado.</p>
                                <div className="grid grid-cols-4 gap-2">
                                    {Array.from({length: 24}, (_, h) => {
                                        const daySchedule = config.schedule && config.schedule[selectedScheduleDay] ? config.schedule[selectedScheduleDay] : Array(24).fill(false);
                                        const isOpen = daySchedule[h];
                                        return (
                                            <button
                                                key={h}
                                                type="button"
                                                onClick={() => {
                                                    const newSchedule = config.schedule ? config.schedule.map(row => [...row]) : Array(7).fill(null).map(() => Array(24).fill(false));
                                                    if (!newSchedule[selectedScheduleDay]) newSchedule[selectedScheduleDay] = Array(24).fill(false);
                                                    newSchedule[selectedScheduleDay][h] = !newSchedule[selectedScheduleDay][h];
                                                    onUpdateConfig({...config, schedule: newSchedule});
                                                }}
                                                className={`py-2.5 rounded-lg text-xs font-mono font-bold border transition-all ${isOpen ? 'bg-blue-600 border-blue-400 text-white shadow' : 'bg-slate-900/80 border-white/10 text-slate-500'}`}
                                            >
                                                {h.toString().padStart(2, '0')}:00
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Vista Escritorio: Matriz completa */}
                            <div className="hidden md:block overflow-x-auto pb-4">
                                <div className="min-w-[1000px]">
                                    <div className="flex mb-2">
                                        <div className="w-24 shrink-0"></div>
                                        {Array.from({length: 24}, (_, i) => i).map(h => (
                                            <div key={h} className="flex-1 text-center text-[10px] text-slate-500 font-mono font-bold">{h.toString().padStart(2, '0')}:00</div>
                                        ))}
                                    </div>
                                    {['Lun', 'Mar', 'Mie', 'Jue', 'Vie', 'Sab', 'Dom'].map((day, dIndex) => { 
                                        const daySchedule = config.schedule && config.schedule[dIndex] ? config.schedule[dIndex] : Array(24).fill(false); 
                                        return (
                                            <div key={day} className="flex items-center mb-1 gap-1">
                                                <div className="w-24 shrink-0 text-sm font-bold text-slate-300 uppercase tracking-wider">{day}</div>
                                                {Array.from({length: 24}, (_, i) => i).map(h => { 
                                                    const isOpen = daySchedule[h]; 
                                                    return (
                                                        <button 
                                                            key={h} 
                                                            onClick={() => { 
                                                                const newSchedule = config.schedule ? config.schedule.map(row => [...row]) : Array(7).fill(null).map(() => Array(24).fill(false)); 
                                                                if (!newSchedule[dIndex]) newSchedule[dIndex] = Array(24).fill(false); 
                                                                newSchedule[dIndex][h] = !newSchedule[dIndex][h]; 
                                                                onUpdateConfig({...config, schedule: newSchedule}); 
                                                            }} 
                                                            className={`flex-1 h-8 rounded-sm transition-all border border-white/5 ${isOpen ? 'bg-blue-600 hover:bg-blue-500' : 'bg-slate-800/50 hover:bg-slate-700'}`} 
                                                        />
                                                    ); 
                                                })}
                                            </div>
                                        ); 
                                    })}
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {activeTab === 'users' && (
                    <div className="space-y-6 animate-in fade-in">
                        <div className="flex flex-wrap justify-between items-center gap-3 mb-4 sm:mb-6">
                            <h3 className="text-white font-bold text-lg">Personal Autorizado</h3>
                            <button onClick={() => { setEditingUser(null); setUserForm({ id: `u${Date.now()}`, name: '', username: '', password: '', role: 'OPERATOR' }); }} className="bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-lg font-bold flex items-center gap-2 text-sm shadow-lg shadow-blue-600/20 shrink-0"><Plus size={16}/> Crear Usuario</button>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {users.map(u => (
                                <div key={u.id} className="bg-slate-800/50 p-4 rounded-xl border border-white/5 flex flex-col gap-3 min-w-0">
                                    <div className="flex justify-between items-start gap-2">
                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className={`w-10 h-10 rounded-full shrink-0 flex items-center justify-center text-white font-bold ${u.role === 'ADMIN' ? 'bg-purple-600' : 'bg-blue-600'}`}>{u.name.charAt(0).toUpperCase()}</div>
                                            <div className="min-w-0">
                                                <h4 className="font-bold text-white leading-tight truncate">{u.name}</h4>
                                                <p className="text-xs text-slate-400 truncate">@{u.username}</p>
                                            </div>
                                        </div>
                                        <span className="text-[10px] font-bold px-2 py-1 rounded border border-white/10 text-slate-400 shrink-0">{u.role}</span>
                                    </div>
                                    <div className="flex gap-2 mt-2">
                                        <button onClick={() => { setEditingUser(u); setUserForm(u); }} className="flex-1 py-1.5 text-xs font-bold text-blue-300 bg-blue-500/10 rounded">Editar</button>
                                        <button onClick={() => handleDeleteUser(u.id)} className="flex-1 py-1.5 text-xs font-bold text-red-300 bg-red-500/10 rounded">Eliminar</button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {activeTab === 'ads' && (
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 animate-in fade-in">
                        <div className="lg:col-span-1 bg-slate-800/50 p-4 sm:p-6 rounded-xl border border-white/5 space-y-4 h-fit">
                            <h3 className="text-white font-bold text-lg mb-2 flex items-center gap-2">{editingAd ? <Edit2 size={18}/> : <Plus size={18}/>} {editingAd ? 'Editar Banner' : 'Nuevo Banner'}</h3>
                            <div>
                                <label className="block text-slate-400 text-xs font-bold uppercase mb-1">Enlace URL</label>
                                <input type="text" placeholder="https://..." value={adForm.linkUrl || ''} onChange={e => setAdForm({...adForm, linkUrl: e.target.value})} className="w-full bg-slate-900 border border-white/10 rounded-lg p-3 text-white"/>
                            </div>
                            <div>
                                <label className="block text-slate-400 text-xs font-bold uppercase mb-1">Imagen</label>
                                <div className="w-full h-32 bg-slate-900 rounded-lg border-2 border-dashed border-white/20 flex items-center justify-center relative overflow-hidden group hover:border-blue-500 transition-colors">
                                    {adForm.imageUrl ? <img src={adForm.imageUrl} className="w-full h-full object-cover" /> : <div className="text-center p-4"><ImageIcon className="mx-auto text-slate-500 mb-2"/><span className="text-xs text-slate-500">Subir Imagen</span></div>}
                                    <input type="file" className="absolute inset-0 opacity-0 cursor-pointer" accept="image/*" onChange={handleAdImageUpload}/>
                                </div>
                            </div>
                            <div className="flex gap-2">
                                {editingAd && <button onClick={() => { setEditingAd(null); setAdForm({linkUrl: '', imageUrl: '', isActive: true}); }} className="flex-1 bg-slate-700 text-white p-2 rounded-lg font-bold">Cancelar</button>}
                                <button onClick={handleSaveAd} disabled={!adForm.imageUrl} className="flex-1 bg-blue-600 text-white p-2 rounded-lg font-bold disabled:opacity-50">Guardar</button>
                            </div>
                        </div>
                        <div className="lg:col-span-2 space-y-4">
                            <div className="bg-slate-800/30 p-4 rounded-xl border border-white/5 flex flex-wrap justify-between items-center gap-3">
                                <span className="text-white font-bold text-sm sm:text-base">Intervalo de Rotación (seg)</span>
                                <input type="number" min="2" value={config.adRotationInterval || 5} onChange={(e) => onUpdateConfig({...config, adRotationInterval: parseInt(e.target.value, 10) || 5})} className="w-16 bg-slate-900 border border-white/10 rounded p-2 text-center text-white"/>
                            </div>
                            <div className="space-y-3">
                                {config.ads.map((ad, i) => (
                                    <div key={ad.id} className="bg-slate-800/50 p-3 rounded-xl flex items-center gap-3 sm:gap-4">
                                        <div className="w-16 sm:w-20 h-12 bg-slate-900 rounded overflow-hidden shrink-0"><img src={ad.imageUrl} className="w-full h-full object-cover"/></div>
                                        <div className="flex-1 min-w-0"><p className="text-white font-bold text-sm truncate">Banner {i+1}</p></div>
                                        <div className="flex gap-2 shrink-0">
                                            <button onClick={() => toggleAdStatus(ad.id)} className={`p-2 rounded ${ad.isActive ? 'text-green-400 bg-green-500/10' : 'text-slate-500 bg-slate-700/50'}`}>{ad.isActive ? <Eye size={16}/> : <EyeOff size={16}/>}</button>
                                            <button onClick={() => handleDeleteAd(ad.id)} className="p-2 text-red-400 bg-red-500/10 rounded"><Trash2 size={16}/></button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                )}
                
                {activeTab === 'promos' && (
                    <div className="max-w-2xl mx-auto space-y-6 animate-in fade-in">
                        <div className="bg-slate-800/50 p-4 sm:p-6 rounded-2xl border border-white/5 space-y-6">
                            <div className="flex items-center justify-between gap-4">
                                <div className="min-w-0">
                                    <h4 className="text-white font-bold text-base sm:text-lg">Promo "Turno Largo" (2hs)</h4>
                                    <p className="text-xs text-slate-400">Descuento automático al reservar 4 bloques consecutivos de 30 min (120 min).</p>
                                </div>
                                <button onClick={() => onUpdateConfig({...config, promoActive: !config.promoActive})} className={`w-12 h-6 shrink-0 rounded-full transition-colors relative ${config.promoActive ? 'bg-green-500' : 'bg-slate-700'}`}>
                                    <div className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-transform ${config.promoActive ? 'left-7' : 'left-1'}`}></div>
                                </button>
                            </div>
                            <div className="bg-amber-500/10 border border-amber-500/20 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-amber-200">
                                <AlertTriangle size={16} className="text-amber-400 shrink-0 mt-0.5"/>
                                <span>
                                    Aviso: Cuando está activa, reemplaza el cálculo normal de 2 horas (4 × 30 min) en la web pública. Verifica que el precio fijo sea menor al valor normal de 2 horas de tus canchas{courts.length > 0 ? ` (actualmente entre $${Math.min(...courts.map(c => calculateCourtPrice(c.basePrice, 120, priceUnit))).toLocaleString()} y $${Math.max(...courts.map(c => calculateCourtPrice(c.basePrice, 120, priceUnit))).toLocaleString()})` : ''}.
                                </span>
                            </div>
                            {config.promoActive && (
                                <div className="space-y-4 pt-4 border-t border-white/5">
                                    <div>
                                        <label className="text-xs text-slate-400 font-bold block mb-1">Precio Fijo (por 2 horas / 4 bloques)</label>
                                        <input type="number" value={config.promoPrice} onChange={e => onUpdateConfig({...config, promoPrice: parseFloat(e.target.value) || 0})} className="w-full bg-slate-900 border border-white/10 rounded-lg p-3 text-white font-bold text-lg"/>
                                    </div>
                                    <div>
                                        <label className="text-xs text-slate-400 font-bold block mb-1">Texto Beneficio</label>
                                        <input type="text" value={config.promoText} onChange={e => onUpdateConfig({...config, promoText: e.target.value})} className="w-full bg-slate-900 border border-white/10 rounded-lg p-3 text-white" placeholder="Ej: ¡Gaseosa Gratis!"/>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* --- NUEVAS SECCIONES --- */}
                {activeTab === 'gallery' && (
                    <div className="animate-in fade-in space-y-6 sm:space-y-8">
                        <div className="flex flex-wrap justify-between items-center gap-3">
                            <h3 className="text-white font-bold text-lg uppercase italic tracking-tighter">Galería de Fotos</h3>
                            <label className="bg-blue-600 hover:bg-blue-500 text-white px-4 sm:px-6 py-2.5 sm:py-3 rounded-2xl font-black uppercase text-xs cursor-pointer flex items-center gap-2 transition-all active:scale-95 shadow-xl shadow-blue-900/20 shrink-0">
                                <Plus size={18}/> Añadir Foto 
                                <input type="file" className="hidden" accept="image/*" onChange={handleAddPhoto}/>
                            </label>
                        </div>
                        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-3 sm:gap-4">
                            {config.gallery?.map((img, i) => (
                                <div key={i} className="aspect-video rounded-2xl overflow-hidden border border-white/10 group relative bg-slate-900">
                                    <img src={img} className="w-full h-full object-cover"/>
                                    <button onClick={() => onUpdateConfig({ ...config, gallery: (config.gallery || []).filter((_, idx) => idx !== i) })} className="absolute top-2 right-2 p-2 bg-red-600 text-white rounded-lg opacity-90 sm:opacity-0 sm:group-hover:opacity-100 transition-all hover:scale-105">
                                        <Trash size={16}/>
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {activeTab === 'ranking' && (
                    <div className="space-y-6 animate-in fade-in">
                        <div className="bg-slate-800/50 p-4 sm:p-6 rounded-2xl border border-white/5">
                            <h3 className="text-white font-bold text-base sm:text-lg mb-4 flex items-center gap-2"><Trophy size={20} className="text-yellow-500 shrink-0"/> Agregar Jugador al Ranking</h3>
                            <div className="grid grid-cols-2 md:grid-cols-6 gap-3 sm:gap-4">
                                <div className="col-span-2">
                                    <input type="text" placeholder="Nombre Jugador" value={playerForm.name} onChange={e => setPlayerForm({...playerForm, name: e.target.value})} className="w-full bg-slate-900 border border-white/10 rounded-xl p-3 text-white text-sm outline-none focus:ring-2 focus:ring-blue-500"/>
                                </div>
                                <div className="col-span-2 md:col-span-1">
                                    <input type="text" placeholder="Cat. (Ej: 7ma)" value={playerForm.category || ''} onChange={e => setPlayerForm({...playerForm, category: e.target.value})} className="w-full bg-slate-900 border border-white/10 rounded-xl p-3 text-white text-sm outline-none focus:ring-2 focus:ring-blue-500 uppercase"/>
                                </div>
                                <div>
                                    <input type="number" placeholder="Puntos" value={playerForm.points || ''} onChange={e => setPlayerForm({...playerForm, points: parseInt(e.target.value, 10) || 0})} className="w-full bg-slate-900 border border-white/10 rounded-xl p-3 text-white text-sm outline-none focus:ring-2 focus:ring-blue-500"/>
                                </div>
                                <div>
                                    <input type="number" placeholder="Partidos" value={playerForm.matchesPlayed || ''} onChange={e => setPlayerForm({...playerForm, matchesPlayed: parseInt(e.target.value, 10) || 0})} className="w-full bg-slate-900 border border-white/10 rounded-xl p-3 text-white text-sm outline-none focus:ring-2 focus:ring-blue-500"/>
                                </div>
                                <button onClick={handleAddPlayer} disabled={!playerForm.name || !playerForm.category} className="col-span-2 md:col-span-1 py-3 md:py-0 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-black uppercase text-xs disabled:opacity-50 transition-colors">
                                    Agregar
                                </button>
                            </div>
                        </div>

                        <div className="bg-slate-900/60 rounded-2xl border border-white/10 overflow-hidden shadow-lg">
                            <div className="overflow-x-auto">
                                <table className="w-full text-left">
                                    <thead className="bg-white/5 text-[10px] font-black uppercase text-slate-400 tracking-widest border-b border-white/5">
                                        <tr>
                                            <th className="p-3 sm:p-4">Jugador</th>
                                            <th className="p-3 sm:p-4 text-center hidden sm:table-cell">Partidos</th>
                                            <th className="p-3 sm:p-4 text-center text-yellow-500">Puntos</th>
                                            <th className="p-3 sm:p-4 text-right">Acciones</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-white/5">
                                        {config.tournamentRanking && config.tournamentRanking.length > 0 ? (
                                            [...config.tournamentRanking].sort((a,b) => b.points - a.points).map((p, i) => (
                                                <tr key={p.id} className="hover:bg-white/5 transition-colors">
                                                    <td className="p-3 sm:p-4">
                                                        <div className="flex flex-wrap items-center gap-1.5 sm:gap-3">
                                                            <span className="font-bold text-slate-500 text-xs sm:text-sm">#{i+1}</span>
                                                            <span className="font-bold text-white uppercase italic text-sm sm:text-base break-words">{p.name}</span>
                                                            <span className="text-[10px] text-blue-400 bg-blue-500/10 border border-blue-500/20 px-2 py-0.5 rounded font-black uppercase tracking-widest whitespace-nowrap">Cat. {p.category}</span>
                                                            <span className="sm:hidden text-[10px] text-slate-400 font-mono">({p.matchesPlayed} PJ)</span>
                                                        </div>
                                                    </td>
                                                    <td className="p-3 sm:p-4 text-center text-slate-400 font-mono hidden sm:table-cell">{p.matchesPlayed}</td>
                                                    <td className="p-3 sm:p-4 text-center font-mono font-bold text-yellow-400">{p.points}</td>
                                                    <td className="p-3 sm:p-4 text-right">
                                                        <button onClick={() => onUpdateConfig({ ...config, tournamentRanking: (config.tournamentRanking || []).filter(x => x.id !== p.id) })} className="p-2 text-slate-500 hover:text-red-400 transition-colors rounded-lg hover:bg-red-500/10">
                                                            <Trash2 size={16}/>
                                                        </button>
                                                    </td>
                                                </tr>
                                            ))
                                        ) : (
                                            <tr><td colSpan={4} className="p-8 text-center text-slate-500 italic">No hay jugadores en el ranking.</td></tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {editingCourt && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
                    <div className="bg-slate-900 border border-white/10 rounded-2xl w-full max-w-lg shadow-2xl p-4 sm:p-6 max-h-[90dvh] overflow-y-auto">
                        <div className="flex items-center justify-between gap-2 mb-4">
                            <h3 className="text-lg sm:text-xl font-bold text-white truncate">Editar {editingCourt.name}</h3>
                            <button onClick={() => setEditingCourt(null)} className="text-slate-400 hover:text-white p-1 shrink-0"><X size={20}/></button>
                        </div>
                        <div className="space-y-4">
                            <div className="bg-amber-500/10 border border-amber-500/25 rounded-xl p-3 flex items-start gap-2.5 text-xs text-amber-200">
                                <AlertTriangle size={16} className="text-amber-400 shrink-0 mt-0.5"/>
                                <span>
                                    <strong className="text-white">Aviso al Administrador:</strong> Ingresá el valor correspondiente a <strong className="text-white">{priceUnit} minutos</strong>. El sistema multiplica proporcionalmente según los bloques de 30 min elegidos (1 hora o 1h 30m).
                                </span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                                <div><label className="text-xs text-slate-400 block mb-1">Nombre</label><input type="text" value={editingCourt.name} onChange={e => setEditingCourt({...editingCourt, name: e.target.value})} className="w-full bg-slate-800 border border-white/10 rounded-lg p-3 text-white"/></div>
                                <div><label className="text-xs text-slate-400 block mb-1">Tipo</label><select value={editingCourt.type} onChange={e => setEditingCourt({...editingCourt, type: e.target.value as any})} className="w-full bg-slate-800 border border-white/10 rounded-lg p-3 text-white"><option value="Indoor">Techada</option><option value="Outdoor">Descubierta</option></select></div>
                            </div>
                            <div>
                                <label className="text-xs text-slate-400 block mb-1">Precio Base (cada {priceUnit} min)</label>
                                <input type="number" value={editingCourt.basePrice} onChange={e => setEditingCourt({...editingCourt, basePrice: parseFloat(e.target.value) || 0})} className="w-full bg-slate-800 border border-white/10 rounded-lg p-3 text-white font-mono font-bold"/>
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2 text-center">
                                    {[
                                        { label: '30 min', mins: 30 },
                                        { label: '1 hora', mins: 60 },
                                        { label: '1h 30m', mins: 90 },
                                        { label: '2 horas', mins: 120 },
                                    ].map(tier => (
                                        <div key={tier.mins} className="bg-slate-800/70 border border-white/5 rounded-lg py-1.5 px-1">
                                            <div className="text-[10px] text-slate-400 uppercase">{tier.label}</div>
                                            <div className="text-xs font-mono font-bold text-green-400">${calculateCourtPrice(editingCourt.basePrice, tier.mins, priceUnit).toLocaleString()}</div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="bg-slate-800/40 p-3.5 sm:p-4 rounded-xl border border-white/5 space-y-3">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-bold text-slate-300 uppercase">Tarifa Especial 1 (ej: Horario Valle)</span>
                                    <input type="checkbox" checked={!!editingCourt.isOffer1Active} onChange={e => setEditingCourt({...editingCourt, isOffer1Active: e.target.checked})} className="rounded shrink-0"/>
                                </div>
                                {editingCourt.isOffer1Active && (
                                    <div className="space-y-2">
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                                            <input type="text" placeholder="Nombre (ej: Mañana)" value={editingCourt.offer1Label || ''} onChange={e => setEditingCourt({...editingCourt, offer1Label: e.target.value})} className="w-full bg-slate-900 border border-white/10 rounded-lg p-2.5 text-white text-sm"/>
                                            <input type="number" placeholder={`Precio ${priceUnit}m`} value={editingCourt.offer1Price || ''} onChange={e => setEditingCourt({...editingCourt, offer1Price: parseFloat(e.target.value) || 0})} className="w-full bg-slate-900 border border-white/10 rounded-lg p-2.5 text-white text-sm font-mono"/>
                                        </div>
                                        <p className="text-[11px] text-slate-400 font-mono">
                                            1h: ${calculateCourtPrice(editingCourt.offer1Price || 0, 60, priceUnit).toLocaleString()} · 1h 30m: ${calculateCourtPrice(editingCourt.offer1Price || 0, 90, priceUnit).toLocaleString()}
                                        </p>
                                    </div>
                                )}
                            </div>

                            <div className="bg-slate-800/40 p-3.5 sm:p-4 rounded-xl border border-white/5 space-y-3">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-bold text-slate-300 uppercase">Tarifa Especial 2 (ej: Nocturna / Fijo)</span>
                                    <input type="checkbox" checked={!!editingCourt.isOffer2Active} onChange={e => setEditingCourt({...editingCourt, isOffer2Active: e.target.checked})} className="rounded shrink-0"/>
                                </div>
                                {editingCourt.isOffer2Active && (
                                    <div className="space-y-2">
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                                            <input type="text" placeholder="Nombre (ej: Noche)" value={editingCourt.offer2Label || ''} onChange={e => setEditingCourt({...editingCourt, offer2Label: e.target.value})} className="w-full bg-slate-900 border border-white/10 rounded-lg p-2.5 text-white text-sm"/>
                                            <input type="number" placeholder={`Precio ${priceUnit}m`} value={editingCourt.offer2Price || ''} onChange={e => setEditingCourt({...editingCourt, offer2Price: parseFloat(e.target.value) || 0})} className="w-full bg-slate-900 border border-white/10 rounded-lg p-2.5 text-white text-sm font-mono"/>
                                        </div>
                                        <p className="text-[11px] text-slate-400 font-mono">
                                            1h: ${calculateCourtPrice(editingCourt.offer2Price || 0, 60, priceUnit).toLocaleString()} · 1h 30m: ${calculateCourtPrice(editingCourt.offer2Price || 0, 90, priceUnit).toLocaleString()}
                                        </p>
                                    </div>
                                )}
                            </div>

                            <div className="flex gap-3 pt-4"><button onClick={() => setEditingCourt(null)} className="flex-1 bg-slate-800 text-white font-bold py-3 rounded-xl">Cancelar</button><button onClick={() => handleUpdateCourt(editingCourt)} className="flex-1 bg-blue-600 text-white font-bold py-3 rounded-xl">Guardar</button></div>
                        </div>
                    </div>
                </div>
            )}
            
            {userForm.id && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-sm animate-in fade-in">
                    <div className="bg-slate-900 border border-white/10 rounded-2xl w-full max-w-md shadow-2xl p-4 sm:p-6 relative max-h-[90dvh] overflow-y-auto">
                        <button onClick={() => setUserForm({ ...userForm, id: '' })} className="absolute right-4 top-4 text-slate-400 hover:text-white"><X size={20}/></button>
                        <h3 className="text-xl font-bold text-white mb-6">{editingUser ? 'Editar Usuario' : 'Nuevo Usuario'}</h3>
                        <form onSubmit={handleSaveUser} className="space-y-4">
                            <div><label className="text-xs text-slate-400 block mb-1">Nombre</label><input required type="text" value={userForm.name} onChange={e => setUserForm({...userForm, name: e.target.value})} className="w-full bg-slate-800 border border-white/10 rounded-lg p-3 text-white"/></div>
                            <div><label className="text-xs text-slate-400 block mb-1">Usuario (Login)</label><input required type="text" value={userForm.username} onChange={e => setUserForm({...userForm, username: e.target.value})} className="w-full bg-slate-800 border border-white/10 rounded-lg p-3 text-white"/></div>
                            <div><label className="text-xs text-slate-400 block mb-1">Contraseña</label><input required type="text" value={userForm.password} onChange={e => setUserForm({...userForm, password: e.target.value})} className="w-full bg-slate-800 border border-white/10 rounded-lg p-3 text-white"/></div>
                            <div><label className="text-xs text-slate-400 block mb-1">Rol</label><select value={userForm.role} onChange={e => setUserForm({...userForm, role: e.target.value as any})} className="w-full bg-slate-800 border border-white/10 rounded-lg p-3 text-white"><option value="OPERATOR">Operador</option><option value="ADMIN">Administrador</option></select></div>
                            <div className="pt-4 flex gap-3"><button type="button" onClick={() => setUserForm({ ...userForm, id: '' })} className="flex-1 bg-slate-800 text-slate-300 font-bold py-3 rounded-xl">Cancelar</button><button type="submit" className="flex-1 bg-blue-600 text-white font-bold py-3 rounded-xl">Guardar</button></div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};
