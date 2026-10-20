# QOrder API — Tài liệu tích hợp Frontend

> Swagger (thử API trực tiếp): `GET {HOST}/api/docs` · OpenAPI JSON: `GET {HOST}/api/docs-json`

## Mục lục

1. [Quy ước chung](#1-quy-ước-chung)
2. [Kiểu dữ liệu](#2-kiểu-dữ-liệu)
3. [Luồng khách hàng (QR) — không cần đăng nhập](#3-luồng-khách-hàng-qr--không-cần-đăng-nhập)
4. [Auth](#4-auth)
5. [Quán & nhân viên](#5-quán--nhân-viên)
6. [Bàn & QR](#6-bàn--qr)
7. [Menu](#7-menu)
8. [Order (app quán)](#8-order-app-quán)
9. [Upload ảnh](#9-upload-ảnh)
10. [Realtime (Socket.IO)](#10-realtime-socketio)
11. [Web Push](#11-web-push)
12. [Mã lỗi](#12-mã-lỗi)
13. [Gợi ý luồng màn hình](#13-gợi-ý-luồng-màn-hình)

---

## 1. Quy ước chung

| Mục | Giá trị |
|---|---|
| Base URL REST | `{HOST}/api` (vd. `http://localhost:3000/api`) |
| Socket.IO | `{HOST}/realtime` (**không** có `/api`) |
| Ảnh upload | `{HOST}/uploads/...` (URL đầy đủ trả về sau khi upload) |
| Body | `Content-Type: application/json` (trừ upload ảnh: `multipart/form-data`) |
| Xác thực | `Authorization: Bearer <accessToken>` |
| Token | JWT, hạn mặc định **7 ngày**, không có refresh token → gặp `401` thì cho đăng nhập lại |
| Thời gian | ISO 8601 UTC, vd. `"2026-10-19T08:05:42.123Z"` |
| Tiền | `number` (VNĐ), vd. `40000` |
| Field lạ | Body có field không được khai báo → `400` (server bật `forbidNonWhitelisted`) |

**Phân quyền trong quán** (`/restaurants/:restaurantId/...`):

- `OWNER`: toàn quyền (menu, bàn, nhân viên, cài đặt quán, upload).
- `STAFF`: xem bàn/menu/order, đổi trạng thái order, bật/tắt "Hết món".
- Không phải thành viên quán → `403`.

Trong tài liệu: 🔓 = công khai · 🔑 = cần đăng nhập · 👤 = thành viên quán (OWNER/STAFF) · 👑 = chỉ OWNER.

**Phân trang** (các API list có phân trang):

```
?page=1&limit=20        // limit tối đa 100
```

```json
{
  "data": [ ... ],
  "meta": { "page": 1, "limit": 20, "total": 23, "totalPages": 2 }
}
```

---

## 2. Kiểu dữ liệu

```ts
type UserStatus = 'ACTIVE' | 'INACTIVE';
type RestaurantStatus = 'ACTIVE' | 'INACTIVE';
type RestaurantRole = 'OWNER' | 'STAFF';
type MemberStatus = 'ACTIVE' | 'INACTIVE';
type TableStatus = 'ACTIVE' | 'INACTIVE';
type CategoryStatus = 'ACTIVE' | 'INACTIVE';
type OrderStatus = 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';
type TableBoardState = 'EMPTY' | 'NEW_ORDER' | 'SERVING';

interface User {
  id: number;
  name: string;
  email: string;
  avatarUrl: string | null;
  status: UserStatus;
  createdAt: string;
  updatedAt: string;
}

interface Restaurant {
  id: number;
  name: string;
  slug: string;
  logoUrl: string | null;
  phone: string | null;
  address: string | null;
  status: RestaurantStatus;
  createdAt: string;
  updatedAt: string;
}

interface Membership {          // bảng restaurant_users
  id: number;                   // = memberId dùng trong API nhân viên
  restaurantId: number;
  userId: number;
  role: RestaurantRole;
  status: MemberStatus;
  createdAt: string;
  user?: User;
  restaurant?: Restaurant;
}

interface Table {
  id: number;
  restaurantId: number;
  name: string;                 // "Bàn 01"
  qrToken: string;              // bí mật trong link QR
  status: TableStatus;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

interface Category {
  id: number;
  restaurantId: number;
  name: string;
  imageUrl: string | null;
  sortOrder: number;
  status: CategoryStatus;
  createdAt: string;
  updatedAt: string;
}

interface MenuItem {
  id: number;
  restaurantId: number;
  categoryId: number;
  name: string;
  description: string | null;
  price: number;
  imageUrl: string | null;
  isAvailable: boolean;         // false = "Hết món"
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  category?: Category;
}

interface OrderItem {
  id: number;
  orderId: number;
  menuItemId: number | null;    // null nếu món đã bị xoá khỏi menu
  itemName: string;             // tên tại thời điểm đặt
  itemPrice: number;            // giá tại thời điểm đặt
  quantity: number;
  note: string | null;
  subtotal: number;             // itemPrice * quantity
  createdAt: string;
  updatedAt: string;
}

interface OrderStatusHistory {
  id: number;
  orderId: number;
  status: OrderStatus;
  createdById: number | null;   // null = khách hoặc hệ thống tự động
  createdBy: User | null;
  createdAt: string;
}

interface Order {
  id: number;
  restaurantId: number;
  tableId: number;
  orderCode: string;            // "261019-K3F9QZ"
  status: OrderStatus;
  subtotal: number;
  discount: number;
  total: number;
  note: string | null;
  confirmedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  items?: OrderItem[];
  table?: Table;
  statusHistory?: OrderStatusHistory[];
}
```

**Trạng thái order:**

```
PENDING ──"Đã nhận"──► CONFIRMED ──phục vụ xong / tự động──► COMPLETED
   │                      │
   └──────────────► CANCELLED ◄┘          (PENDING cũng có thể → COMPLETED)
```

- `COMPLETED`, `CANCELLED` là trạng thái cuối, không đổi được nữa.
- Order `CONFIRMED` tự chuyển `COMPLETED` sau `ORDER_AUTO_COMPLETE_MINUTES` phút (mặc định 120) và lúc 4h sáng mọi order còn mở từ hôm trước được đóng.
- "Đang mở" = `PENDING` + `CONFIRMED`.

---

## 3. Luồng khách hàng (QR) — không cần đăng nhập

Link trong QR có dạng `{CLIENT_ORDER_URL}/{qrToken}` (vd. `https://app.qorder.vn/order/Xk2...`). FE khách đọc `qrToken` từ URL và dùng cho mọi API dưới đây.

> Rate limit theo IP: đọc 60 req/phút, **gửi order 10 req/phút**. Vượt → `429`.

### 3.1 Lấy menu 🔓

`GET /public/tables/:qrToken/menu`

```json
{
  "restaurant": {
    "id": 1, "name": "Quán Hương Quê", "slug": "quan-huong-que",
    "logoUrl": null, "phone": "0900000000", "address": null
  },
  "table": { "id": 3, "name": "Bàn 03" },
  "categories": [
    {
      "id": 1, "name": "Đồ ăn", "imageUrl": null, "sortOrder": 1, "status": "ACTIVE", "...": "...",
      "items": [
        { "id": 10, "name": "Bún bò", "price": 40000, "imageUrl": null, "isAvailable": true, "...": "..." },
        { "id": 11, "name": "Cơm gà", "price": 35000, "imageUrl": null, "isAvailable": false, "...": "..." }
      ]
    }
  ]
}
```

- Chỉ trả nhóm món `ACTIVE`, đã sắp theo `sortOrder`.
- Món `isAvailable: false` **vẫn được trả về** → hiển thị mờ / "Hết món", không cho thêm vào giỏ.
- `404`: QR sai, bàn `INACTIVE`, quán ngừng hoạt động, hoặc QR đã bị tạo lại.

### 3.2 Gửi order / Gọi thêm món 🔓

`POST /public/tables/:qrToken/orders`

```json
{
  "items": [
    { "menuItemId": 10, "quantity": 2, "note": "Ít cay" },
    { "menuItemId": 12, "quantity": 1 }
  ],
  "note": "Mang ra nhanh giúp"
}
```

| Field | Ràng buộc |
|---|---|
| `items` | 1–50 dòng |
| `items[].menuItemId` | số nguyên |
| `items[].quantity` | 1–99 |
| `items[].note` | tuỳ chọn, ≤ 255 ký tự |
| `note` | tuỳ chọn, ≤ 500 ký tự |

- **Không gửi giá** — server tự tính từ DB.
- Cùng một món có thể xuất hiện nhiều dòng (khác ghi chú).
- "Gọi thêm món" = gọi lại API này → tạo **order mới** trên cùng bàn.

**201** → `Order` (kèm `items` và `table`). Nên lưu `orderCode` vào localStorage để tra cứu.

**400 khi có món hết / không hợp lệ:**

```json
{
  "message": "Một số món không tồn tại hoặc đã hết",
  "unavailableItemIds": [12]
}
```

→ FE bỏ các món này khỏi giỏ và báo cho khách.

### 3.3 Các order đang mở của bàn 🔓

`GET /public/tables/:qrToken/orders` → `Order[]` (kèm `items`), chỉ `PENDING`/`CONFIRMED`, mới nhất trước.

### 3.4 Tra cứu 1 order 🔓

`GET /public/tables/:qrToken/orders/:orderCode` → `Order` (kèm `items`). `404` nếu không thuộc bàn này.

### 3.5 Theo dõi trạng thái realtime (tuỳ chọn)

Xem [mục 10](#10-realtime-socketio) — kết nối với `auth: { qrToken }` để nhận `order.updated`.

---

## 4. Auth

> Rate limit theo IP: `register` 5 req/phút, `login` 10 req/phút.

### 4.1 Đăng ký 🔓

`POST /auth/register`

```json
{ "name": "Nguyễn Văn A", "email": "a@gmail.com", "password": "secret123" }
```

`name` ≤ 100 · `password` 6–72 ký tự. Email không phân biệt hoa thường.

**201**
```json
{ "accessToken": "eyJhbGciOi...", "user": { "id": 1, "name": "Nguyễn Văn A", "email": "a@gmail.com", "...": "..." } }
```
`409`: email đã tồn tại.

### 4.2 Đăng nhập 🔓

`POST /auth/login` — `{ "email": "...", "password": "..." }`

**200** → giống đăng ký. `401`: sai email/mật khẩu hoặc tài khoản bị khoá.

### 4.3 Thông tin của tôi 🔑

`GET /auth/me` → `User` + `memberships: Membership[]` (mỗi membership có `restaurant`).

Dùng để biết user thuộc những quán nào và vai trò ở từng quán.

### 4.4 Cập nhật hồ sơ 🔑

`PATCH /auth/me` — `{ "name"?: string, "avatarUrl"?: string }` → `User`

### 4.5 Đổi mật khẩu 🔑

`POST /auth/change-password` — `{ "currentPassword": "...", "newPassword": "..." }` → `{ "success": true }` · `401` nếu sai mật khẩu hiện tại.

---

## 5. Quán & nhân viên

### 5.1 Tạo quán 🔑

`POST /restaurants`

```json
{ "name": "Quán Hương Quê", "slug": "quan-huong-que", "logoUrl": "...", "phone": "0900000000", "address": "..." }
```

Chỉ `name` bắt buộc. `slug` bỏ trống → tự sinh từ tên (bỏ dấu). Người tạo trở thành `OWNER`.
**201** → `Restaurant` · `409`: slug đã dùng.

### 5.2 Danh sách quán của tôi 🔑

`GET /restaurants` → `(Restaurant & { role: RestaurantRole })[]`

### 5.3 Chi tiết quán 👤

`GET /restaurants/:restaurantId` → `Restaurant`

### 5.4 Sửa quán 👑

`PATCH /restaurants/:restaurantId` — các field như tạo quán, thêm `status`. → `Restaurant`

### 5.5 Nhân viên 👑

| Method | Path | Body | Trả về |
|---|---|---|---|
| GET | `/restaurants/:restaurantId/staff` | – | `Membership[]` (kèm `user`) |
| POST | `/restaurants/:restaurantId/staff` | xem dưới | `Membership` |
| PATCH | `/restaurants/:restaurantId/staff/:memberId` | `{ role?, status? }` | `Membership` |
| DELETE | `/restaurants/:restaurantId/staff/:memberId` | – | `{ success: true }` |

**Thêm nhân viên:**
```json
{ "email": "nv@gmail.com", "name": "Nhân viên A", "password": "secret123", "role": "STAFF" }
```
- Email đã có tài khoản → chỉ cần `email` (+ `role`).
- Email chưa có tài khoản → bắt buộc `name` + `password` (tạo tài khoản luôn), thiếu → `400`.
- `409`: đã là thành viên.
- Không thể tự sửa/xoá chính mình → `400`.
- Đặt `status: "INACTIVE"` để tạm khoá nhân viên mà không xoá.

---

## 6. Bàn & QR

| Method | Path | Quyền | Body | Trả về |
|---|---|---|---|---|
| GET | `/restaurants/:rid/tables` | 👤 | – | `Table[]` |
| GET | `/restaurants/:rid/tables/overview` | 👤 | – | `TableOverview[]` |
| GET | `/restaurants/:rid/tables/:tableId` | 👤 | – | `TableDetail` |
| POST | `/restaurants/:rid/tables` | 👑 | `{ name, sortOrder? }` | `Table` |
| PATCH | `/restaurants/:rid/tables/:tableId` | 👑 | `{ name?, sortOrder?, status? }` | `Table` |
| DELETE | `/restaurants/:rid/tables/:tableId` | 👑 | – | `{ success: true }` |
| POST | `/restaurants/:rid/tables/:tableId/regenerate-qr` | 👑 | – | `Table` (qrToken mới) |
| GET | `/restaurants/:rid/tables/:tableId/qr` | 👑 | – | `{ table, url }` |
| GET | `/restaurants/:rid/tables/:tableId/qr.png` | 👑 | – | ảnh PNG 600×600 |

### Sơ đồ bàn — `GET .../tables/overview`

```ts
interface TableOverview extends Table {
  state: TableBoardState;      // EMPTY "Trống" | NEW_ORDER "Có order mới" | SERVING "Đang phục vụ"
  pendingCount: number;        // số order PENDING
  confirmedCount: number;      // số order CONFIRMED
  activeTotal: number;         // tổng tiền các order đang mở
  lastOrderAt: string | null;
}
```

Ưu tiên: có order `PENDING` → `NEW_ORDER`; không có nhưng có `CONFIRMED` → `SERVING`; còn lại `EMPTY`.
Bàn `INACTIVE` vẫn trả về (FE tự lọc nếu cần).

### Chi tiết bàn — `GET .../tables/:tableId`

```ts
interface TableDetail extends Table {
  orders: Order[];   // các order đang mở (kèm items), cũ nhất trước
  total: number;     // tổng tiền các order đó
}
```

"Xem lịch sử order" của bàn → `GET /restaurants/:rid/orders?tableId=:tableId`.

### Ghi chú

- **Xoá bàn đã có order** → `409`; hãy `PATCH { "status": "INACTIVE" }`.
- **Tạo lại QR** làm QR cũ đã in mất hiệu lực ngay.
- `qr.png` cần header `Authorization` nên **không dùng trực tiếp trong `<img src>`**. Tải bằng fetch:

```ts
const res = await fetch(`${API}/restaurants/${rid}/tables/${tableId}/qr.png`, {
  headers: { Authorization: `Bearer ${token}` },
});
const blobUrl = URL.createObjectURL(await res.blob());
// <img src={blobUrl}> hoặc <a href={blobUrl} download="ban-03.png">
```

Hoặc dùng `GET .../qr` lấy `url` rồi tự render QR ở FE (vd. thư viện `qrcode`).

---

## 7. Menu

### 7.1 Nhóm món

| Method | Path | Quyền | Body | Trả về |
|---|---|---|---|---|
| GET | `/restaurants/:rid/categories` | 👤 | – | `(Category & { itemCount: number })[]` |
| POST | `/restaurants/:rid/categories` | 👑 | `{ name, imageUrl?, sortOrder?, status? }` | `Category` |
| PATCH | `/restaurants/:rid/categories/:categoryId` | 👑 | như POST, đều tuỳ chọn | `Category` |
| DELETE | `/restaurants/:rid/categories/:categoryId` | 👑 | – | `{ success: true }` |

Xoá nhóm còn món → `409`. Đặt `status: "INACTIVE"` để ẩn cả nhóm khỏi menu khách.

### 7.2 Món

| Method | Path | Quyền | Trả về |
|---|---|---|---|
| GET | `/restaurants/:rid/menu-items` | 👤 | `Paginated<MenuItem>` (kèm `category`) |
| GET | `/restaurants/:rid/menu-items/:itemId` | 👤 | `MenuItem` |
| POST | `/restaurants/:rid/menu-items` | 👑 | `MenuItem` |
| PATCH | `/restaurants/:rid/menu-items/:itemId` | 👑 | `MenuItem` |
| PATCH | `/restaurants/:rid/menu-items/:itemId/availability` | 👤 | `MenuItem` |
| DELETE | `/restaurants/:rid/menu-items/:itemId` | 👑 | `{ success: true }` |

**Query list:** `?categoryId=1&q=bún&isAvailable=true&page=1&limit=20` (`q` tìm theo tên, không phân biệt hoa thường).

**Body tạo món:**
```json
{
  "categoryId": 1,
  "name": "Bún bò",
  "description": "Bún bò Huế",
  "price": 40000,
  "imageUrl": "http://localhost:3000/uploads/1/1729....png",
  "isAvailable": true,
  "sortOrder": 1
}
```
Bắt buộc: `categoryId`, `name`, `price` (≥ 0). PATCH: mọi field tuỳ chọn.

**Bật/tắt "Hết món"** (STAFF làm được): `PATCH .../availability` — `{ "isAvailable": false }`

Xoá món không ảnh hưởng order cũ (order giữ tên/giá, `menuItemId` thành `null`).

---

## 8. Order (app quán)

### 8.1 Danh sách 👤

`GET /restaurants/:rid/orders` → `Paginated<Order>` (kèm `table`, `items`), mới nhất trước.

| Query | Ví dụ | Ý nghĩa |
|---|---|---|
| `status` | `PENDING` hoặc `PENDING,CONFIRMED` | lọc 1 hoặc nhiều trạng thái |
| `tableId` | `3` | lịch sử 1 bàn |
| `from` | `2026-10-19T00:00:00+07:00` | từ thời điểm (bao gồm) |
| `to` | `2026-10-20T00:00:00+07:00` | đến thời điểm (không bao gồm) |
| `q` | `K3F9` | tìm theo mã order |
| `page`, `limit` | | phân trang |

Ví dụ:
- Màn "Order mới": `?status=PENDING`
- Đang xử lý: `?status=PENDING,CONFIRMED`
- Lịch sử hôm nay: `?status=COMPLETED,CANCELLED&from=...&to=...`

### 8.2 Chi tiết 👤

`GET /restaurants/:rid/orders/:orderId` → `Order` kèm `table`, `items`, `statusHistory` (mỗi dòng có `createdBy` = nhân viên đã bấm, `null` nếu khách/hệ thống).

### 8.3 Đổi trạng thái 👤

`PATCH /restaurants/:rid/orders/:orderId/status`

```json
{ "status": "CONFIRMED" }    // "Đã nhận"
{ "status": "COMPLETED" }    // Đã phục vụ / đóng
{ "status": "CANCELLED" }    // Huỷ
```

**200** → `Order` (kèm `table`, `items`).
- Gửi lại đúng trạng thái hiện tại → `200`, không lỗi (an toàn khi bấm 2 lần / 2 nhân viên cùng bấm).
- Chuyển sai luồng (vd. `COMPLETED` → `CANCELLED`) → `400`.
- Mọi thay đổi được phát realtime `order.updated` cho cả quán và khách tại bàn.

---

## 9. Upload ảnh

`POST /restaurants/:rid/uploads/images` 👑 — `multipart/form-data`, field **`file`**

- Chấp nhận JPG, PNG, GIF, WEBP (kiểm tra theo nội dung file), tối đa **5 MB**.

```ts
const fd = new FormData();
fd.append('file', fileInput.files[0]);
const res = await fetch(`${API}/restaurants/${rid}/uploads/images`, {
  method: 'POST',
  headers: { Authorization: `Bearer ${token}` },   // KHÔNG tự đặt Content-Type
  body: fd,
});
const { url } = await res.json();
```

**201**
```json
{ "url": "http://localhost:3000/uploads/1/1729323942000-a1b2c3d4e5f6a7b8.png", "mimeType": "image/png", "size": 48213 }
```

Sau đó gán `url` vào `logoUrl` (quán), `imageUrl` (nhóm món / món) hoặc `avatarUrl` (hồ sơ).

Lỗi: `400` thiếu file hoặc không phải ảnh · `413` quá dung lượng.

---

## 10. Realtime (Socket.IO)

Cài `socket.io-client@4`.

### App quán (nhân viên)

```ts
import { io } from 'socket.io-client';

const socket = io(`${HOST}/realtime`, {
  auth: { token: accessToken },
  transports: ['websocket'],
});

socket.on('ready', ({ role, restaurantIds }) => { /* role = 'staff' */ });

socket.on('order.created', (order: Order) => {
  // order kèm table + items → hiện thông báo "Đơn mới - Bàn 03", phát âm báo/rung,
  // refetch /tables/overview hoặc cập nhật state cục bộ
});

socket.on('order.updated', (order: Order) => {
  // trạng thái đổi (bởi nhân viên khác hoặc tự động) → cập nhật danh sách
});

socket.on('error', ({ message }) => { /* 'Unauthorized' → token hết hạn, cho đăng nhập lại */ });
```

- Khi kết nối, socket tự vào phòng của **mọi quán** user đang là thành viên; lọc theo `order.restaurantId` nếu app hỗ trợ nhiều quán.
- Được thêm vào quán mới sau khi đã kết nối → cần reconnect (`socket.disconnect().connect()`).
- Sau khi mất kết nối và kết nối lại, nên refetch dữ liệu để không lỡ sự kiện.

### App khách (tuỳ chọn)

```ts
const socket = io(`${HOST}/realtime`, { auth: { qrToken }, transports: ['websocket'] });
socket.on('order.updated', (order: Order) => {
  // vd. hiện "Quán đã nhận order của bạn" khi status = CONFIRMED
});
```

### Sự kiện

| Event | Ai nhận | Payload |
|---|---|---|
| `ready` | người vừa kết nối | `{ role: 'staff', restaurantIds: number[] }` hoặc `{ role: 'customer', tableId: number }` |
| `order.created` | nhân viên của quán | `Order` (kèm `table`, `items`) |
| `order.updated` | nhân viên của quán + khách tại bàn | `Order` (kèm `table`, `items`) |
| `error` | kết nối bị từ chối | `{ message: 'Unauthorized' }` (sau đó server ngắt kết nối) |

---

## 11. Web Push

Dùng để báo đơn mới khi app quán đang chạy nền / đã đóng. Cần HTTPS (localhost được miễn) và PWA có service worker.

### API

| Method | Path | Quyền | Body | Trả về |
|---|---|---|---|---|
| GET | `/push/vapid-public-key` | 🔓 | – | `{ publicKey: string }` (`503` nếu server chưa cấu hình) |
| POST | `/push/subscriptions` | 🔑 | `subscription.toJSON()` | `{ success: true }` |
| DELETE | `/push/subscriptions` | 🔑 | `{ endpoint }` | `{ success: true }` |
| POST | `/push/test` | 🔑 | – | `{ sent: number, failed: number }` |

### Đăng ký (sau khi đăng nhập)

```ts
async function enablePush(token: string) {
  const reg = await navigator.serviceWorker.ready;
  if ((await Notification.requestPermission()) !== 'granted') return;

  const { publicKey } = await fetch(`${API}/push/vapid-public-key`).then((r) => r.json());
  const sub = await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(publicKey),
  });

  await fetch(`${API}/push/subscriptions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(sub.toJSON()),   // { endpoint, expirationTime, keys: { p256dh, auth } }
  });
}

function urlBase64ToUint8Array(base64: string) {
  const padding = '='.repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}
```

**Khi đăng xuất:** gọi `DELETE /push/subscriptions` với `{ endpoint: sub.endpoint }` rồi `sub.unsubscribe()`.

### Service worker

Payload nhận được:

```ts
interface PushPayload {
  type: 'order.created' | 'test';
  title: string;            // "Đơn mới - Bàn 03"
  body: string;             // "2 × Bún bò, 1 × Cà phê"
  tag?: string;             // "order-15"
  data?: { restaurantId: number; tableId: number; orderId: number; orderCode: string };
}
```

```js
// sw.js
self.addEventListener('push', (event) => {
  const p = event.data.json();
  event.waitUntil((async () => {
    // App đang mở và đang được xem → WebSocket đã báo, không cần hiện notification
    const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (clientsList.some((c) => c.visibilityState === 'visible')) return;

    await self.registration.showNotification(p.title, {
      body: p.body,
      tag: p.tag,
      data: p.data,
      icon: '/icons/icon-192.png',
      vibrate: [200, 100, 200],
    });
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const d = event.notification.data;
  const url = d ? `/restaurants/${d.restaurantId}/orders/${d.orderId}` : '/';
  event.waitUntil(self.clients.openWindow(url));
});
```

> iOS: Web Push chỉ hoạt động khi người dùng đã "Thêm vào màn hình chính" (iOS 16.4+).

---

## 12. Mã lỗi

Định dạng lỗi chuẩn:

```json
{ "statusCode": 404, "message": "Không tìm thấy bàn", "error": "Not Found" }
```

Lỗi validate (`message` là **mảng**):

```json
{
  "statusCode": 400,
  "message": ["items must contain at least 1 elements", "property price should not exist"],
  "error": "Bad Request"
}
```

Ngoại lệ: lỗi món hết khi đặt order có dạng `{ message, unavailableItemIds }` (xem 3.2).

| Mã | Khi nào | FE xử lý |
|---|---|---|
| 400 | Dữ liệu sai, chuyển trạng thái không hợp lệ | Hiện `message` |
| 401 | Thiếu/sai/hết hạn token, sai mật khẩu | Về màn đăng nhập |
| 403 | Không thuộc quán / không đủ quyền | Ẩn chức năng theo `role` |
| 404 | Không tìm thấy / QR không hợp lệ | Màn "QR không hợp lệ" với app khách |
| 409 | Trùng email/slug, xoá thứ đang được dùng | Hiện `message` |
| 413 | File upload quá lớn | "Ảnh tối đa 5MB" |
| 429 | Vượt rate limit | Đợi `Retry-After` giây rồi thử lại |
| 503 | Web Push chưa được cấu hình trên server | Ẩn nút bật thông báo |

Header rate limit trên các API công khai/auth: `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`, và `Retry-After` khi bị `429`.

---

## 13. Gợi ý luồng màn hình

### App khách

| Màn hình | API |
|---|---|
| 1.2 Menu | `GET /public/tables/:qrToken/menu` |
| 1.3 Giỏ món | lưu cục bộ (localStorage theo `qrToken`) |
| 1.4 Gửi order | `POST /public/tables/:qrToken/orders` → màn "Đã gửi order!" |
| 1.5 Gọi thêm món | quay về menu, gửi lại `POST .../orders` |
| Order của tôi (tuỳ chọn) | `GET /public/tables/:qrToken/orders` + socket `order.updated` |

### App quán (PWA)

| Màn hình | API |
|---|---|
| Đăng nhập | `POST /auth/login` → `GET /restaurants` chọn quán |
| Khởi động | kết nối socket, `enablePush()` |
| 3.2 Thông báo đơn mới | socket `order.created` (app mở) / Web Push (chạy nền) |
| 3.3 Danh sách order | `GET /restaurants/:rid/orders?status=PENDING,CONFIRMED` |
| Nút "Đã nhận" | `PATCH /restaurants/:rid/orders/:id/status` `{ status: "CONFIRMED" }` |
| 3.4 Sơ đồ bàn | `GET /restaurants/:rid/tables/overview` |
| Chi tiết bàn | `GET /restaurants/:rid/tables/:tableId` |
| Lịch sử order của bàn | `GET /restaurants/:rid/orders?tableId=:id` |

### Trang quản lý (OWNER)

| Màn hình | API |
|---|---|
| Menu: nhóm món | `/restaurants/:rid/categories` |
| Menu: danh sách món | `GET /restaurants/:rid/menu-items?page=&limit=&q=&categoryId=` |
| Thêm/sửa món có ảnh | `POST .../uploads/images` → `POST`/`PATCH .../menu-items` |
| Bàn & QR | `/restaurants/:rid/tables`, `.../qr.png` |
| Nhân viên | `/restaurants/:rid/staff` |
| Cài đặt quán | `PATCH /restaurants/:rid` |
