# DESIGN.md — Habits Mono Design System

> **Quy tắc cứng cho mọi lần chỉnh sửa giao diện:**
> 1. **Home (`Thói quen`) là màn hình chuẩn:** Khi có mâu thuẫn giữa các màn hình, quy chuẩn theo Home.
> 2. **Không tự viết lại UI đã có component:** Cần biến thể mới thì thêm `variant` / `size` vào component dùng chung.
> 3. **Cấm hard-code màu trong component:** Mọi màu phải đi qua CSS variables trong `src/index.css`, có giá trị riêng cho **theme Tối và theme Sáng**, đủ tương phản ở cả hai. App theo phong cách shadcn/Notion, tối giản, **ĐEN TRẮNG LÀ CHỦ ĐẠO**; màu khác chỉ là thiểu số ở vài điểm nhỏ và đặc trưng. Mọi component phải kiểm tra ở **cả 2 theme (Tối và Sáng)**.

---

## 1. Phong cách & Hệ 2 Theme

- **Phong cách & Định hướng màu:** `shadcn/Notion`, tối giản, **ĐEN TRẮNG LÀ CHỦ ĐẠO**, tương phản cao. Màu khác chỉ là thiểu số, chỉ dùng ở vài điểm nhỏ và đặc trưng; mỗi màn hình tối đa vài điểm màu.
  - **ĐƯỢC dùng màu cho:** đường/vùng/cột trên biểu đồ; mũi tên và số tăng/giảm; chấm cấp độ ưu tiên của công việc; huy hiệu trạng thái nhỏ (ví dụ *Đã kết nối*, *Đang chạy*); biểu tượng cảnh báo; thao tác xóa/nguy hiểm.
  - **KHÔNG dùng màu cho:** nền, khối lớn, thẻ, nút hành động chính, thanh điều hướng, header. **KHÔNG có màu riêng cho từng thói quen** (vẫn không có chọn màu thói quen).
  - **Màu không bao giờ là cách DUY NHẤT truyền đạt ý nghĩa:** luôn kèm mũi tên, dấu `+/−`, chữ hoặc icon.
  - **Mọi màu đi qua CSS variables** trong `src/index.css`, có giá trị riêng cho theme Tối và theme Sáng, đủ tương phản ở cả hai. Cấm hard-code màu trong component.
- **Chỉ 2 Theme (`html[data-theme="dark"]` và `html[data-theme="light"]`):**
  - **Tối (Zinc — mặc định):** Nền chính `#09090b`, bề mặt `#111113`, phụ `#18181b`, nổi `#27272a`, chữ `#fafafa`.
  - **Sáng:** Nền chính `#ffffff`, bề mặt `#ffffff`, phụ `#f4f4f5`, nổi `#e4e4e7`, chữ `#09090b`.
  - **Không có theme OLED.** Không tồn tại `data-theme="oled"` hay chuỗi "OLED" trong UI/i18n/types.
- **Số liệu & Biểu đồ Canvas:** Mọi số đếm, phần trăm, đồng hồ dùng `tabular-nums`. Khi vẽ Canvas (xuất ảnh thống kê), đọc màu thực từ `getComputedStyle(document.documentElement)` — không hard-code hex theo theme.
- **Icon:** Dùng thống nhất `lucide-react` với **`strokeWidth={1.75}`**.
- **Không chọn màu cho thói quen:** Không có màu tùy chỉnh cho `Habit` (`color`), không có bảng chọn màu, không dùng `src/lib/colors.ts`. Phần chọn icon giữ nguyên (ngoại lệ popover chọn icon trong form thói quen).
- **Mức ưu tiên (`priority`):** Không dùng cho `Habit` (ẩn khỏi form, thẻ, menu và xóa khỏi kiểu `Habit`). Đối với `Task` (công việc — sẽ triển khai ở bước sau, chưa thêm vào giao diện): hiển thị **chấm màu nhỏ như lịch Samsung** với 3 cấp: **Cao = `--destructive`**, **Trung bình = `--warning`**, **Thấp = `--info`**; chưa đặt ưu tiên thì không hiện chấm. Ở form/chi tiết **phải kèm chữ** (`"Cao"` / `"Trung bình"` / `"Thấp"`).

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
| Destructive (đỏ — kém hơn kỳ trước, cảnh báo, quá hạn, xóa, ưu tiên Cao) | `--destructive` | `--status-danger-*` | `#f87171` | `#dc2626` |
| Success (xanh lá — tốt hơn kỳ trước, đã hoàn thành, đã kết nối) | `--success` | — | `#4ade80` | `#15803d` |
| Warning (cam — mức trung bình, nhắc nhở, ưu tiên Trung bình) | `--warning` | `--status-warning-*` | `#fb923c` | `#c2410c` |
| Info (xanh dương — thông tin, đang chạy, ưu tiên Thấp) | `--info` | — | `#60a5fa` | `#2563eb` |
| Đường / cột chính biểu đồ | `--chart-line` | — | `#60a5fa` | `var(--foreground)` (`#09090b`) |
| Dữ liệu kỳ trước trên biểu đồ | `--chart-previous` | — | `#8a8a8a` | `#8a8a8a` |

