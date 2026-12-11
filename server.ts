import express from 'express';
import { createServer as createHttpServer } from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { MercadoPagoConfig, Preference } from 'mercadopago';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const HOST = '0.0.0.0';

interface ValidatedItem {
  id: string;
  title: string;
  unit_price: number;
  quantity: number;
}

const validatePreferenceItems = (rawItems: unknown): ValidatedItem[] | null => {
  if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 50) {
    return null;
  }
  const validated: ValidatedItem[] = [];
  for (let i = 0; i < rawItems.length; i++) {
    const item = rawItems[i];
    if (!item || typeof item !== 'object') return null;
    const title = typeof (item as any).title === 'string' ? (item as any).title.trim().slice(0, 150) : '';
    const unitPrice = Number((item as any).unit_price);
    const quantity = Number((item as any).quantity);
    if (!title || !Number.isFinite(unitPrice) || unitPrice <= 0 || !Number.isInteger(quantity) || quantity < 1 || quantity > 1000) {
      return null;
    }
    validated.push({
      id: `item-${i + 1}`,
      title,
      unit_price: Number(unitPrice.toFixed(2)),
      quantity,
    });
  }
  return validated;
};

async function startServer() {
  const app = express();
  const httpServer = createHttpServer(app);
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/create_preference', async (req, res) => {
    const accessToken = process.env.MP_ACCESS_TOKEN;
    if (!accessToken) {
      return res.status(503).json({ error: 'MP_ACCESS_TOKEN no configurado en el servidor.' });
    }

    const items = validatePreferenceItems(req.body?.items);
    if (!items) {
      return res.status(400).json({ error: 'Items inválidos para generar la preferencia de pago.' });
    }

    try {
      const client = new MercadoPagoConfig({ accessToken });
      const preference = new Preference(client);
      const originHeader = req.get('origin');
      const baseUrl = process.env.APP_URL || (originHeader && originHeader.startsWith('http') ? originHeader : `http://localhost:${PORT}`);

      const result = await preference.create({
        body: {
          items,
          back_urls: {
            success: baseUrl,
            failure: baseUrl,
            pending: baseUrl,
          },
          auto_return: 'approved',
        },
      });

      return res.status(200).json({ init_point: result.init_point });
    } catch (error) {
      console.error('Error creando preferencia Mercado Pago:', error);
      return res.status(500).json({ error: 'Error al crear la preferencia de Mercado Pago.' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, HOST, () => {
    console.log(`Padel Club Manager server running on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
