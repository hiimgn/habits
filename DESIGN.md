# DESIGN.md — Habits Mono Design System

> **Quy tắc cứng cho mọi lần chỉnh sửa giao diện:**
> 1. **Home (`Thói quen`) là màn hình chuẩn:** Khi có mâu thuẫn giữa các màn hình, quy chuẩn theo Home.
> 2. **Không tự viết lại UI đã có component:** Cần biến thể mới thì thêm `variant` / `size` vào component dùng chung.
> 3. **Cấm hard-code màu trong component:** Mọi màu phải đi qua CSS variables trong `src/index.css`; ngoại lệ duy nhất ngoài token đơn sắc là đỏ destructive cho thao tác xóa. Mọi component phải kiểm tra ở **cả 2 theme (Tối và Sáng)**.

---

## 1. Phong cách & Hệ 2 Theme

- **Phong cách:** `shadcn/ui`, tối giản, đơn sắc, tương phản cao.
- **Chỉ 2 Theme (`html[data-theme="dark"]` và `html[data-theme="light"]`):**
  - **Tối (Zinc — mặc định):** Nền chính `#09090b`, bề mặt `#111113`, phụ `#18181b`, nổi `#27272a`, chữ `#fafafa`.
  - **Sáng:** Nền chính `#ffffff`, bề mặt `#ffffff`, phụ `#f4f4f5`, nổi `#e4e4e7`, chữ `#09090b`.
  - **Không có theme OLED.** Không tồn tại `data-theme="oled"` hay chuỗi "OLED" trong UI/i18n/types.
- **Số liệu & Biểu đồ Canvas:** Mọi số đếm, phần trăm, đồng hồ dùng `tabular-nums`. Khi vẽ Canvas (xuất ảnh thống kê), đọc màu thực từ `getComputedStyle(document.documentElement)` — không hard-code hex theo theme.
- **Icon:** Dùng thống nhất `lucide-react` với **`strokeWidth={1.75}`**.
- **Không chọn màu cho thói quen:** Không có màu tùy chỉnh cho `Habit` (`color`), không có bảng chọn màu, không dùng `src/lib/colors.ts`. Phần chọn icon giữ nguyên (ngoại lệ popover chọn icon trong form thói quen).
- **Mức ưu tiên (`priority`):** Không dùng cho `Habit` (ẩn khỏi form, thẻ, menu và xóa khỏi kiểu `Habit`). Nếu dùng cho `Task` (công việc) thì chỉ phân biệt bằng **icon / nhãn / độ đậm chữ**, tuyệt đối **không phân biệt bằng màu**.

---

## 2. Token màu (`src/index.css`)

| Vai trò | Token shadcn | Token app | Tối (Zinc) | Sáng |
|---|---|---|---|---|
| Nền chính app | `--background` | `--bg-app` | `#09090b` | `#ffffff` |
| Chữ chính | `--foreground` | `--text-primary` | `#fafafa` | `#09090b` |
| Bề mặt Card / Sheet | `--card` | `--bg-surface` | `#111113` | `#ffffff` |
| Nền phụ / Chip / Track | `--secondary` / `--muted` | `--bg-surface-2` | `#18181b` | `#f4f4f5` |
| Nền nổi / Popover / Select | `--popover` | `--bg-surface-elevated` | `#27272a` | `#e4e4e7` |
| Nền ô nhập | `--bg-inset` | `--bg-inset` | `#09090b` | `#fafafa` |
| Pill trượt active | `--seg-active-bg` | `--seg-active-bg` | `foreground / 10%` | `foreground / 10%` |
| Chữ phụ | `--text-secondary` | `--text-secondary` | `#a1a1aa` | `#52525b` |
| Chữ mờ / Caption | `--muted-foreground` | `--text-muted` | `#71717a` | `#71717a` |
| Pill / Nút chính | `--primary` | `--pill-bg` | `#fafafa` | `#09090b` |
| Chữ trên nút chính | `--primary-foreground` | `--pill-fg` | `#09090b` | `#fafafa` |
| Viền mảnh | `--border` | `--border-subtle` | `#27272a` | `#e4e4e7` |
| Viền nhấn / Focus ring | `--ring` | `--border-strong` | `#52525b` | `#71717a` |
| Destructive (xóa) | `--destructive` | `--status-danger-*` | Đỏ xóa theo theme | Đỏ xóa theo theme |

---

## 3. Phân loại giao diện: TRANG vs SHEET

