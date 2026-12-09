import { jsonError } from '@/lib/api-utils';

export async function DELETE() {
  return jsonError(
    'Pesanan historis bersifat Read-Only demi menjaga audit trail dan integritas Foreign Key (order_items & reviews).',
    403
  );
}

export async function PUT() {
  return jsonError(
    'Pesanan historis bersifat Read-Only dan tidak dapat diubah.',
    403
  );
}
