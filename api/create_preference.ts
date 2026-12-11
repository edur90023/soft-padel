import { MercadoPagoConfig, Preference } from 'mercadopago';

export default async function handler(req: any, res: any) {
  if (req.method === 'OPTIONS') {
    res.status(200).end();
    return;
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método no permitido' });
  }

  const accessToken = process.env.MP_ACCESS_TOKEN;
  if (!accessToken) {
    return res.status(503).json({ error: 'Falta configurar MP_ACCESS_TOKEN en el servidor' });
  }

  const rawItems = req.body?.items;
  if (!Array.isArray(rawItems) || rawItems.length === 0 || rawItems.length > 50) {
    return res.status(400).json({ error: 'Items inválidos' });
  }

  const items = rawItems.map((item: any, idx: number) => ({
    id: `item-${idx + 1}`,
    title: typeof item?.title === 'string' ? item.title.trim().slice(0, 150) : '',
    unit_price: Number(item?.unit_price),
    quantity: Number(item?.quantity),
  }));

  if (items.some(i => !i.title || !Number.isFinite(i.unit_price) || i.unit_price <= 0 || !Number.isInteger(i.quantity) || i.quantity < 1 || i.quantity > 1000)) {
    return res.status(400).json({ error: 'Datos de item inválidos' });
  }

  try {
    const client = new MercadoPagoConfig({ accessToken });
    const preference = new Preference(client);
    const origin = req.headers?.origin || 'https://www.mercadopago.com.ar';

    const result = await preference.create({
      body: {
        items,
        back_urls: {
          success: origin,
          failure: origin,
          pending: origin,
        },
        auto_return: 'approved',
      },
    });

    return res.status(200).json({ init_point: result.init_point });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Error al crear la preferencia de MP' });
  }
}