### Quy tắc sử dụng token màu ngữ nghĩa & biểu đồ
- **Biểu đồ kỳ trước (`--chart-previous`):** Dùng **MỘT màu xám trung tính DUY NHẤT (`#8a8a8a`)** chung cho cả hai theme; đường luôn vẽ **NÉT ĐỨT**, cột thì **tô xám**. **CẤM** dùng bản đậm/nhạt của màu chính (`--chart-line`) cho dữ liệu kỳ trước.
- **Quy tắc tăng/giảm (delta):** Màu đi theo **TỐT / XẤU**, không đi theo chiều tăng hay giảm:
  - Tốt hơn kỳ trước = `--success`, kém hơn kỳ trước = `--destructive`, không đổi = `muted` (`--text-muted`).
  - Mũi tên luôn chỉ đúng chiều thực tế (ví dụ: với thói quen cần giảm như *"Từ bỏ"*, giảm là tốt nên **mũi tên chỉ xuống nhưng màu `--success`**).
- **Mức ưu tiên công việc (triển khai ở bước sau):** Chấm màu nhỏ: Cao = `--destructive`, Trung bình = `--warning`, Thấp = `--info`; chưa đặt ưu tiên thì không hiện chấm; trong form/chi tiết luôn kèm chữ (`"Cao"` / `"Trung bình"` / `"Thấp"`).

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
- **Sidebar (`AppSidebar`):** Rộng `w-64` (`256px`), tối đa `75vw` (`max-w-[75vw]`), hàng mục cao `40px` (`h-10` / `min-h-[40px]`), **chỉ mở bằng nút `PanelLeft`** trên header (không mở bằng vuốt cạnh). **Mũi tên phải (`ChevronRight`) chỉ dùng cho mục đóng/mở được** (ví dụ `Kết nối`); các mục mở sheet (`Thống kê`, `Đã lưu trữ`, `Cài đặt`) **KHÔNG** có mũi tên bên phải.
- **Trạng thái active / selected** (tab `BottomNav`, `SegmentedControl`, mục `Sidebar`, mục `Select` đang chọn, track pill): nền `bg-foreground/10` (`--seg-active-bg`) và chữ đậm hơn (`font-semibold text-foreground`), nhìn rõ ở cả hai theme. *(Riêng `Chip` `variant="selected"` dùng `--pill-bg`/`--pill-fg` + `font-semibold`.)*
- **Nhãn `BottomNav`:** Không được cắt chữ (không dùng `truncate` hay `overflow-hidden` trên nhãn, giữ `leading-tight whitespace-nowrap`).
- **Menu hành động (`⋯`, `＋`, menu chọn trong form) & Hoạt ảnh nút `＋`:**
  - Kích thước menu: `w-fit`, `min-w-[112px]`; không dùng chiều rộng cố định lớn hơn nội dung. Padding ngoài `p-1`, hàng cao `40px`, padding ngang `px-3`, khoảng cách icon–chữ `gap-2`. Căn mép phải (`align="end"`), `sideOffset={4}` (hoặc `8` phía trên nút `＋`), `collisionPadding={12}`, dùng Radix `Popover` / `DropdownMenu` và portal vào container của `AppSheet` khi nằm trong sheet.
  - Biến timing/easing dùng chung trong `src/index.css`: `--anim-menu-open-duration: 200ms`, `--anim-menu-close-duration: 150ms`, `--anim-menu-stagger: 30ms`, `--anim-menu-ease-open: cubic-bezier(0, 0, 0.2, 1)`, `--anim-menu-ease-close: cubic-bezier(0.4, 0, 1, 1)`, `--anim-reduced-fade-duration: 100ms`.
  - Ở tab có menu (`Thói quen`): mở menu thì nút `+` xoay `45°` thành `×` (`200ms`, `ease-out`), menu phóng lên từ nút nguồn (`transform-origin` gắn vào trigger, `scale 0.85 → 1`, `translateY 8px → 0`, `opacity 0 → 1`, `200ms ease-out`), các mục bên trong lệch nhịp `30ms`. Đóng (bấm lại nút, chạm ngoài, Back hoặc chọn mục): giữ menu trong DOM tới khi hoàn tất hoạt ảnh ngược (`150ms ease-in`) và nút xoay về `+`.
  - Ở tab không có menu (`Lịch`, `Nhật ký`): nút `+` chỉ có phản hồi nhấn nhẹ (`scale 0.92` rồi về `1`), không xoay.
  - Chỉ animate `transform` và `opacity`; với `@media (prefers-reduced-motion: reduce)`: tắt xoay nút, tắt scale/translate và độ trễ giữa các mục, chỉ giữ mờ dần nhanh `100ms`.
