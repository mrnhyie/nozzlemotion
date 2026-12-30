import { all, insertId, one, run } from "./db";
import type { OrderStatus } from "./order-status";

export type OrderRow = {
  id: number;
  user_id: number | null;
  title: string;
  material: string;
  notes: string;
  status: string;
  quote_amount: string | null;
  config: string | null;
  tracking_token?: string | null;
  customer_name?: string | null;
  customer_phone?: string | null;
  customer_email?: string | null;
  delivery_address?: string | null;
  payment_method?: string | null;
  created_at: string;
  updated_at: string;
};
export type FileRow = { id: number; order_id: number; user_id: number | null; filename: string; storage_key: string; url: string | null; size_bytes: number; created_at: string };
export type MessageRow = { id: number; thread_key: string; user_id: number; author_role: "client" | "admin"; body: string; attachments: string | null; created_at: string };
export type UserRow = { id: number; email: string; name: string; role: "client" | "admin"; created_at: string };

export async function listOrdersForUser(userId: number): Promise<OrderRow[]> {
  return all<OrderRow>("SELECT * FROM orders WHERE user_id = $1 ORDER BY id DESC", [userId]);
}

export async function listAllOrders(): Promise<(OrderRow & { user_name: string; user_email: string })[]> {
  return all<OrderRow & { user_name: string; user_email: string }>(
    `SELECT o.*,
            COALESCE(u.name, o.customer_name, 'Guest') AS user_name,
            COALESCE(u.email, o.customer_email, o.customer_phone, '') AS user_email
       FROM orders o
       LEFT JOIN users u ON u.id = o.user_id
       ORDER BY o.id DESC`
  );
}

export async function getOrder(orderId: number): Promise<OrderRow | null> {
  return one<OrderRow>("SELECT * FROM orders WHERE id = $1", [orderId]);
}

export async function getOrderByTrackingToken(token: string): Promise<OrderRow | null> {
  return one<OrderRow>("SELECT * FROM orders WHERE tracking_token = $1", [token]);
}

export async function createOrder(userId: number, title: string, material: string, notes: string, config: string | null = null): Promise<number> {
  return insertId(
    "INSERT INTO orders (user_id, title, material, notes, config) VALUES ($1, $2, $3, $4, $5) RETURNING id",
    [userId, title, material, notes, config]
  );
}

export async function createGuestOrder(params: {
  title: string;
  material: string;
  notes: string;
  config: string | null;
  quoteAmount: string | null;
  trackingToken: string;
  customerName: string;
  customerPhone: string;
  customerEmail: string | null;
  deliveryAddress: string | null;
  paymentMethod: string;
}): Promise<number> {
  return insertId(
    `INSERT INTO orders (
      user_id, title, material, notes, config, quote_amount,
      tracking_token, customer_name, customer_phone, customer_email, delivery_address, payment_method
    ) VALUES (NULL, $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id`,
    [
      params.title,
      params.material,
      params.notes,
      params.config,
      params.quoteAmount,
      params.trackingToken,
      params.customerName,
      params.customerPhone,
      params.customerEmail,
      params.deliveryAddress,
      params.paymentMethod,
    ]
  );
}

export async function updateOrderStatus(orderId: number, status: OrderStatus, quoteAmount: string | null): Promise<void> {
  await run(
    "UPDATE orders SET status = $1, quote_amount = COALESCE($2, quote_amount), updated_at = now() WHERE id = $3",
    [status, quoteAmount, orderId]
  );
}

export async function deleteOrder(orderId: number): Promise<void> {
  await run("DELETE FROM messages WHERE thread_key = $1", [`order:${orderId}`]);
  await run("DELETE FROM files WHERE order_id = $1", [orderId]);
  await run("DELETE FROM orders WHERE id = $1", [orderId]);
}

export async function addFile(orderId: number, userId: number | null, filename: string, storageKey: string, url: string | null, size: number): Promise<number> {
  return insertId(
    "INSERT INTO files (order_id, user_id, filename, storage_key, url, size_bytes) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id",
    [orderId, userId, filename, storageKey, url, size]
  );
}

export async function listFilesForOrder(orderId: number): Promise<FileRow[]> {
  return all<FileRow>("SELECT * FROM files WHERE order_id = $1 ORDER BY id", [orderId]);
}

export async function getFile(fileId: number): Promise<FileRow | null> {
  return one<FileRow>("SELECT * FROM files WHERE id = $1", [fileId]);
}

