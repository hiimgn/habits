# HANDOFF.md — Habits

Tài liệu kỹ thuật cho người (hoặc AI) tiếp tục phát triển. Quy tắc giao diện nằm ở [DESIGN.md](DESIGN.md) và là bắt buộc khi sửa UI. Cách cài đặt nằm ở [HUONG_DAN_CAI_DAT.md](HUONG_DAN_CAI_DAT.md).

## 1. Công nghệ

- **Frontend:** React 19, TypeScript 7, Vite 8, Tailwind CSS 4, Radix UI, `vaul` (sheet), Recharts, `lucide-react`.
- **Dữ liệu client:** Dexie (IndexedDB), DB `habits-db` hiện ở **version 6**, 3 bảng `habits`, `entries`, `meta`.
- **Server:** Node.js 22+, chỉ dùng module có sẵn (`node:http`, `node:sqlite`, `node:crypto`), không có dependency lúc chạy.
- **Android:** Capacitor 9, `minSdk 26`, `targetSdk 35`. Có hai plugin native: `HealthConnectPlugin.kt`, `SystemBarsPlugin.java`.
- **Deploy:** Docker (`node:22-alpine`, nhiều stage), compose mở cổng `1606`.
- **CI:** `.github/workflows/build-apk.yml` chạy `npm ci`, `npm test`, rồi build hai APK debug.

`targetSdk` được giữ dưới 37 có chủ đích: API 37 đòi quyền runtime `ACCESS_LOCAL_NETWORK` để gọi LAN. Đừng nâng nếu chưa xử lý quyền này.

## 2. Hai bản build

| | Bản chính | Standalone |
|---|---|---|
| Cờ build | mặc định | `VITE_STANDALONE=1` |
| `appId` | `local.habits.mono` | `local.habits.standalone` |
| Đồng bộ NAS | có | không |

Bản standalone dùng alias của Vite thay `@/lib/sync` bằng `src/lib/sync.standalone.ts` (bản rỗng). CI kiểm tra bundle standalone không còn chuỗi `/api/(sync|pin|export|health)`. Cờ đọc ở runtime qua `IS_STANDALONE` trong `src/lib/buildMode.ts`.

## 3. Cấu trúc thư mục

```text
server/
  index.mjs          HTTP server, SQLite (WAL), API đồng bộ, phục vụ web tĩnh
  sync.test.mjs      test server: gộp 2 thiết bị, sinceSeq, PIN, ghi đè
src/
  App.tsx            gốc: state chính, điều hướng 3 tab, các sheet
  hooks/             logic tách khỏi App: useLanSync, useProgressActions, useTimerActions,
                     useMeasureActions, useTaskActions, useNoteActions, useQuitActions,
                     useHabitLifecycle, useHabitNotifications, useBackupActions, ...
  components/
    app/             thành phần dùng chung: AppSheet, BottomNav, AppSidebar, PageHeader, ...
    habit-detail/    các phần của HabitDetailSheet
    habit-form/      state và các khối của form tạo/sửa thói quen
    measure/         cân nặng, tâm trạng (nhập, biểu đồ, lịch sử)
    stats/           KPI, biểu đồ kỳ, bảng thống kê
    ui/              nền shadcn: button, input, checkbox, select, drawer, ...
  lib/               logic thuần: date, streak/stats (lib/stats), grouping, tasks, journalNotes,
                     measureRecords, notifications, backup, sync, db, i18n, theme, ...
  integrations/      Health Connect: cầu nối native, engine, nhập lịch sử tập luyện
  types/habit.ts     kiểu dữ liệu: Habit, HabitEntry, AppSettings, ...
android/             dự án Capacitor Android
```

## 4. Mô hình dữ liệu

