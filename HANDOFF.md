# HANDOFF.md — Habits (Monochrome Tracker)

## 1. Tổng quan ứng dụng & Mục tiêu chính
**Habits** là ứng dụng theo dõi thói quen và công việc cá nhân lấy cảm hứng từ bố cục và luồng thao tác của **HelloHabit**, thiết kế theo phong cách tối giản **Đen - Trắng (`shadcn/ui` Monochrome)** với 3 giao diện (`OLED đen #000`, `Tối Zinc`, `Sáng Trắng`).

Mục tiêu cốt lõi:
- **Không giới hạn** số lượng thói quen.
- **Offline-First:** Lưu toàn bộ dữ liệu cục bộ trên trình duyệt/điện thoại bằng `IndexedDB` (`Dexie`), dùng được ở giảng đường hoặc khi mất mạng.
- **Đồng bộ 2 chiều qua mạng LAN (`:1606`):** Đồng bộ delta theo `UUID` + `updatedAt` + `server_seq` về **NAS OpenMediaVault (OMV)** chạy Docker + SQLite, kèm tính năng **Xuất/Nhập gộp file `.json`** qua cáp USB Type-C.
- **Hỗ trợ đa thiết bị:** Chạy trên trình duyệt PC/Web, đóng gói Android `.apk` qua **Capacitor** (cấu hình sẵn cho Samsung Galaxy S20 FE / Android 13 với `usesCleartextTraffic="true"` để gọi HTTP nội bộ tới NAS).

---

## 2. Tech Stack
- **Frontend:** `React 19`, `TypeScript 5.8`, `Vite 6`, `Tailwind CSS v4` (`@tailwindcss/vite`), `lucide-react`, `clsx`, `tailwind-merge`.
- **Offline Database (Client):** `Dexie.js` (`IndexedDB`, lưu `habits`, `entries`, `meta`).
- **Backend (NAS Sync & Static Host):** `Node.js 22 LTS` sử dụng các module tích hợp sẵn (`node:http`, `node:sqlite` `DatabaseSync`, `node:fs`, `node:path`) — **không cần dependencies bên ngoài lúc runtime**.
- **Mobile Packaging:** `Capacitor 7` (`@capacitor/core`, `@capacitor/cli`, `@capacitor/android`) + GitHub Actions workflow `.github/workflows/build-apk.yml` build Debug APK.
- **Containerization:** `Dockerfile` (`node:22-alpine` multi-stage) + `docker-compose.yml` (cổng `1606`).
- **Auth / Bảo mật LAN:** Tùy chọn biến môi trường `SYNC_PIN` kiểm tra qua header `x-sync-pin` trên `/api/sync` và `/api/export`.

---

## 3. Cấu trúc thư mục & Vai trò từng module