### A. TRANG (chỉ 3 trang cấp cao, có `BottomNav` ở mobile & Sidebar ở desktop)
1. **Thói quen** (`habits`)
2. **Nhật ký** (`journal`)
3. **Lịch** (`calendar`)

- **Hợp đồng `<PageHeader>`:**
  - **Tiêu đề CĂN GIỮA** (`text-center`), phụ đề tùy chọn ngay dưới.
  - Hỗ trợ slot trái (`leftActions`) và phải (`actions`) cân xứng, **không có đường kẻ ngăn cách (`border-b`)**.

### B. SHEET (`AppSheet` — mọi màn hình còn lại)
- Mọi thứ ngoài 3 trang chính (**tạo/sửa thói quen, chọn loại theo dõi, chi tiết thói quen, cài đặt, thống kê, bộ hẹn giờ, chọn giờ, log nhanh, xác nhận...**) đều là **sheet nổi từ đáy lên** dựa trên `vaul` (`Drawer`). **Không** còn trang con toàn màn hình có nút quay lại.
- **Hai kiểu chiều cao:**
  - `size="form"`: `~90dvh` cố định giữa các bước để không bị giật khi chuyển bước.
  - `size="compact"`: co vừa nội dung (tối đa `90dvh`).
- **Backdrop:** Làm mờ tối màn hình bên dưới (`--backdrop-scrim` + `backdrop-blur-xs`) nhưng vẫn thấy mờ nội dung phía sau.
- **Hợp đồng Header của `AppSheet`:**
  - **Tiêu đề CĂN TRÁI**, phụ đề tùy chọn ngay dưới; **KHÔNG gạch ngăn (`border-b`)**.
  - **Bước 1 (hoặc sheet 1 bước):** nút **`✕`** ở góc trên bên phải.
  - **Bước 2 trở đi của sheet nhiều bước:** nút **`←` THAY CHỖ nút `✕`** ở đúng góc phải đó (không còn `✕`, không thêm nút bên trái, tiêu đề giữ nguyên vị trí).
- **Chuyển bước & Hoạt ảnh:**
  - Dùng API `<AppSheet steps={[...]} step={n} onStepChange={...}>` hoặc context `useAppSheet()`.
  - Tiến bước (`next > prev`): nội dung trượt sang trái; lùi bước (`next < prev`): nội dung trượt về phải (chỉ animate `transform`/`opacity`, tôn trọng `prefers-reduced-motion`).
- **Footer ghim đáy:**
  - Dành cho **MỘT pill hành động chính full-width** (trắng chữ đen ở theme Tối, đen chữ trắng ở theme Sáng qua `--pill-bg`/`--pill-fg`), **không khung bao**, **không gạch trên (`border-t`)**.
  - Phía sau có lớp gradient mờ dần (`from-[var(--bg-surface)] via-[var(--bg-surface)]/92 to-transparent`).
- **Ẩn/hiện `BottomNav` (và nút `＋`):** Khi có bất kỳ sheet nào mở, bottom nav & nút `＋` trượt xuống đáy ẩn đi cùng nhịp thời gian sheet trượt lên; khi đóng trượt lên lại.
- **Tối đa 2 tầng sheet:** Tối đa 1 sheet mẹ + 1 sheet con (như chọn giờ/nhắc nhở/xác nhận). Popover/menu nổi không tính là tầng.
- **4 đường đóng đi qua MỘT hàm duy nhất:** Nút Back Android (hoặc `Esc` trên máy tính), chạm vùng tối bên ngoài, nút `✕`/`←`, vuốt xuống. Nếu bước/sheet đang **dirty**, hiện hộp **"Bỏ thay đổi?"** (`Tiếp tục chỉnh sửa` / `Bỏ`) trước khi đóng hoặc lùi bước; ở bước ≥ 2, bấm `←` hoặc Back chỉ lùi 1 bước (không đóng toàn sheet).

---

## 4. Nguyên tắc chi tiết & Điều khiển chuẩn

