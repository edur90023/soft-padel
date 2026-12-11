import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { licenseDb } from '../services/licenseService';

/**
 * Hook para controlar el estado del servicio remoto (Panel SaaS / Kill Switch).
 * Lee el ID de cliente desde VITE_LICENSE_ID para mantener el repositorio neutro.
 */
export const useLicense = () => {
  const [isLocked, setIsLocked] = useState(false);
  const [loading, setLoading] = useState(true);

  const LICENSE_ID = import.meta.env.VITE_LICENSE_ID;

  useEffect(() => {
    if (!LICENSE_ID || !licenseDb) {
      setIsLocked(false);
      setLoading(false);
      return;
    }

    const clientRef = doc(licenseDb, "clients", LICENSE_ID);

    const unsubscribe = onSnapshot(
      clientRef,
      (docSnapshot) => {
        if (docSnapshot.exists()) {
          const data = docSnapshot.data();
          setIsLocked(data.isActive === false);
        } else {
          setIsLocked(true);
        }
        setLoading(false);
      },
      () => {
        // Fail-safe de red: si hay corte de conexión temporal, no bloquea la operación
        setIsLocked(false);
        setLoading(false);
      }
    );

    return () => unsubscribe();
  }, [LICENSE_ID]);

  return { isLocked, loading };
};