```text
habits/
├── server/
│   ├── index.mjs              # Server HTTP cổng 1606 + SQLite WAL + API /api/health, /api/sync, /api/export + static SPA
│   └── sync.test.mjs          # Unit test (node:test) kiểm tra gộp offline 2 thiết bị, sinceSeq và SYNC_PIN
├── src/
│   ├── App.tsx                # Root component: state chính, Dexie reload, I18nContext, điều hướng Mobile/Desktop, modals
│   ├── main.tsx               # Entry point React
│   ├── index.css              # Biến CSS chủ đề Monochrome (OLED / Dark / Light), chip tones & scrollbar
│   ├── types/
│   │   └── habit.ts           # Định nghĩa Habit, HabitDraft, HabitEntry, AppSettings, ActiveTimerState
│   ├── lib/
│   │   ├── db.ts              # Dexie schema, DEFAULT_SETTINGS, seed dữ liệu mẫu, clear/restore data
│   │   ├── sync.ts            # Đồng bộ 2 chiều qua LAN (/api/sync), ping server, Export/Import Smart Merge JSON
│   │   ├── date.ts            # Xử lý ngày (dayRolloverHour), tuần T2..CN, chuỗi Streak, tính ngày Từ bỏ theo ngày chọn
│   │   ├── i18n.tsx           # Từ điển song ngữ Tiếng Việt / English (mặc định vi) + displayUnit()
│   │   ├── mood.ts            # 5 mức Tâm trạng (1..5) song ngữ
│   │   ├── suggestions.ts     # Danh mục gợi ý thói quen song ngữ cho trang Thói quen mới
│   │   └── utils.ts           # cn(), createId(), normalizeVietnamese(), matchesSearch()
│   └── components/
│       ├── ui.tsx             # Các component cơ bản chuẩn monochrome (Button, Card, Input, Switch, ModalSheet)
│       ├── HabitsView.tsx     # Màn hình chính: thanh tuần, menu trượt bên trái (nút 3 gạch), lọc/tìm kiếm, speed-dial +
│       ├── HabitCard.tsx      # Thẻ thói quen hỗ trợ 4 chế độ hiển thị: Thu gọn / Hằng tuần / Hằng tháng / Hằng năm
│       ├── TaskCard.tsx       # Thẻ công việc (Tasks) với trạng thái Hôm nay / Quá hạn / Hoàn thành
│       ├── NewHabitPage.tsx   # Trang "Thói quen mới" với các nhóm gợi ý cuộn ngang, Tìm thói quen & Tự tạo thói quen
│       ├── HabitFormModal.tsx # Hộp thoại tạo/sửa thói quen (Số lượng, Bấm giờ, Từ bỏ, Tâm trạng, Cân nặng)
│       ├── TaskFormModal.tsx  # Hộp thoại tạo/sửa công việc + chọn ngày hạn / Không có hạn
│       ├── HabitDetailSheet.tsx # Chi tiết thói quen: KPI, lịch tháng tương tác tích bù, lịch sử giữ chuỗi, ghi chú
│       ├── MeasureModals.tsx  # MoodPickerModal (1–5) và WeightLogModal (kg)
│       ├── TimerDrawer.tsx    # Bộ bấm giờ Đếm tiến / Đếm ngược theo mốc thời gian thực
│       ├── TimerQuickModal.tsx# Cộng nhanh phút (+15/30/45/60) hoặc mở Timer cho thói quen Bấm giờ
│       ├── QuitResetModal.tsx # Xác nhận đặt lại bộ đếm Từ bỏ và lưu khoảng thời gian vào lịch sử
│       ├── StatsView.tsx      # Trang "Báo cáo thói quen" (Tuần / Tháng / Năm, ô vuông không số, Lưu ảnh PNG, Chia sẻ)
│       ├── MonthlyHabitGrids.tsx # Lưới ô vuông cả tháng không đánh số cho từng thói quen
│       ├── MonthlyView.tsx    # Tab "Lịch" chuyên biệt điều hướng tháng
│       ├── TaskCalendar.tsx   # Lưới lịch tháng T2..CN hiển thị trực tiếp chip công việc trên ô ngày
│       ├── JournalView.tsx    # Nhật ký & Ghi chú tổng hợp theo thói quen
│       └── SettingsView.tsx   # Cài đặt Ngôn ngữ (VI/EN), kết nối NAS OMV (:1606), USB JSON, Giao diện, Giờ sang ngày mới
├── android/                   # Dự án Capacitor Android (đã bật usesCleartextTraffic)
├── .github/workflows/build-apk.yml # CI tự động build file Debug APK
├── Dockerfile                 # Docker image node:22-alpine chạy trên cổng 1606
├── docker-compose.yml         # Cấu hình compose gắn volume /data cho OMV
├── .env.example               # Mẫu biến môi trường cho server/Docker
└── HUONG_DAN_CAI_DAT.md       # Hướng dẫn triển khai trên OMV và cài đặt APK trên S20 FE
```

---