- **Một thông tin — một nơi:** Không lặp lại cùng một nhãn/trạng thái ở 2 chỗ trên cùng màn hình.
- **Khung lồng:** Tối đa **MỘT cấp khung**; khung lồng chỉ dùng cho nội dung chỉ-đọc.
- **Không đường kẻ ngăn cách** ở header và footer trên mọi màn hình và mọi sheet.
- **Quy tắc vùng chạm (nới cho hàng danh sách):**
  - **Nút bấm độc lập** (`IconButton`, pill hành động, tab `BottomNav`, `Switch`, nút đóng/mở): tối thiểu **`44px × 44px`** (kích thước thực hoặc vùng chạm vô hình) để thao tác chuẩn trên cả iPhone và Android.
  - **Hàng trong menu nổi / popover / dropdown `Select` / `Sidebar`:** chiều cao **`40px`** (`h-10` / `min-h-[40px]`).
- **Menu hành động (`⋯`, `＋`, menu chọn trong form):** `w-fit`, `min-w-[112px]`; không dùng chiều rộng cố định lớn hơn nội dung. Padding ngoài `p-1`, hàng cao `40px`, padding ngang `px-3`, khoảng cách icon–chữ `gap-2`. Căn mép phải (`align="end"`), `sideOffset={4}` (hoặc `8` phía trên nút `＋`), `collisionPadding={12}`, dùng Radix `Popover` / `DropdownMenu` và portal vào container của `AppSheet` khi nằm trong sheet.
- **Padding đáy vùng cuộn:** Mọi vùng cuộn phải có `padding-bottom` đủ lớn (tính cả `env(safe-area-inset-bottom)`) để nội dung không bị `BottomNav` hoặc pill footer che khuất.
- **Biểu tượng trợ giúp (`HelpBubble`):** Dùng chữ **"i" trong vòng tròn** (`Info` của `lucide-react`, `strokeWidth={1.75}`), **KHÔNG** dùng dấu `?` (`HelpCircle`/`CircleHelp`). Dựng trên Radix `Popover` (`side="top"`, `align="center"`, `sideOffset={8}`, `collisionPadding={12}`, `avoidCollisions`, kèm `PopoverArrow` căn tâm icon), mở bằng chạm (không hover), tối đa `min(280px, 100vw - 24px)`, chữ `text-sm`, nền `--card`, vùng chạm `44px` bằng padding vô hình, đăng ký `BackStack` và portal vào container của `AppSheet` khi đặt bên trong sheet.
- **Ô chọn pill có dropdown (`Select`):**
  - Trigger dạng pill bo tròn hết cỡ (`rounded-full`), nền đặc (`--bg-surface-2` / `--bg-inset`), chữ + chevron bên phải, **KHÔNG có vạch dọc `|` bên trong**.
  - Danh sách mở ra bo lớn (`rounded-2xl`), nền card (`--card`), padding ngoài `p-1`, hàng cao `40px`, mục đang chọn có dấu **`✓`** bên phải. **Ngoại lệ chiều rộng:** `Select` giữ `min-w-[var(--radix-select-trigger-width)]` (bằng chiều rộng nút trigger để thẳng hàng với pill).
  - **`SelectPrimitive.Portal` phải gắn vào container của `AppSheet`** (qua `useAppSheetContainer()`) khi nằm trong sheet `vaul` để không bị cắt hoặc mất tương tác.
- **Ngoại lệ có chủ đích duy nhất:** Popover chọn icon trong form thói quen giữ nguyên thiết kế hiện tại.

---

## 5. Back Stack (`src/lib/backStack.ts` & `useBackStack`)

- **Ngăn xếp tập trung duy nhất:** Đăng ký các lớp đang mở (`popover`, `subsheet`, `sheet`, `sidebar`).
- **Thứ tự xử lý 1 lần nhấn Back (Android `App.addListener('backButton')` và phím `Esc` trên preview):**
  1. Nếu có popover đang mở -> đóng popover. Nếu có sheet nhiều bước ở bước ≥ 2 -> lùi 1 bước (có hỏi nếu dirty). Hết bước -> đóng sheet trên cùng (sheet con trước, rồi sheet mẹ; có hỏi nếu dirty).
  2. Nếu không còn sheet/popover và sidebar đang mở -> đóng sidebar.
  3. Nếu đang ở `Nhật ký` hoặc `Lịch` -> chuyển về `Thói quen`.
  4. Nếu đang ở `Thói quen` -> lần 1 hiện toast `"Nhấn Back lần nữa để thoát"`; lần 2 trong vòng 2 giây gọi `App.exitApp()`.
- **iOS:** Do iPhone không có nút Back phần cứng, mọi sheet luôn giữ hiển thị rõ nút thoát (`✕` / `←`), vuốt xuống và chạm vùng tối ngoài.