export async function appendMessage(threadKey: string, userId: number, role: "client" | "admin", body: string, attachments: number[] = []): Promise<MessageRow> {
  return (await one<MessageRow>(
    "INSERT INTO messages (thread_key, user_id, author_role, body, attachments) VALUES ($1, $2, $3, $4, $5) RETURNING *",
    [threadKey, userId, role, body, attachments.length ? JSON.stringify(attachments) : null]
  ))!;
}

export async function getFilesByIds(ids: number[]): Promise<FileRow[]> {
  if (ids.length === 0) return [];
  const placeholders = ids.map((_, i) => `$${i + 1}`).join(",");
  return all<FileRow>(`SELECT * FROM files WHERE id IN (${placeholders}) ORDER BY id`, ids);
}

export async function listMessages(threadKey: string, afterId = 0): Promise<MessageRow[]> {
  return all<MessageRow>("SELECT * FROM messages WHERE thread_key = $1 AND id > $2 ORDER BY id", [threadKey, afterId]);
}

export type ThreadFile = { id: number; filename: string; sizeBytes: number };
export type ThreadSummary = { threadKey: string; lastBody: string; lastAt: string; lastRole: string; userId: number; userName: string; userEmail: string; orderTitle: string | null; orderConfig: string | null; files: ThreadFile[] };

type ThreadRow = Omit<ThreadSummary, "files" | "orderConfig"> & { orderConfig: string | null; filesJson: string | null };

// The job's files ride along with the thread so the inbox can show them above the chat.
const THREAD_FILE_COLUMNS = `o.config AS "orderConfig",
            (SELECT COALESCE(json_agg(json_build_object('id', f.id, 'filename', f.filename, 'sizeBytes', f.size_bytes) ORDER BY f.id)::text, '[]')
               FROM files f WHERE f.order_id = o.id) AS "filesJson"`;

function toThreads(rows: ThreadRow[]): ThreadSummary[] {
  return rows.map(({ filesJson, ...row }) => ({
    ...row,
    orderConfig: row.orderConfig ?? null,
    files: filesJson ? (JSON.parse(filesJson) as ThreadFile[]) : [],
  }));
}

const THREAD_SELECT = `SELECT m.thread_key AS "threadKey", m.body AS "lastBody", m.created_at AS "lastAt", m.author_role AS "lastRole",
            m.user_id AS "userId", u.name AS "userName", u.email AS "userEmail", o.title AS "orderTitle",
            ${THREAD_FILE_COLUMNS}
     FROM messages m
     JOIN users u ON u.id = m.user_id
     LEFT JOIN orders o ON ('order:' || o.id::text) = m.thread_key
     WHERE m.id IN (SELECT MAX(id) FROM messages GROUP BY thread_key)
     ORDER BY m.id DESC`;

export async function listThreadsForAdmin(): Promise<ThreadSummary[]> {
  return toThreads(await all<ThreadRow>(THREAD_SELECT));
}

export async function listThreadsForUser(userId: number): Promise<ThreadSummary[]> {
  return toThreads(
    await all<ThreadRow>(
      `SELECT m.thread_key AS "threadKey", m.body AS "lastBody", m.created_at AS "lastAt", m.author_role AS "lastRole",
            m.user_id AS "userId", u.name AS "userName", u.email AS "userEmail", o.title AS "orderTitle",
            ${THREAD_FILE_COLUMNS}
     FROM messages m
     JOIN users u ON u.id = m.user_id
     LEFT JOIN orders o ON ('order:' || o.id::text) = m.thread_key
     WHERE m.id IN (SELECT MAX(id) FROM messages GROUP BY thread_key)
       AND (m.thread_key = ('general:' || $1::text) OR m.thread_key IN (SELECT 'order:' || id::text FROM orders WHERE user_id = $1))
     ORDER BY m.id DESC`,
      [userId]
    )
  );
}

export async function listClients(): Promise<UserRow[]> {
  return all<UserRow>("SELECT id, email, name, role, created_at FROM users WHERE role = 'client' ORDER BY id DESC");
}

export async function canAccessThread(threadKey: string, userId: number, role: "client" | "admin"): Promise<boolean> {
  if (role === "admin") return threadKey.startsWith("order:") || threadKey.startsWith("general:");
  if (threadKey === `general:${userId}`) return true;
  const rows = await all<{ ok: number }>("SELECT 1 AS ok FROM orders WHERE user_id = $1 AND ('order:' || id::text) = $2", [userId, threadKey]);
  return rows.length > 0;
}