- **Form tạo/sửa thói quen — Pill giá trị & Khối mục tiêu thời gian:**
  - Các pill giá trị ở cột phải (`Loại theo dõi`, `Loại mục tiêu`, `Danh sách`, `Lượng tăng`, `Cài đặt bộ hẹn giờ`, `Bộ hẹn giờ mặc định`) dùng chung chiều rộng gọn `~120px` (`FORM_VALUE_PILL_WIDTH_CLASS = w-[120px] shrink-0`), chữ tràn thì cắt bằng `…` để không dư khoảng trắng trước mũi tên.
  - Khối mục tiêu thời gian (`Tối thiểu` / `Tối đa`): hàng 1 và hàng 2 (chỉ hiện mượt `150ms` kèm chữ `và` khi đơn vị = `giờ`, ẩn hoàn toàn khi đơn vị = `phút`) dùng chung lưới 2 cột (`bộ tăng giảm` cố định chiều rộng ở cột trái, `pill đơn vị` cố định cùng kích thước ở cột phải). Mọi pill trong khối mục tiêu (`Đơn vị`, pill `phút` cố định không mũi tên, và pill chu kỳ dưới `mỗi`) đều **căn giữa chữ**, có cùng chiều rộng/chiều cao; pill chọn được ghim mũi tên sát mép phải (`absolute right-3`) để không đẩy chữ lệch tâm; khoảng cách dọc giữa các hàng đều `12px`.
- **Ô nhập số (`input[type="number"]`):** Ẩn nút tăng/giảm mặc định của trình duyệt trên **mọi** `input[type="number"]` toàn app qua CSS chung trong `src/index.css` (`::-webkit-outer-spin-button`, `::-webkit-inner-spin-button`, `-moz-appearance: textfield`, `appearance: textfield`), vẫn giữ `inputMode` (`numeric`/`decimal`) để bàn phím số trên điện thoại hiện đúng. Mọi bộ tăng/giảm tùy chỉnh (`+`/`−`, mũi tên trên/dưới) giữ nguyên.
- **Padding đáy vùng cuộn:** Mọi vùng cuộn phải có `padding-bottom` đủ lớn (tính cả `env(safe-area-inset-bottom)`) để nội dung không bị `BottomNav` hoặc pill footer che khuất.
- **Biểu tượng trợ giúp (`HelpBubble`):** Dùng chữ **"i" trong vòng tròn** (`Info` của `lucide-react`, `strokeWidth={1.75}`), **KHÔNG** dùng dấu `?` (`HelpCircle`/`CircleHelp`). Dựng trên Radix `Popover` (`side="top"`, `align="center"`, `sideOffset={8}`, `collisionPadding={12}`, `avoidCollisions`, kèm `PopoverArrow` căn đúng tâm icon), mở bằng chạm (không hover), tối đa `min(280px, 100vw - 24px)`, chữ `text-sm`, nền `--card`, vùng chạm `44px` bằng padding vô hình, đăng ký `BackStack` và portal vào container của `AppSheet` khi đặt bên trong sheet.
- **Ô chọn pill có dropdown (`Select`):**
  - Trigger dạng pill bo tròn hết cỡ (`rounded-full`), nền đặc (`--bg-surface-2` / `--bg-inset`), chữ + chevron bên phải, **KHÔNG có vạch dọc `|` bên trong**.
  - Danh sách mở ra bo lớn (`rounded-2xl`), nền card (`--card`), padding ngoài `p-1`, hàng cao `40px`, mục đang chọn có dấu **`✓`** bên phải. **Ngoại lệ chiều rộng:** `Select` giữ `min-w-[var(--radix-select-trigger-width)]` (bằng chiều rộng nút trigger để thẳng hàng với pill).
  - **`SelectPrimitive.Portal` phải gắn vào container của `AppSheet`** (qua `useAppSheetContainer()`) khi nằm trong sheet `vaul` để không bị cắt hoặc mất tương tác.
- **Lựa chọn chỉ có 2 phương án:** Dùng `SegmentedControl` thay cho dropdown (`Select`).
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
