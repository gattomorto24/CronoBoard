import { t } from '@/lib/i18n';
import type { Composer } from '../composer';

export function softwareArchitecture(c: Composer): void {
  c.text(0, 0, 800, t('Online shop: system overview'), { size: 32, weight: 650, lineHeight: 1.2 });
  c.text(0, 48, 800, t('Containers and the messages between them'), { size: 16, color: 'ink-2' });

  const zone = (x: number, y: number, w: number, h: number, title: string) => {
    c.box(x, y, w, h, '', { fill: null, stroke: 'line', strokeStyle: 'dashed', radius: 20 });
    c.text(x + 18, y + 12, w - 36, title, { size: 13, weight: 600, color: 'ink-2' });
  };
  zone(0, 108, 212, 420, t('Clients'));
  zone(276, 108, 200, 420, t('Edge'));
  zone(540, 108, 264, 420, t('Services'));
  zone(868, 108, 264, 420, t('Data and workers'));

  const style = { size: 14, weight: 400, lineHeight: 1.45 } as const;
  const web = c.box(22, 164, 168, 88, `**${t('Web app')}**\nReact`, { ...style, fill: 'blue-soft', stroke: 'blue' });
  const mobile = c.box(22, 384, 168, 88, `**${t('Mobile app')}**\nKotlin, Swift`, { ...style, fill: 'blue-soft', stroke: 'blue' });
  const gateway = c.box(298, 268, 156, 100, `**${t('API gateway')}**\n${t('Auth, limits')}`, { ...style, fill: 'violet-soft', stroke: 'violet' });
  const catalog = c.box(564, 156, 216, 76, `**${t('Catalogue')}**\nGo`, { ...style, fill: 'surface', stroke: 'gray' });
  const orders = c.box(564, 280, 216, 76, `**${t('Orders')}**\nNode.js`, { ...style, fill: 'surface', stroke: 'gray' });
  const queue = c.box(564, 404, 216, 76, `**${t('Event queue')}**\nRabbitMQ`, { ...style, fill: 'orange-soft', stroke: 'orange', radius: 38 });
  const cache = c.box(892, 156, 216, 76, `**Redis**\n${t('Product cache')}`, { ...style, fill: 'red-soft', stroke: 'red', shape: 'rounded', radius: 38 });
  const database = c.box(892, 280, 216, 76, `**PostgreSQL**\n${t('Orders, customers')}`, { ...style, fill: 'green-soft', stroke: 'green', radius: 38 });
  const mail = c.box(892, 404, 216, 76, `**${t('Notifications')}**\nPython`, { ...style, fill: 'surface', stroke: 'gray' });

  c.link(web, gateway, { from: 'right', to: 'left', kind: 'elbow', label: 'HTTPS' });
  c.link(mobile, gateway, { from: 'right', to: 'left', kind: 'elbow' });
  c.link(gateway, catalog, { from: 'right', to: 'left', kind: 'elbow' });
  c.link(gateway, orders, { from: 'right', to: 'left', kind: 'elbow', label: 'gRPC' });
  c.link(catalog, cache, { from: 'right', to: 'left', kind: 'straight', start: 'arrow' });
  c.link(orders, database, { from: 'right', to: 'left', kind: 'straight', start: 'arrow' });
  c.link(orders, queue, { from: 'bottom', to: 'top', kind: 'straight', style: 'dashed', stroke: 'orange' });
  c.link(queue, mail, { from: 'right', to: 'left', kind: 'straight', style: 'dashed', stroke: 'orange', label: t('events') });

  c.code(
    0,
    600,
    520,
    'order-created.event.ts',
    'typescript',
    `// ${t('Published once the payment is confirmed')}
export interface OrderCreated {
  type: 'order.created';
  orderId: string;
  customerId: string;
  total: { amount: number; currency: 'EUR' };
  createdAt: string;
}`,
  );
  c.table(
    544,
    600,
    [190, 398],
    [
      [t('Decision'), t('Why')],
      [t('Events for e-mail'), t('A slow mail server must not slow down checkout')],
      [t('One database'), t('Two people maintain this. Split it when it hurts')],
      [t('Cache in front of the catalogue'), t('90% of the traffic only reads products')],
    ],
  );
  c.note(1172, 108, 260, t('What happens to an order if the queue is down?'), { title: t('Open question'), color: '#FFE3CF', h: 140 });
  c.list(1172, 272, 260, t('Next'), [t('Load test the gateway'), t('Retry policy for events'), t('x Database backups')], { color: 'blue' });
}