- `Habit.type`: `count | timer | quit | mood | weight | journal | task`. Công việc (`task`) dùng chung bảng `habits`.
- `HabitEntry.kind`: `progress | reset | note | measure | skip | pause | resume`.
- Mọi bản ghi có `id` (UUID), `updatedAt` (ISO) và `deletedAt` (xóa mềm). Không bao giờ xóa cứng khi đang đồng bộ, vì xóa mềm là cách lan truyền việc xóa.
- Ghi chú tự do của tab Nhật ký dùng `habitId = 'journal-free-note'`. Thói quen loại `journal` chỉ là cách đọc lại dữ liệu này, tối đa một thói quen như vậy.
- Dữ liệu cũ được chuẩn hóa khi đọc/nhập/đồng bộ (tâm trạng thang 1–5 sang 0–100, nâng cấp journal, công việc) bằng các hàm `normalize*` và `collect*Upgrades`. Khi đổi schema, thêm một `version(n)` mới vào `src/lib/db.ts` và nhớ áp dụng cùng phép chuẩn hóa cho đường nhập JSON và đồng bộ.

## 5. Giao thức đồng bộ

Phía server, mỗi bản ghi có `server_seq` tăng dần. Máy khách nhớ `last_server_seq`, `last_push_at` và `last_server_id` trong bảng `meta`.

| Endpoint | Tác dụng |
|---|---|
| `GET /api/health` | Kiểm tra sống và có cần PIN không (không cần PIN) |
| `GET /api/status` | Số lượng bản ghi và `serverId` |
| `POST /api/sync` | Đẩy bản ghi thay đổi và kéo bản ghi có `server_seq > sinceSeq` |
| `GET /api/export` | Toàn bộ dữ liệu (dùng khi "lấy bản NAS ghi đè máy") |
| `POST /api/sync/overwrite` | Thay toàn bộ dữ liệu server bằng dữ liệu máy, có sao lưu trước và `serverId` mới |
| `POST /api/pin` | Đổi PIN (cần PIN hiện tại) |

- Xung đột theo từng bản ghi: bản có `updatedAt` mới hơn thắng.
- `serverId` đổi khi DB bị tạo mới hoặc ghi đè. Máy khách thấy khác sẽ nhận `409 SERVER_ID_MISMATCH` và hiện hộp thoại xung đột. Lần kết nối đầu mà cả hai bên đều có dữ liệu sẽ nhận `409 FIRST_SYNC_CONFLICT`.
- Xác thực bằng header `x-sync-pin`. PIN đặt qua app được băm bằng scrypt và lưu trong bảng `meta` của server, ưu tiên hơn biến môi trường `SYNC_PIN`. Giới hạn 15 lần sai mỗi 5 phút cho mỗi IP.
- Client tự đồng bộ khi mở app và khi quay lại foreground (cách nhau tối thiểu 30 giây), xem `src/hooks/useLanSync.ts`.

## 6. Lệnh thường dùng

```bash
npm run dev        # server + Vite, cổng 3000
npm run server     # server đồng bộ + web tĩnh, cổng 1606
npm test           # test src/** và server/sync.test.mjs (167 test)
npm run lint       # tsc --noEmit (bật noUnusedLocals, noUnusedParameters)
npm run build      # tsc -b && vite build
npm run cap:sync   # build rồi `cap sync android`
```

Build APK cần Node.js 24 (`@capacitor/cli` 9 yêu cầu), Java 21. Server chạy được trên Node.js 22.13 trở lên.

## 7. Giới hạn đã biết

- **Không đồng bộ:** danh sách tự tạo (`customLists`), cài đặt, bộ hẹn giờ đang chạy và bộ nhớ đệm Health Connect chỉ nằm trên từng máy.
- **Bản web không phải PWA:** không có service worker hay manifest, nên chỉ tải được khi server truy cập được. Dữ liệu IndexedDB tách riêng theo từng origin (IP LAN và IP Tailscale là hai origin khác nhau).
- **Chuỗi i18n thừa:** `src/lib/i18n.tsx` còn nhiều khóa không còn được tham chiếu trực tiếp. Chưa dọn vì có khóa được ghép động, cần kiểm tra từng khóa.
- **Test giao diện:** test chỉ phủ `lib/`, `integrations/` và server, chưa có test component hay end-to-end.
- **APK chỉ ký debug:** `buildTypes.release` cũng dùng `signingConfigs.debug` và chưa bật R8. Chưa chuẩn bị cho Google Play.
- **`App.tsx` còn lớn** (~1.9k dòng, nhiều `useState`). Logic đã được tách dần sang `src/hooks/`, tiếp tục theo hướng đó khi sửa.