## 4. Tính năng đã hoàn thành
- **Màn hình chính (`Thói quen`):**
  - Xem & thao tác dữ liệu **theo từng ngày được chọn** trên thanh tuần (`T2..CN`), nút **Hôm nay** khi xem ngày khác, gạch ngang tên thói quen đã đạt mục tiêu, chuỗi Streak & số ngày Từ bỏ tính đúng tại ngày đang chọn.
  - **Thanh trượt bên trái (nút 3 gạch):** Lọc *Chế độ xem hôm nay / Tất cả công việc / Tất cả thói quen*, chuyển nhanh 4 chế độ hiển thị ngay trên thẻ (*Thu gọn / Hằng tuần / Hằng tháng / Hằng năm*), tìm kiếm công việc & thói quen không dấu, và hộp thoại *Quản lý danh sách / bộ lọc*.
  - **Menu tạo nhanh (`+`):** Speed-dial chọn **Công việc** hoặc **Thói quen**, trang **Thói quen mới** với đầy đủ gợi ý theo danh mục.
- **5 loại theo dõi thói quen + Công việc:** Số lượng, Bấm giờ, Từ bỏ (Quit Tracker), Tâm trạng (1–5), Cân nặng (kg) và Công việc (`task`).
- **Báo cáo thói quen (nút biểu đồ cột):** Xem theo **Tuần / Tháng / Năm** với ô vuông không đánh số, **Lưu ảnh (`.png`)** và **Chia sẻ báo cáo**.
- **Tab Lịch:** Lịch tháng `T2..CN` hiển thị thẻ công việc ngay trong ô ngày, xem/sửa/tích hoàn thành theo từng ngày.
- **Tab Ghi chú & Nhật ký:** Dòng thời gian ghi chú và lịch sử đặt lại thói quen Từ bỏ.
- **Đa ngôn ngữ:** 100% Tiếng Việt mặc định + chuyển đổi **Tiếng Việt / English** trong Cài đặt.
- **Đồng bộ & Sao lưu:** Server Node.js + SQLite WAL cổng `1606`, bảo vệ `SYNC_PIN`, Xuất/Nhập gộp `.json` qua cáp USB Type-C.

---

## 5. Hạn chế hiện tại & Việc có thể phát triển tiếp
- **Health Connect:** Chưa tích hợp plugin native Health Connect trên Android; các mục trong nhóm *Sức khỏe* ở trang *Thói quen mới* hiện hoạt động theo cơ chế nhập tay.
- **Biểu mẫu tạo thói quen nhiều bước:** Hiện dùng hộp thoại `HabitFormModal` (gọn trên cả Web & Mobile); nếu muốn có thể nâng cấp thành giao diện nhiều bước toàn màn hình (chọn màu riêng cho từng thói quen, tần suất theo tuần/tháng, bộ chọn giờ bắt đầu từ bỏ dạng cuộn).
- **Thông báo nhắc nhở (Local Notifications):** Chưa cài plugin `@capacitor/local-notifications` để đẩy thông báo nhắc nhở trên Android khi app đóng.
- **Kích thước bundle JS:** Bản build Vite hiện tại (~522 kB) có cảnh báo chunk > 500 kB; có thể tách chunk (`manualChunks` / `React.lazy`) nếu cần tối ưu thêm tốc độ tải.

---

## 6. Cách chạy dự án & Các lệnh trong `package.json`

Yêu cầu: **Node.js 22 LTS** (hỗ trợ `node:sqlite`).

```bash
# Cài đặt dependencies
npm install

# Chạy frontend dev server (http://localhost:5173, tự proxy /api -> localhost:1606)
npm run dev

# Chạy backend đồng bộ & phục vụ web tĩnh trên cổng 1606
npm run server

# Kiểm tra TypeScript và build production vào thư mục dist/
npm run build

# Chạy unit test đồng bộ SQLite + SYNC_PIN
npm run test:sync

# Build web và đồng bộ assets vào dự án Capacitor Android
npm run cap:sync
```
