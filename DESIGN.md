# DESIGN.md — Habits Mono Design System

> **Quy tắc cứng cho mọi lần chỉnh sửa giao diện:**
> 1. **Home (`Thói quen`) là màn hình chuẩn:** Khi có mâu thuẫn giữa các màn hình, quy chuẩn theo Home.
> 2. **Không tự viết lại UI đã có component:** Cần biến thể mới thì thêm `variant` / `size` vào component dùng chung.
> 3. **Cấm hard-code màu trong component:** Mọi màu phải đi qua CSS variables trong `src/index.css`, có giá trị riêng cho **theme Tối và theme Sáng**, đủ tương phản ở cả hai. App theo phong cách shadcn/Notion, tối giản, **ĐEN TRẮNG LÀ CHỦ ĐẠO**; màu khác chỉ là thiểu số ở vài điểm nhỏ và đặc trưng. Mọi component phải kiểm tra ở **cả 2 theme (Tối và Sáng)**.

---

## 1. Phong cách & Hệ 2 Theme

- **Phong cách & Định hướng màu:** `shadcn/Notion`, tối giản, **ĐEN TRẮNG LÀ CHỦ ĐẠO**, tương phản cao. Màu khác chỉ là thiểu số, chỉ dùng ở vài điểm nhỏ và đặc trưng; mỗi màn hình tối đa vài điểm màu.
  - **Quy tắc dùng màu:** Màu chỉ dùng cho **huy hiệu trạng thái, chấm ưu tiên, nhãn giờ, biểu đồ, mũi tên tăng/giảm, cảnh báo**; **không dùng cho nền trang, thẻ, nút chính, thanh điều hướng**. **KHÔNG có màu riêng cho từng thói quen** (vẫn không có chọn màu thói quen).
  - **Màu không bao giờ là cách DUY NHẤT truyền đạt ý nghĩa:** luôn kèm mũi tên, dấu `+/−`, chữ hoặc icon.
  - **Mọi màu đi qua CSS variables** trong `src/index.css`, có giá trị riêng cho theme Tối và theme Sáng (trừ token không phụ thuộc theme như `--progress-over`, `--dot-*`, `--chart-previous`), đủ tương phản ở cả hai. Cấm hard-code màu trong component.
- **Chỉ 2 Theme (`html[data-theme="dark"]` và `html[data-theme="light"]` — chuẩn shadcn Neutral):**
  - **Tối (Neutral — mặc định):** Nền chính `#0a0a0a`, bề mặt Card `#171717`, phụ `#262626`, nổi `#333333`, chữ `#fafafa`.
  - **Sáng (Neutral):** Nền chính `#ffffff`, bề mặt `#ffffff`, phụ `#f5f5f5`, nổi `#e5e5e5`, chữ `#0a0a0a`.
  - **Không có theme OLED.** Không tồn tại `data-theme="oled"` hay chuỗi "OLED" trong UI/i18n/types.
- **Số liệu & Biểu đồ Canvas:** Mọi số đếm, phần trăm, đồng hồ dùng `tabular-nums`. Khi vẽ Canvas (xuất ảnh thống kê), đọc màu thực từ `getComputedStyle(document.documentElement)` — không hard-code hex theo theme.
- **Icon:** Dùng thống nhất `lucide-react` với **`strokeWidth={1.75}`**.
- **Không chọn màu cho thói quen:** Không có màu tùy chỉnh cho `Habit` (`color`), không có bảng chọn màu, không dùng `src/lib/colors.ts`. Phần chọn icon giữ nguyên (ngoại lệ popover chọn icon trong form thói quen).
- **Mức ưu tiên (`priority`):** Không dùng cho `Habit` (ẩn khỏi form, thẻ, menu và xóa khỏi kiểu `Habit`). Đối với `Task` (công việc ở trang `Lịch`): hiển thị **chấm màu nhỏ** với 3 cấp: **Cao = đỏ (`--dot-red`)**, **Vừa = vàng (`--dot-yellow`)**, **Thấp = xanh dương (`--dot-blue`)**; `Không` thì không hiện chấm trên thẻ (chấm lưới tháng dùng `--dot-gray` độ mờ 60%). Trong form luôn chọn qua `SegmentedControl` 4 mức kèm nhãn chữ (`"Không" | "Thấp" | "Vừa" | "Cao"`). Trang `Thói quen` không còn nhóm `Quá hạn`; khi còn việc quá hạn chưa hoàn thành, icon tab `Lịch` trên `BottomNav` hiện một chấm tròn đỏ (`--dot-red`) ở góc trên bên phải.

---

## 2. Token màu (`src/index.css`)

| Vai trò | Token shadcn | Token app | Tối (Neutral) | Sáng (Neutral) |
|---|---|---|---|---|
| Nền chính app | `--background` | `--bg-app` | `#0a0a0a` | `#ffffff` |
| Chữ chính | `--foreground` | `--text-primary` | `#fafafa` | `#0a0a0a` |
| Bề mặt Card / Sheet | `--card` | `--bg-surface` | `#171717` | `#ffffff` |
| Thanh bên (Sidebar) | `--sidebar` | — | `#171717` | `#fafafa` |
| Nền phụ / Chip / Track | `--secondary` / `--muted` | `--bg-surface-2` | `#262626` | `#f5f5f5` |
| Nền nổi / Highlight chọn | `--accent` | `--bg-surface-elevated` | `#333333` | `#e5e5e5` |
| Popover / Tooltip biểu đồ | `--popover` | `--popover` | `#262626` | `#ffffff` |
| Nền ô nhập | `--bg-inset` | `--bg-inset` | `#1f1f1f` | `#fafafa` |
| Pill trượt active | `--seg-active-bg` | `--seg-active-bg` | `foreground / 10%` | `foreground / 10%` |
| Chữ phụ | `--text-secondary` | `--text-secondary` | `#d4d4d4` | `#525252` |
| Chữ mờ / Caption | `--muted-foreground` | `--text-muted` | `#a1a1a1` | `#737373` |
| Pill / Nút chính | `--primary` | `--pill-bg` | `#e5e5e5` | `#171717` |
| Chữ trên nút chính | `--primary-foreground` | `--pill-fg` | `#171717` | `#fafafa` |
| Viền mảnh | `--border` | `--border-subtle` | `rgba(255, 255, 255, 0.1)` | `#e5e5e5` |
| Viền nhấn / Focus ring | `--ring` | `--border-strong` | `#737373` | `#737373` |
| Destructive (đỏ — kém hơn kỳ trước, cảnh báo, quá hạn, xóa, vượt giới hạn Hạn chế) | `--destructive` | — | `#e56458` | `#e56458` |
| Success (xanh lá — tốt hơn kỳ trước, đã hoàn thành, đã kết nối) | `--success` | — | `#4ade80` | `#15803d` |
| Warning (vàng — nét vòng, chấm, viền, nền pha) | `--warning` | — | `#d8a32f` | `#d8a32f` |
| Chữ vàng (vượt 201%+ / Hạn chế còn 1 lượt) | `--warning-text` | — | `#d8a32f` | `#635020` |
| Info (xanh dương — thông tin, đang chạy) | `--info` | — | `#2783de` | `#2783de` |
| Vòng vượt mục tiêu (101–200%, không phụ thuộc theme) | `--progress-over` | — | `#2783de` | `#2783de` |
| Đường / cột chính biểu đồ | `--chart-line` | — | `#60a5fa` | `var(--foreground)` (`#0a0a0a`) |
| Dữ liệu kỳ trước trên biểu đồ | `--chart-previous` | — | `#8a8a8a` | `#8a8a8a` |
| Chấm tròn nhỏ (đỏ / vàng / xanh dương / xám, dùng chung 2 theme) | `--dot-red` / `--dot-yellow` / `--dot-blue` / `--dot-gray` | — | `#e56458` / `#d8a32f` / `#2783de` / `#8e8b86` | `#e56458` / `#d8a32f` / `#2783de` / `#8e8b86` |

### Bảng token Tag Notion (`--tag-<màu>-bg` / `--tag-<màu>-fg`)
Dùng cho huy hiệu / nhãn nhỏ (class Tailwind: `bg-tag-<màu>`, `text-tag-<màu>-fg`):

| Màu | Tối (`bg` / `fg`) | Sáng (`bg` / `fg`) |
|---|---|---|
| `gray` | `#5f5e59` / `#f0efed` | `#e6e5e3` / `#494846` |
| `brown` | `#6f5542` / `#f5ede9` | `#ebdfd7` / `#584437` |
| `orange` | `#8e5835` / `#fbebde` | `#ebd4c2` / `#694122` |
| `yellow` | `#836426` / `#f9f3dc` | `#f2e3b7` / `#635020` |
| `green` | `#37674c` / `#e8f1ec` | `#d7e6dd` / `#29523b` |
| `blue` | `#355f8b` / `#e5f2fc` | `#cbe3f7` / `#254970` |
| `purple` | `#684e7c` / `#f3ebf9` | `#e8dbf2` / `#543a67` |
| `pink` | `#7c4861` / `#fae9f1` | `#f4d8e4` / `#66344d` |
| `red` | `#924943` / `#fce9e7` | `#f7d9d5` / `#6d3531` |

### Quy tắc sử dụng token màu ngữ nghĩa, tag & biểu đồ
- **Phạm vi dùng màu:** Màu chỉ dùng cho **huy hiệu trạng thái, chấm ưu tiên, nhãn giờ, biểu đồ, mũi tên tăng/giảm, cảnh báo**; **không dùng cho nền trang, thẻ, nút chính, thanh điều hướng**.
- **Biểu đồ kỳ trước (`--chart-previous`):** Dùng **MỘT màu xám trung tính DUY NHẤT (`#8a8a8a`)** chung cho cả hai theme; biểu đồ đường/miền vẽ **NÉT LIỀN NHẠT** (`1.5px`, độ mờ `0.7` kèm vùng phủ gradient mờ nhẹ giống shadcn Area Chart — chỉ giữ nét đứt cho đường `Mục tiêu`), cột thì **tô xám**. **CẤM** dùng bản đậm/nhạt của màu chính (`--chart-line`) cho dữ liệu kỳ trước.
- **Quy tắc tăng/giảm (delta):** Màu đi theo **TỐT / XẤU**, không đi theo chiều tăng hay giảm:
  - Tốt hơn kỳ trước = `--success`, kém hơn kỳ trước = `--destructive`, không đổi = `muted` (`--text-muted`).
  - Mũi tên luôn chỉ đúng chiều thực tế (ví dụ: với thói quen cần giảm như *"Từ bỏ"*, giảm là tốt nên **mũi tên chỉ xuống nhưng màu `--success`**).
- **Mức ưu tiên công việc (`TaskPriority`):** Chấm màu nhỏ: **Cao = đỏ (`--dot-red`)**, **Vừa = vàng (`--dot-yellow`)**, **Thấp = xanh dương (`--dot-blue`)**; chưa đặt ưu tiên (`none`) thì không hiện chấm trên thẻ. Trong form luôn kèm nhãn chữ (`"Không" | "Thấp" | "Vừa" | "Cao"`).
- **Vòng tiến độ & vượt mục tiêu (`getProgressRingState` — áp dụng thống nhất cho 4 nơi: nút `+` trên thẻ, lịch chi tiết, viền ô vuông lớn, nền ô vuông lớn cho Số lượng / Bấm giờ / Nhật ký):**
  - **Chế độ vẽ:** `Số lượng` với `target` nguyên từ `1..12` dùng chế độ gạch (`segments = target`, 1 gạch = 1 lượt, bỏ quy tắc gộp lượt cũ); mọi trường hợp còn lại (`target > 12`, số thực, `Bấm giờ`, `Nhật ký`) dùng vòng liền (`segments = 1`). Mọi vòng bắt đầu tại vị trí 12 giờ.
  - **Thói quen thường (`positive`):** Vòng 1 (`0–100%`) chạy theo chiều kim đồng hồ bằng màu gốc; vòng 2 (`101–200%`) giữ vòng 1 đầy và phủ lớp `--progress-over` (`#2783de`) kèm nhãn `×2` ở ô vuông lớn; vòng 3 trở đi (`201%+`) phủ lớp `--warning` kèm nhãn `×3`, `×4`... Nền ô vuông lớn chỉ dùng xám trung tính, đầy ở vòng 1 và giữ nguyên ở vòng 2+.
  - **Thói quen Hạn chế (`negative`):** Bắt đầu đầy ở đầu kỳ và rút dần ngược chiều kim đồng hồ từ phần sát bên trái điểm 12 giờ theo lượng đã dùng; còn đúng `1` lượt khi `target >= 2` dùng `--warning` (không dùng `--warning` khi `target = 1`); đạt đúng giới hạn thì vòng & nền rỗng (vẫn ĐẠT); vượt giới hạn thì mọc lớp `--destructive` ngược chiều kim đồng hồ từ 12 giờ (tối đa đầy cả vòng) kèm nhãn `+N` màu `--destructive` ở ô vuông lớn và cạnh dòng tiến độ trên thẻ (nền ô vuông lớn vẫn rỗng).
  - **Ngày hợp lệ & vòng nhóm:** Trên lịch chi tiết, thói quen Hạn chế từ ngày bắt đầu (`createdAt`) đến `todayKey` (tính theo giờ chuyển ngày trong Cài đặt) vẽ vòng đầy khi chưa ghi; ngày tương lai và trước ngày bắt đầu không vẽ vòng. Với nhóm hỗn hợp hoặc chỉ gồm thói quen thường, vòng tiến độ ở header nhóm (`getGroupProgress`) loại thói quen Hạn chế khỏi cả tử số và mẫu số; riêng nhóm theo chu kỳ **chỉ gồm Hạn chế** luôn hiện vòng đơn sắc `--text-primary` chạy **ngược chiều kim đồng hồ** (`getRestrictOnlyGroupProgress`: đầy `100%` khi chưa dùng lượt và vơi dần theo trung bình tỉ lệ còn lại của từng thẻ).

---

## 3. Phân loại giao diện: TRANG vs SHEET

### A. TRANG (chỉ 3 trang cấp cao, có `BottomNav` ở mobile & Sidebar ở desktop)
1. **Thói quen** (`habits`)
2. **Nhật ký** (`journal`)
3. **Lịch** (`calendar`)

- **Hợp đồng `<PageHeader>` (phong cách shadcn `sidebar-07`):**
  - **Tiêu đề CĂN TRÁI** (`text-left`), đặt ngay sau nút sidebar và vạch ngăn đứng mảnh `|` (`w-px h-4 bg-[var(--border-subtle)]`). Trang `Thói quen` dùng 1 dòng duy nhất (`Hôm nay`, `Hôm qua`, `Ngày mai`, hoặc `T3, 8 Thg 12`, kèm năm nếu khác năm hiện tại), **không có sub-header tháng/năm**; trang `Nhật ký` giữ phụ đề tiến độ động tùy chọn ngay dưới; trang `Lịch` đặt nút chọn tháng/năm căn trái.
  - Các nút icon trên header (`PanelLeft` ở trái; `Timer`/`TargetToday`, `Search` ở phải) dùng kiểu **trong suốt không nền/viền mặc định** (`IconButton variant="ghost" size="sm"`, vùng chạm `>= 44×44px`), chỉ hiện nền khi hover/nhấn (`--bg-surface-2` / `--bg-surface-elevated`): nút sidebar **bo vuông** (`shape="square"`, `rounded-lg`), các nút hành động bên phải **hình tròn** (`shape="circle"`, `rounded-full`). **Không có đường kẻ ngăn cách ngang (`border-b`)** và bỏ nhóm lọc `Chế độ xem` ở trang `Thói quen`.

### B. SHEET (`AppSheet` — mọi màn hình còn lại)
- Mọi thứ ngoài 3 trang chính (**tạo/sửa thói quen, chọn loại theo dõi, chi tiết thói quen, cài đặt, thống kê, bộ hẹn giờ, chọn giờ, log nhanh, xác nhận...**) đều là **sheet nổi từ đáy lên** dựa trên `vaul` (`Drawer`). **Không** còn trang con toàn màn hình có nút quay lại.
  - **Ngoại lệ duy nhất:** menu ngữ cảnh của thẻ thói quen (ấn giữ hoặc chuột phải) là bong bóng nổi chứ không phải sheet, xem mục `Menu ngữ cảnh thẻ thói quen` ở phần 4.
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
- **Sidebar (`AppSidebar`):** Rộng `w-64` (`256px`), nền `--sidebar`, gồm 2 nhóm `Công cụ` (`Thống kê`, `Đã lưu trữ`) + `Kết nối` (bỏ nhóm `Chế độ xem`) và footer (`Cài đặt`, `Đồng bộ`), hàng mục cao `40px` (`h-10` / `min-h-[40px]`). Trên **desktop (`lg:`)** hoạt động kiểu Notion (`w-64` ↔ `w-0`, ghi nhớ trạng thái trong `localStorage`), chủ động đóng/mở bằng nút `PanelLeft` hoặc phím `Ctrl/Cmd + B`; trên **mobile (`< lg`)** mở dạng ngăn kéo trượt (`max-w-[75vw]`) kèm lớp phủ tối và `BackStack` (không mở bằng vuốt cạnh). **Mũi tên phải (`ChevronRight`) chỉ dùng cho mục đóng/mở được** (`Kết nối`); các mục mở sheet (`Thống kê`, `Đã lưu trữ`, `Cài đặt`) **KHÔNG** có mũi tên bên phải.
- **Trạng thái active / selected** (tab `BottomNav`, `SegmentedControl`, mục `Sidebar`, mục `Select` đang chọn, track pill): nền `bg-foreground/10` (`--seg-active-bg`) và chữ đậm hơn (`font-semibold text-foreground`), nhìn rõ ở cả hai theme. *(Riêng `Chip` `variant="selected"` dùng `--pill-bg`/`--pill-fg` + `font-semibold`.)*
- **Nhãn `BottomNav`:** Không được cắt chữ (không dùng `truncate` hay `overflow-hidden` trên nhãn, giữ `leading-tight whitespace-nowrap`).
- **Menu ngữ cảnh thẻ thói quen (`HabitContextMenu`, `src/lib/contextMenuPlacement.ts`):**
  - **Cách mở:** ấn giữ thẻ `~450ms` (rung nhẹ `12ms`, hủy nếu ngón tay trượt quá `8px` để không chặn cuộn) hoặc chuột phải trên máy tính. Không còn sheet "thao tác nhanh"; không còn sắp xếp tay (thứ tự thẻ trong nhóm do app tự xếp).
  - **Hình ảnh:** trang phía sau tối đi và mờ nhẹ (`--backdrop-scrim` + `backdrop-blur-xs`), **thẻ được ấn nổi lên** dưới dạng bản chụp (phóng `1.025`, đổ bóng, bo `rounded-2xl`; thẻ thật ẩn bằng `[data-lifted="true"]` nhưng vẫn giữ chỗ để bố cục không nhảy), kèm **một bong bóng menu** (`--popover`, viền `--border-subtle`, `rounded-2xl`, `p-1`, rộng tối thiểu `176px`, hàng cao `44px`, icon `strokeWidth={1.75}`).
  - **Mục:** `Lời nhắc`, `Sửa`, `Lưu trữ`, `Xóa` (`--destructive`, luôn nằm cuối). Mọi hành động đều đóng menu trước rồi mới chạy; `Xóa` vẫn đi qua hộp xác nhận hiện có.
  - **Định vị (`computeContextMenuPlacement`):** căn mép phải với thẻ, ưu tiên bên **dưới** thẻ (cách `8px`); hết chỗ thì lật lên **trên**; nếu cả hai đều không đủ thì chọn bên rộng hơn và kẹp trong màn hình (cách mép `12px`). Điểm gốc hoạt ảnh hướng về mép phải thẻ.
  - **Hoạt ảnh:** dùng chung biến `--anim-menu-*` (mở `200ms`, đóng `150ms`, lệch nhịp `30ms` giữa các mục), chỉ animate `transform`/`opacity`; `prefers-reduced-motion` bỏ phóng/trượt, chỉ còn mờ dần nhanh.
  - **Hành vi:** là lớp `popover` trong `BackStack` (Back, `Esc`, chạm vùng tối, đổi kích thước cửa sổ đều đóng; chạm vùng tối trong `250ms` đầu bị bỏ qua để cú nhả tay không đóng nhầm). Trong lúc mở, cuộn trang bị khóa và đăng ký lớp che (`useRegisterPageCover`) để thẻ không tự trượt/gập phía sau. Hỗ trợ `↑/↓` và `Tab` trong menu (`role="menu"`/`menuitem`).
- **Menu hành động (`⋯`, `＋`, menu chọn trong form) & Hoạt ảnh nút `＋`:**
  - Kích thước menu: `w-fit`, `min-w-[112px]`; không dùng chiều rộng cố định lớn hơn nội dung. Padding ngoài `p-1`, hàng cao `40px`, padding ngang `px-3`, khoảng cách icon–chữ `gap-2`. Căn mép phải (`align="end"`), `sideOffset={4}` (hoặc `8` phía trên nút `＋`), `collisionPadding={12}`, dùng Radix `Popover` / `DropdownMenu` và portal vào container của `AppSheet` khi nằm trong sheet.
  - Biến timing/easing dùng chung trong `src/index.css`: `--anim-menu-open-duration: 200ms`, `--anim-menu-close-duration: 150ms`, `--anim-menu-stagger: 30ms`, `--anim-menu-ease-open: cubic-bezier(0, 0, 0.2, 1)`, `--anim-menu-ease-close: cubic-bezier(0.4, 0, 1, 1)`, `--anim-reduced-fade-duration: 100ms`.
  - Ở tab có menu (`Thói quen`): mở menu thì nút `+` xoay `45°` thành `×` (`200ms`, `ease-out`), menu phóng lên từ nút nguồn (`transform-origin` gắn vào trigger, `scale 0.85 → 1`, `translateY 8px → 0`, `opacity 0 → 1`, `200ms ease-out`), các mục bên trong lệch nhịp `30ms`. Đóng (bấm lại nút, chạm ngoài, Back hoặc chọn mục): giữ menu trong DOM tới khi hoàn tất hoạt ảnh ngược (`150ms ease-in`) và nút xoay về `+`.
  - Ở tab không có menu (`Lịch`, `Nhật ký`): nút `+` chỉ có phản hồi nhấn nhẹ (`scale 0.92` rồi về `1`), không xoay.
  - Chỉ animate `transform` và `opacity`; với `@media (prefers-reduced-motion: reduce)`: tắt xoay nút, tắt scale/translate và độ trễ giữa các mục, chỉ giữ mờ dần nhanh `100ms`.
- **Form tạo/sửa thói quen — Pill giá trị, thứ tự hàng & Khối mục tiêu:**
  - Các pill giá trị ở cột phải (`Loại theo dõi`, `Chu kỳ`, `Lượng tăng`, `Danh sách`, `Bộ hẹn giờ`) dùng chung lưới `grid-cols-[minmax(0,1fr)_136px]` với chiều rộng pill cố định **`w-[136px] shrink-0 whitespace-nowrap`** (`FORM_VALUE_PILL_WIDTH_CLASS` / `TRACKING_TYPE_PILL_WIDTH_CLASS`), chữ tràn cắt bằng `…`; nhãn bên trái dùng `HelpLabel` không xuống dòng (`flex-nowrap whitespace-nowrap`).
  - Form của **tất cả** loại thói quen (kể cả `Từ bỏ`) bỏ hàng `"Nhóm hiển thị"` (với `Từ bỏ` luôn giữ nguyên trường dữ liệu `habit.section` và luôn xếp vào nhóm `Thói quen khác`), bỏ tiêu đề gập/mở `"Cài đặt bổ sung"` và bỏ mọi đường kẻ ngăn cách ngang (`border-t`) giữa các hàng/mục (chỉ giữ nền thẻ `--bg-surface-2` cho khối mục tiêu, khung bánh xe ngày giờ / `"Thông báo cột mốc"`, và khối `"Đặt cân nặng mục tiêu"`), đặt `Lời nhắc` ở cuối kèm padding đáy rộng rãi (`pb-8`) cho vùng cuộn. Thứ tự riêng của `Từ bỏ`: `Tên → Mô tả → Loại theo dõi → Thời điểm bắt đầu → Thông báo cột mốc (chip cuộn ngang với fade mép phải 32px) → Danh sách → Lời nhắc`.
  - Lịch tháng trong `HabitDetailSheet` của `Từ bỏ` làm mờ ngày tương lai (`opacity-40`) đồng bộ với các loại thói quen khác mà không đổi vòng tiến độ, ngày đã qua, ngày hôm nay hay ô vuông đếm giờ phía dưới.
  - Hàng `Bộ hẹn giờ` chỉ hiển thị tên chế độ (`"Bấm giờ"` / `"Đếm ngược"` hoặc `"Stopwatch"` / `"Countdown"`) trên pill; chạm để mở sheet `"Cài đặt bộ hẹn giờ"`.
  - Ở Cân nặng & Tâm trạng, khối `"Đặt cân nặng mục tiêu"` (riêng Cân nặng) đặt trước hàng `Chu kỳ` để cả hai đều kết thúc bằng `Chu kỳ → Danh sách → Lời nhắc`; hàng `Chu kỳ` mặc định `"Ngày"` (`Ngày, Tuần, Tháng, Năm, Tùy chỉnh`), khi chọn `"Tùy chỉnh"` hiện thêm ngay bên dưới hàng inline `"Mỗi [− N +] ngày"` (2–365 ngày).
  - Khối mục tiêu thời gian (`Tối thiểu` / `Tối đa`): hàng 1 và hàng 2 (chỉ hiện mượt `150ms` kèm chữ `và` khi đơn vị = `giờ`, ẩn hoàn toàn khi đơn vị = `phút`) dùng chung lưới 2 cột (`bộ tăng giảm` cố định chiều rộng ở cột trái, `pill đơn vị` cố định cùng kích thước ở cột phải). Mọi pill trong khối mục tiêu (`Đơn vị`, pill `phút` cố định không mũi tên, và pill chu kỳ dưới `mỗi`) đều **căn giữa chữ**, có cùng chiều rộng/chiều cao; pill chọn được ghim mũi tên sát mép phải (`absolute right-3`) để không đẩy chữ lệch tâm; khoảng cách dọc giữa các hàng đều `12px`.
- **Ô nhập số (`input[type="number"]`):** Ẩn nút tăng/giảm mặc định của trình duyệt trên **mọi** `input[type="number"]` toàn app qua CSS chung trong `src/index.css` (`::-webkit-outer-spin-button`, `::-webkit-inner-spin-button`, `-moz-appearance: textfield`, `appearance: textfield`), vẫn giữ `inputMode` (`numeric`/`decimal`) để bàn phím số trên điện thoại hiện đúng. Mọi bộ tăng/giảm tùy chỉnh (`+`/`−`, mũi tên trên/dưới) giữ nguyên.
- **Padding đáy vùng cuộn:** Mọi vùng cuộn phải có `padding-bottom` đủ lớn (tính cả `env(safe-area-inset-bottom)`) để nội dung không bị `BottomNav` hoặc pill footer che khuất.
- **Biểu tượng trợ giúp (`HelpBubble`):** Dùng chữ **"i" trong vòng tròn** (`Info` của `lucide-react`, `strokeWidth={1.75}`), **KHÔNG** dùng dấu `?` (`HelpCircle`/`CircleHelp`). Dựng trên Radix `Popover` (`side="top"`, `align="center"`, `sideOffset={8}`, `collisionPadding={12}`, `avoidCollisions`, kèm `PopoverArrow` căn đúng tâm icon), mở bằng chạm (không hover), tối đa `min(280px, 100vw - 24px)`, chữ `text-sm`, nền `--card`, vùng chạm `44px` bằng padding vô hình, đăng ký `BackStack` và portal vào container của `AppSheet` khi đặt bên trong sheet. Chỉ mở tối đa 1 `HelpBubble` tại một thời điểm (qua `HelpBubbleProvider`).
- **Ô chọn pill có dropdown (`Select`):**
  - Trigger dạng pill bo tròn hết cỡ (`rounded-full`), nền đặc (`--bg-surface-2` / `--bg-inset`), chữ + chevron bên phải, **KHÔNG có vạch dọc `|` bên trong**.
  - Danh sách mở ra bo lớn (`rounded-2xl`), nền card (`--card`), padding ngoài `p-1`, hàng cao `40px`, mục đang chọn có dấu **`✓`** bên phải. **Ngoại lệ chiều rộng:** `Select` giữ `min-w-[var(--radix-select-trigger-width)]` (bằng chiều rộng nút trigger để thẳng hàng với pill).
  - **`SelectPrimitive.Portal` phải gắn vào container của `AppSheet`** (qua `useAppSheetContainer()`) khi nằm trong sheet `vaul` để không bị cắt hoặc mất tương tác.
- **Lựa chọn chỉ có 2 phương án:** Dùng `SegmentedControl` thay cho dropdown (`Select`).
- **Ngoại lệ có chủ đích duy nhất:** Popover chọn icon trong form thói quen giữ nguyên thiết kế hiện tại.
- **Khung chi tiết & Sheet nhập đo lường (`HabitDetailSheet` / `MeasureEntrySheet` / `MeasureHistoryTab` / `WeightTrackTab` / `MoodTrackTab`):**
  - **Tên tab thống nhất là `Lịch sử`** (EN: `History`) ở các loại thói quen có nhiều tab: `Cân nặng` và `Tâm trạng` dùng 2 tab **`Theo dõi` | `Lịch sử`**; `Số lượng`, `Bấm giờ` và `Từ bỏ` dùng 3 tab **`Theo dõi` | `Thống kê` | `Lịch sử`**; riêng `Nhật ký` dùng **1 màn hình `Theo dõi` duy nhất** (`JournalTrackTab`, không có `SegmentedControl`, không có tab `Thống kê` / `Lịch sử` trong sheet chi tiết). Sheet nhập/đặt lại mới dùng tiêu đề thống nhất **`Ghi nhận mới`** (EN: `New entry`).
  - **Định dạng thời gian gọn cho `Từ bỏ` (`src/lib/elapsed.ts`):** Mọi nơi hiển thị thời gian đã giữ chuỗi của `Từ bỏ` (thẻ ngoài, ô vuông lớn, mục lịch sử `Đặt lại (...)`, `Nhật ký`, `QuitResetModal`, thống kê) dùng chung chuẩn 4 bậc cố định ký hiệu `d`, `h`, `m`, `s` (giống nhau ở VI/EN, cắt xuống không làm tròn lên, giá trị âm/`NaN`/rỗng quy về `0s`; đơn vị đầu không đệm `0`, các đơn vị sau luôn 2 chữ số `padStart(2, '0')`, cách nhau một khoảng trắng, mọi số dùng `tabular-nums` kèm `aria-label` đầy đủ chữ theo ngôn ngữ):
    - `< 1 phút`: `s` (ví dụ `0s`, `54s`)
    - `1 phút – < 1 giờ`: `m s` (ví dụ `36m 07s`)
    - `1 giờ – < 1 ngày`: `h m s` (ví dụ `7h 02m 45s`)
    - `>= 1 ngày`: `d h m`, bỏ giây (ví dụ `3d 04h 20m`)
    - Thẻ ngoài (`HabitCard`) và ô vuông lớn giữ bố cục 2 dòng: khi có 3 đơn vị, dòng trên hiện 2 đơn vị đầu, dòng dưới hiện đơn vị thứ 3; khi chỉ có 1–2 đơn vị, dòng dưới để trống nhưng giữ chiều cao dòng cố định để không bị nhảy layout khi qua mốc. Mọi dạng viết tắt thời gian trên toàn app dùng thống nhất `d`, `h`, `m`, `s` cho cả VI/EN (`+15m`, `0m`, `1h 30m 0s`, `formatHoursCompact`); dạng đầy đủ chữ (`phút`, `giờ`, `giây`, `min`, `hr`, `sec`, `1 ngày`, `1 tuần`...) giữ nguyên. Riêng **thẻ ngoài ở trang `Thói quen`** (`formatCardTimeProgress`) hiển thị tiến độ thói quen đơn vị thời gian theo đơn vị mục tiêu: giờ dạng `<giá trị> / <mục tiêu>h` (tối đa 2 chữ số thập phân bỏ `0` thừa, dấu `,` ở VI / `.` ở EN như `1,5 / 2h`, `0 / 2h`), phút dạng `<giá trị> / <mục tiêu>m` (`15 / 90m`, đơn vị chỉ hiện một lần ở cuối); không áp dụng cho pill cuối sheet chi tiết, ô vuông lớn hay thống kê.
  - Tab **`Theo dõi`** của `Cân nặng` dùng các thành phần đo lường dùng chung (`MeasurePeriodSelector` 5 kỳ `Tất cả | Năm | Tháng | Tuần | Ngày` mặc định `Tháng`; `MeasurePeriodNavigator` khóa không lướt sang tương lai và tắt `Hôm nay` khi đang ở kỳ hiện tại/Tất cả; `MeasureLineChart` trên nền shadcn Chart dùng `--chart-line`, `connectNulls`, chấm ở điểm đơn lẻ, rỗng hiện `"Không có dữ liệu"`), xếp theo thứ tự: thanh chip kỳ → hàng điều hướng → biểu đồ → thẻ mục tiêu (`Hiện tại / Còn lại (hoặc Đã đạt) / Mục tiêu` + thanh tiến độ đen-trắng `--text-primary`, hoặc `Hiện tại` + nút chữ `"Đặt mục tiêu"` mở sửa thói quen ở tầng 2 nút `←`) → lưới 2×2 `"Thống kê"` (`Trung bình`, `Chênh lệch` kèm mũi tên `↑`/`↓` + dấu `+`/`−` + `--success`/`--destructive`/`--text-secondary`, `Thấp nhất`, `Cao nhất`) → nút `"Nhập cân nặng"` tầng 2.
  - Tab **`Theo dõi`** của `Tâm trạng` tái sử dụng cùng `MeasurePeriodSelector` / `MeasurePeriodNavigator` / `MeasureLineChart` với trục tung cố định **`0–100`** và các đường tham chiếu mờ tại `20, 40, 60, 80`; bên dưới biểu đồ là thẻ `Hiện tại` (điểm + mức + giờ tương đối + các chip yếu tố) & lưới 2 cột (`Trung bình` nguyên, `Chênh lệch` so với kỳ liền trước dùng `--success`/`--destructive` kèm `↑`/`↓` + dấu `+`/`−`), thẻ phân bố 5 mức (`Tuyệt vời` 81–100 → `Rất tệ` 0–20 bằng thanh tiến độ đơn sắc), thẻ `"Yếu tố theo mức"` (top 5 yếu tố theo từng mức, ẩn mức không có yếu tố) và nút `"Nhập tâm trạng"` tầng 2.
  - Thẻ ngoài `Cân nặng` và `Tâm trạng` trên trang `Thói quen` bỏ dải 7 ô / lịch lưới; ở chế độ mở rộng (`weekly`/`monthly`/`yearly`) hiển thị sparkline 30 ngày cao ~`40px` (`--chart-line`, không trục/nhãn, 1 điểm vẽ chấm tròn; Cân nặng dùng bản ghi cuối ngày, Tâm trạng dùng trung bình ngày với miền dọc cố định `0–100`), phía phải hiện giá trị mới nhất (`65,4 kg` hoặc `70 · Tốt`) + ngày tương đối (`hôm nay`, `hôm qua`, `N ngày trước`) hoặc `"Chưa có dữ liệu"`.
  - Chuỗi Đo lường (`weight` và `mood`) tính theo kỳ liên tiếp khớp `goalPeriod` (có ≥ 1 bản ghi trong kỳ là đạt); kỳ hiện tại chưa hoàn thành không cộng thêm nhưng không làm đứt chuỗi.
  - Sheet `Nhập cân nặng` dùng chung cho tạo mới & sửa bản ghi: mở trực tiếp từ thẻ ngoài trang `Thói quen` là tầng 1 (`✕` phải), mở từ sheet chi tiết là tầng 2 (`←` phải qua `closeIcon="back"`). Ô nhập cân có nút `−`/`+` bước `0,1` vùng chạm `>= 44px`, nhập tay dấu `,` hoặc `.`, không mũi tên trình duyệt; kiểm tra khoảng `20–300 kg` (`--destructive`) và chặn thời điểm tương lai bằng banner `--destructive`. Lưu xong đóng ngay, không hiện toast/undo bar.
  - Sheet `Nhập tâm trạng` dùng chung `MeasureEntrySheet` (`mode="mood"`, tầng 1 `✕` hoặc tầng 2 `←`): thanh trượt đơn sắc `0–100` (mặc định `50`, hiển thị pill `"50 · Ổn"` và 5 mốc bấm nhanh `10 / 30 / 50 / 70 / 90`), lưới chip đa chọn yếu tố (11 yếu tố mặc định i18n VI/EN + chip `+ Thêm` tạo yếu tố tùy chỉnh tối đa `20` ký tự / `30` yếu tố lưu trên `habit.moodFactors`), `DateTimeWheelPicker` chặn thời điểm tương lai, và ghi chú tối đa 280 ký tự. Lưu xong đóng ngay, không hiện toast/undo bar.
  - Dữ liệu Tâm trạng cũ (thang `1–5` không có `valueScale`) được chuyển đổi bất biến sang `0–100` (`1→10`, `2→30`, `3→50`, `4→70`, `5→90`, `valueScale: 100`, `factorIds: []`) qua hai lớp: nâng cấp Dexie `version(3)` và hàm chuẩn hóa `normalizeLegacyMeasureRecord` khi đọc/nhập/đồng bộ.
  - Hộp xác nhận xóa bản ghi / xóa tất cả trên nền sheet dùng `ConfirmActionDialog` (`role="alertdialog"`, portal vào `useAppSheetContainer()` + đăng ký `BackStack`) để không vượt quá 2 tầng sheet.
- **Nhật ký & Ghi chú tự do (`src/lib/journalNotes.ts`, `src/lib/journalStats.ts`, `JournalView`, `JournalNoteSheet`, `JournalTrackTab`):**
  - Ghi chú tự do dùng hằng `habitId = 'journal-free-note'` (`JOURNAL_FREE_NOTE_HABIT_ID`, `kind: 'note'`, giới hạn mềm `20.000` ký tự — không tự cắt khi dán, hiện cảnh báo `--destructive` và khóa nút `Lưu` khi vượt) và là **nguồn dữ liệu gốc duy nhất** cho tab `Nhật ký` (`JournalView`) lẫn thói quen loại `journal`. Không bao giờ tạo bản ghi `kind: 'progress'` song song cho `journal`.
  - Thói quen `Nhật ký` chỉ là **lăng kính động** đọc từ ghi chú tự do: đơn vị đếm chữ (`từ` / `word` / `words`) cộng tổng số từ theo ngày (tôn trọng `dayRolloverHour` qua `resolveEntryEffectiveDateKey`); mọi đơn vị khác (`lần` / `times`...) đếm số ghi chú tự do đang hoạt động. Nếu sửa ghi chú thành rỗng hoặc xóa mềm thì điểm/số từ ngày đó tự cập nhật giảm theo ngay lập tức.
  - **Tách biệt theo nơi tạo ("Viết ở đâu thì thuộc về đó"):** Ghi chú viết bên trong thói quen khác (`count`, `timer`, `quit` lý do đặt lại/tạm dừng, `weight`, `mood`) giữ nguyên `habitId` của thói quen đó, **không** đếm cho thói quen `Nhật ký` và **không** xuất hiện ở tab `Nhật ký`. Không dùng nhãn/hashtag tự gắn thẻ thói quen.
  - **Tối đa 1 thói quen `Nhật ký`:** Hệ thống chỉ cho phép tồn tại **duy nhất 1** thói quen `type: 'journal'` (tính cả thói quen đang lưu trữ `archived: true`, không phân biệt tên), chỉ có 1 preset mặc định `"Viết nhật ký"` (`1 lần` / ngày). Khi đã có 1 thói quen `Nhật ký`, các luồng tạo/khôi phục thói quen thứ 2 bị khóa kèm thông báo rõ (có nút `"Khôi phục"` nhanh nếu bản duy nhất đang nằm trong mục lưu trữ). Dữ liệu nâng cấp qua Dexie `habits-db` `version(4)` và chuẩn hóa khi nhập/đồng bộ (`collectJournalV4Upgrades`).
  - **Tab `Nhật ký` (`JournalView`) & Tìm kiếm:** Chỉ hiển thị ghi chú tự do, nhóm theo ngày (`"Hôm nay"`, `"Hôm qua"`, sau đó `"T4, 9 Thg 12"` — kèm năm nếu khác năm hiện tại; ngày mới nhất và ghi chú mới nhất lên trên; tải từng đợt `50` ghi chú kèm nút `"Xem thêm"`). Thẻ ghi chú cắt tối đa 4 dòng (`line-clamp-4`), dòng phụ dưới cùng chỉ hiện `HH:mm · N từ` (`tabular-nums`), không nút xóa trên thẻ (chạm thẻ để mở sửa). Khi có thói quen `journal` đang hoạt động, header hiện dòng phụ động (`"N <chu kỳ> liên tiếp · M từ hôm nay"` / `"Hôm nay chưa viết"`), chạm để mở sheet chi tiết thói quen. Nút kính lúp ở góc phải header mở thanh tìm kiếm dùng `matchesJournalSearch` (chuẩn hóa NFC, bỏ khoảng trắng đầu/cuối, không phân biệt hoa/thường, **có phân biệt dấu**, khớp 1 chuỗi con nguyên cụm, không highlight).
  - **Sheet soạn/sửa dùng chung (`JournalNoteSheet`):** Mở từ tab `Nhật ký`, thẻ thói quen `Nhật ký` (`+`), nút `＋` dưới `BottomNav` ở tab `Nhật ký` (tầng 1 `✕`), hoặc nút `"Viết ghi chú"` trong chi tiết thói quen (tầng 2 `←`). Ô nhập tự giãn chiều cao, đếm từ trực tiếp, mở rộng chọn `Thời điểm` qua `DateTimeWheelPicker` (chặn tương lai), nút `"Xóa ghi chú"` qua `ConfirmActionDialog` khi đang sửa, lưu/xóa xong đóng ngay không hiện toast.
  - **Chi tiết thói quen `Nhật ký` (`JournalTrackTab`):** Dùng chung `MeasurePeriodSelector` (mặc định `Tháng`) → `MeasurePeriodNavigator` → `PeriodStatsChart` dạng cột (`--chart-line`, có đường mục tiêu nét đứt `--chart-previous`) → thẻ tiến độ hôm nay → lưới `2×2` (`Tổng`, `Trung bình mỗi ngày`, `Số ngày có viết`, `Chuỗi hiện tại & Kỷ lục`) → hai nút `"Viết ghi chú"` và `"Mở Nhật ký"`.
- **Sắp xếp thẻ trong nhóm, tự gập nhóm, hoãn khi có lớp che & nhóm chỉ có Hạn chế (`src/lib/motionTiming.ts`, `src/lib/pageCover.tsx`, `src/lib/grouping.ts`, `src/lib/useDelayedCompletionMap.ts`, `HabitsView`, `HabitCard`):**
  - **Thứ tự 3 bậc chỉ tính khi hiển thị (không lưu vào DB):** Trong mọi nhóm theo chu kỳ (`Hằng ngày`, `Tuần`, `Tháng`, `Năm`, `Tùy chỉnh`), thứ tự luôn là: `(a) thói quen thường chưa xong → (b) thói quen thường đã xong → (c) thói quen Hạn chế`, giữ nguyên thứ tự gốc trong mỗi bậc. Nhóm `"Quá hạn"` và `"Thói quen khác"` (`Từ bỏ`) không sắp xếp lại và không tự gập.
  - **Hằng số độ trễ tập trung (`src/lib/motionTiming.ts`) & Hoãn khi có lớp che (`isPageCovered`):** `SORT_DELAY_MS = 1500` và `AUTO_COLLAPSE_DELAY_MS = 1500` được gom về một nguồn duy nhất; `FLIP_SLIDE_DURATION_MS = 280` giữ nguyên. Khi trang Thói quen bị che bởi bất kỳ sheet (`AppSheet` kể cả đang chạy hoạt ảnh đóng `SHEET_CLOSE_SETTLE_MS = 500`, `0ms` nếu bật `prefers-reduced-motion`), bộ đếm giờ, form, hộp xác nhận hoặc khi `activeTab !== 'habits'` (`Sidebar` **không** tính là lớp che), các bộ đếm trượt thẻ và tự gập đều tạm dừng/hủy (chỉ đổi `✓` và pill ngay bên dưới); khi hết che hoàn toàn mới bắt đầu đếm `SORT_DELAY_MS` (hoặc bỏ qua nếu trạng thái thực cuối cùng đã khớp vị trí đang hiện), giữ nguyên thứ tự cũ trước khi rời tab `Thói quen` để trượt mượt khi quay lại. Mở app lần đầu hoặc đổi ngày trên dải ngày vẫn sắp xếp ngay (`0ms`, không hoạt ảnh).
  - **Pill tên Hạn chế hết lượt:** Khi `limit > 0` và `used >= limit` (kể cả vượt giới hạn), pill tên Hạn chế tụt 2 tông ngay lập tức bằng đúng token `--bar-1` / `--text-primary` như thói quen thường đã xong (không đổi vị trí; giới hạn `0` không tụt tông; hoàn tác dưới ngưỡng sáng lại bình thường).
  - **Tự gập nhóm có thói quen thường:** Nối đuôi **sau khi thẻ trượt xong** (`FLIP_SLIDE_DURATION_MS` nếu có thẻ đổi vị trí và không bật `prefers-reduced-motion`, rồi chờ thêm `AUTO_COLLAPSE_DELAY_MS = 1500ms`) mới tự gập nếu nhóm vẫn hoàn thành và `!isPageCovered`; nếu bị che trong lúc chờ thì hoãn tới khi hết che rồi đếm lại. Không tự gập lúc vừa mở trang, khi đổi ngày hoặc sau khi người dùng đã bấm tay mở/gập (chỉ tự gập lại sau chu kỳ `chưa xong → xong` mới). Hoàn tác làm nhóm chưa xong chỉ tự mở lại nếu trước đó được gập tự động. Reset trạng thái tự gập khi sang ngày mới theo `dayRolloverHour`.
  - **Nhóm theo chu kỳ chỉ có Hạn chế:** Mặc định gập lại mỗi lần mở app và khi sang ngày mới (không tính `"Thói quen khác"`), bấm mở sẽ giữ mở trong phiên cho tới khi tự gập lại hoặc sang ngày mới. Header luôn hiện vòng ngược chiều kim đồng hồ đơn sắc `--text-primary` (tái dùng `SegmentedProgressBorder`, không dùng cam/đỏ) hiển thị trung bình tỉ lệ còn lại `clamp((limit - used) / limit, 0, 1)` theo đúng chu kỳ từng thẻ.
  - **Hoạt ảnh gập và mở nhóm ở trang `Thói quen` (`src/lib/motionTiming.ts`, `src/lib/groupMotion.ts`, `AnimatedGroupSection`):**
    - Hằng số tập trung trong `src/lib/motionTiming.ts`: `GROUP_COLLAPSE_STAGGER_MS = 35`, `GROUP_EXPAND_STAGGER_MS = 45`, `GROUP_STAGGER_MAX_CARDS = 4`, `GROUP_COLLAPSE_DURATION_MS = 320`, `GROUP_HEIGHT_DURATION_MS = 300`, `GROUP_COLLAPSE_HEIGHT_DELAY_MS = 70`, đường cong `GROUP_MOTION_EASING = cubic-bezier(0.4, 0, 0.2, 1)`.
    - **Chuyển động xấp bài:** Chỉ animate `transform` (`translate3d` lên phía tiêu đề/thẻ đầu + `scale(0.97)`) và `opacity` trên từng thẻ (`z-index` thẻ trên đè lên thẻ dưới), kết hợp **1 CSS transition duy nhất** cho chiều cao nhóm (`grid-template-rows: 0fr ↔ 1fr` trên khung `min-h-0 overflow-hidden`, **không** đo/set chiều cao theo từng khung hình) và xoay mũi tên `ChevronDown` đồng bộ `GROUP_HEIGHT_DURATION_MS`. Áp dụng thống nhất cho tất cả nhóm (`Quá hạn`, `Thói quen khác`, các nhóm chu kỳ kể cả chỉ có Hạn chế) và cả gập tay, tự gập sau `AUTO_COLLAPSE_DELAY_MS`, lẫn tự mở khi hoàn tác.
    - **Thứ tự & giới hạn stagger (`getGroupCardDelays`):** Gập đi **từ dưới lên** (`35ms` mỗi bước); mở đi **từ trên xuống** (`45ms` mỗi bước). Chỉ tối đa `GROUP_STAGGER_MAX_CARDS = 4` thẻ gần hướng chuyển động nhất lệch nhịp; các thẻ còn lại dùng chung độ trễ của thẻ thứ 4 (`105ms` khi gập / `135ms` khi mở).
    - **Đảo chiều giữa chừng & Ưu tiên:** Dùng CSS `transition` gắn trạng thái + bộ đếm `settle` có thể hủy để chạm tiêu đề lúc đang gập/mở đảo chiều mượt ngay từ vị trí hiện tại; chạm thẻ lúc đang gập bị chặn tức thời (`inert` + `pointer-events-none` + `aria-hidden`); khi trùng thời điểm với FLIP của `PeriodHabitGrid`, hoạt ảnh gập/mở hủy FLIP của nhóm đó ngay lập tức.
    - **5 trường hợp KHÔNG chạy hoạt ảnh (nhảy thẳng trạng thái cuối):** (1) lần mở app đầu tiên, (2) đổi ngày trên dải ngày / đổi bộ lọc, (3) chuyển tab rồi quay lại `Thói quen`, (4) nhóm chỉ có Hạn chế mặc định gập lúc mở app, và (5) bật `prefers-reduced-motion: reduce`.
- **Công việc ở trang `Lịch` (`src/lib/tasks.ts`, `MonthlyView`, `TaskCalendar`, `TaskMonthGrid`, `TaskQuickAddBar`, `TaskCard`, `TaskFormModal`):**
  - **Dữ liệu (`habits-db` v4 giữ nguyên, không nâng phiên bản):** Công việc (`type: 'task'`) lưu thêm `priority` (`'none' | 'low' | 'medium' | 'high'`, mặc định `'none'`), `note` (tối đa `500` ký tự), `completedAt` (ISO) và `completedDateKey` (theo `getEffectiveDateKey` + `dayRolloverHour`). Bản ghi cũ chuẩn hóa bất biến qua `normalizeTasksWithEntries` khi đọc, nhập JSON và đồng bộ OMV.
  - **Thứ tự khối trang `Lịch`:** Mobile 1 cột từ trên xuống: `Lưới tháng` → `Thanh thêm nhanh` → `SegmentedControl ("Theo ngày | Tất cả")` → tiêu đề ngày (ở `"Theo ngày"`) → các nhóm công việc (`space-y-6`). Desktop (`lg`): cột trái (`lg:col-span-7`) chứa `Lưới tháng` + `Thanh thêm nhanh`; cột phải (`lg:col-span-5`, `sticky`) chứa `SegmentedControl` và danh sách. Khi mở Tìm kiếm, thanh thêm nhanh ẩn đi.
  - **Lưới tháng & Chấm ưu tiên (`TaskMonthGrid`, `getDayDot`):** Một khung duy nhất bo `rounded-2xl`, viền `--border-subtle`, nền `--bg-surface`, không đường kẻ ngăn bên trong; hàng tiêu đề thứ (`T2..CN` / `Mon..Sun`) cao thoáng (`py-3`, `~40px`), chữ `12px` (`text-xs`, `font-medium`) màu `--text-secondary` không nền riêng. Bên trong là carousel 3 panel dùng `useMonthSwipe`, chuyển mượt chiều cao theo tháng 4/5/6 hàng (`transition-[height] duration-200 ease-out`, tôn trọng `prefers-reduced-motion`) và hỗ trợ phím `PageUp` / `PageDown` khi tiêu điểm ở trong lịch. Mỗi ngày là `<button>` cao `h-11` (`>= 44×44px` vùng chạm kể cả ở màn `360px`), không viền/nền mặc định: ngày đang chọn dùng pill trượt `SlidingPillTrack` bo `rounded-xl` nền `--pill-bg` chữ `--pill-fg` (`resetKey` theo ngày đầu panel để trượt mượt trong tháng và snap khi đổi tháng); hôm nay khi chưa chọn có viền `1px` `--border-strong` (`rounded-xl`) và chữ `font-semibold`; thang độ sáng giữ tương phản (`--text-primary` cho quá khứ/hôm nay/tương lai có việc, `/50` cho tương lai trống, `/40` cho ngày tháng kề). `dotByDateKey` tính độc lập trên toàn bộ việc có hạn để panel tháng kề luôn hiện chấm khi vuốt: mỗi ô có ít nhất 1 việc có hạn chưa xong hiện **1 chấm `~6px`** bên dưới số ngày trong slot cố định `h-2` (`Cao = --dot-red`, `Vừa = --dot-yellow`, `Thấp = --dot-blue`, `Không = --dot-gray` độ mờ `60%`).
  - **Hook vuốt ngang chuyển tháng dùng chung (`src/lib/useMonthSwipe.ts`):** Tách logic carousel 3 panel (tháng trước / hiện tại / sau) kèm hàm thuần `resolveSwipeOutcome`: khóa trục sau `7px`, ngưỡng `min(54, width * 0.16)`, snap `220ms cubic-bezier(0.22, 1, 0.36, 1)` (reset `200ms`), tôn trọng `prefers-reduced-motion` (chuyển tức thì), chặn thao tác mới khi đang snap, và hỗ trợ `shift(delta)`. *(Ghi chú: `HabitDetailSheet.tsx` giữ nguyên carousel nội tuyến hiện tại và có thể chuyển sang dùng hook này ở đợt sau.)*
  - **2 chế độ `"Theo ngày" | "Tất cả"` (`SegmentedControl`), Nhóm khung phẳng & Thanh thêm nhanh (`TaskQuickAddBar`, `TaskCard`, `Checkbox`):**
    - `Theo ngày`: `Quá hạn` (đỏ ở header, hạn cũ nhất trước) → `Việc cần làm` (hạn đúng ngày đang chọn hoặc không có hạn, loại trùng với `Quá hạn`) → `Đã hoàn thành` (gập mặc định, tải `50` mục/lần, menu `⋯` → `"Xóa tất cả"` có `ConfirmActionDialog` chỉ xóa mềm các việc đang liệt kê).
    - `Tất cả`: `Quá hạn` → `Hôm nay` → `Sắp tới` (nhóm tăng dần theo từng ngày, cách `16px` giữa các ngày và `6px` dưới phụ đề ngày `--text-muted`) → `Không có hạn` → `Đã hoàn thành`. Chỉ `Quá hạn` (`--destructive` nếu quá hạn chưa xong), `Đã hoàn thành` (khi ở `Tất cả`) và `Tìm kiếm` hiện dòng ngày hạn; `Hôm nay`, `Sắp tới`, `Việc cần làm` và `Không có hạn` thu gọn còn 1 dòng nội dung.
    - **Khung nhóm phẳng & `Checkbox` dùng chung (`src/components/ui/checkbox.tsx`):** Mỗi danh sách nhóm / mỗi ngày trong `Sắp tới` / danh sách Tìm kiếm dùng **MỘT** khung chung (`rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden divide-y divide-[var(--border-subtle)]/60`), bỏ thẻ viền rời trên từng việc. Tiêu đề nhóm `13px font-medium`, số đếm `tabular-nums` nằm ngay cạnh tiêu đề bên trái, bên phải là `ChevronDown` trần `16px` (`--text-muted`, không khung tròn). Mỗi hàng `TaskCard` (`min-h-[44px]`, hover `bg-[var(--bg-surface-2)]/60`) gồm `<Checkbox>` vuông bo `6px` bên trái (`20×20px`, vùng chạm vô hình `>= 44×44px`, nền `--bg-surface-2` + viền `--border-strong` khi trống, `--pill-bg`/`--pill-fg` kèm `Check` `strokeWidth={2.25}` khi xong), tên việc tối đa 2 dòng ở giữa (`line-through text-[var(--text-muted)]` khi xong), và chấm ưu tiên `8px` dời sang **mép phải** (`role="img"` + `aria-label`/`title`, ẩn khi `'none'`).
    - **Thanh thêm nhanh (`TaskQuickAddBar`):** Ô nhập giữ quy tắc `getQuickAddDefaultDueDateKey` (`todayKey` nếu ngày đang chọn ở quá khứ, `null` ở `Tất cả`); nhấn `Enter` thêm ngay với mức ưu tiên đang chọn (mặc định `'none'`). Nút tròn bên phải (`36px`, vùng chạm `44px`, `onMouseDown preventDefault` để không làm mất focus/bàn phím ảo): khi ô trống hiện `+` mờ (`opacity-40`, `aria-disabled`, chạm để focus ô); khi có chữ sáng `--pill-bg`/`--pill-fg`, chạm `+` mở menu `Popover` chọn ưu tiên (`Cao` `--dot-red`, `Vừa` `--dot-yellow`, `Thấp` `--dot-blue`, `Không` chấm rỗng viền `--dot-gray` ở dưới cùng gần nút nhất; 4 mục `role="menuitemradio"`, cao `40px`, lệch nhịp `30ms` qua `.menu-stagger-item:nth-child(4)`) đồng thời 2 icon chồng nhau xoay/cross-fade `200ms` (`--anim-menu-*`) từ `+` sang `ArrowUp` (reduced-motion bỏ xoay/scale, chỉ fade `100ms`). Chọn mức giữ menu mở; chạm `ArrowUp` tạo việc với mức đã chọn, xóa ô, reset về `Không`, đóng menu và giữ focus; chạm ngoài / Back / `Esc` (`useBackStack` `kind: 'popover'`) hủy mà giữ nguyên chữ. *(Khác với nút `＋` trên `BottomNav` ở tab `Lịch`, nút ở `BottomNav` vẫn mở thẳng `TaskFormModal` và chỉ có phản hồi nhấn nhẹ.)*
  - **Header Lịch (`PageHeader` `flexCenter` `auto / 1fr / auto`), Pill đôi `Định vị | Tìm kiếm` & Hoãn sắp xếp:**
    - Tiêu đề tháng/năm không dấu phẩy qua `formatFullMonthYear` (`"Tháng 12 2026"` / `"December 2026"`, cỡ chữ `15px` trên mobile `< sm` để hiện đủ một dòng ở `360px`) căn giữa cân đối giữa nút `PanelLeft` và pill đôi, là một `<button>` vùng chạm `>= 44px` không icon chevron (`aria-label` `"Chọn tháng"` / `"Select month"`). Không dùng hai mũi tên `‹ ›` trên header: chuyển tháng trực tiếp bằng vuốt ngang / kéo chuột trên lưới lịch hoặc phím `PageUp` / `PageDown`, và chạm tiêu đề để mở `AppSheet` (`size="compact"`, tiêu đề `"Chọn tháng"` / `"Select month"`) chứa `DateTimeWheelPicker` 2 cột `Tháng | Năm` (`mode="ym"`, `[năm hiện tại − 5 .. năm hiện tại + 20]`, khởi tạo theo tháng đang xem, bấm `"Xong"` áp dụng `getMonthPickTarget` — nhảy về `todayKey` nếu cùng tháng hiện tại, ngược lại ngày mùng `1` tháng đó).
    - Cột phải luôn hiện **pill đôi** cùng chiều cao/nền/viền/bo tròn với `PanelLeft`, chia đôi bằng vạch đứng `1px` cao `~55%` màu `--border-subtle`, mỗi nửa vùng chạm `>= 44px`: nửa trái **Định vị** (làm mờ `40%` và `aria-disabled="true"` khi `isOnToday` — đúng ngày hôm nay và đúng tháng hôm nay; ngược lại bấm để nhảy về cả ngày và tháng hôm nay theo `dayRolloverHour` mà không đóng thanh tìm kiếm), nửa phải **Tìm kiếm** (mở/đóng thanh tìm dùng `matchesJournalSearch`; khi mở có `aria-pressed="true"` và nền `--seg-active-bg`).
    - Đánh dấu xong trên `TaskCard` đổi ô tích và gạch tên ngay, sau `SORT_DELAY_MS` (`1500ms`, tạm dừng khi mở sheet / hộp thoại / rời tab qua `useIsOverlayCovered`) mới trượt sang `Đã hoàn thành` bằng `FlipAnimatedCardGrid`.
  - **Form công việc (`TaskFormModal`):** Thứ tự `Tên → Ngày hạn → Ưu tiên (SegmentedControl 4 mức) → Ghi chú (1–3 dòng, tối đa 500 ký tự)`. Chạm pill ngày (dạng `"T6, 11 Thg 12 2026"`) mở sheet tầng 2 (`←`) chứa `DateTimeWheelPicker` chế độ chỉ ngày 3 cột `Ngày | Tháng | Năm` (`[năm hiện tại − 5 .. năm hiện tại + 20]`). Bấm thùng rác luôn qua `ConfirmActionDialog`.

---

## 5. Back Stack (`src/lib/backStack.ts` & `useBackStack`)

- **Ngăn xếp tập trung duy nhất:** Đăng ký các lớp đang mở (`popover`, `subsheet`, `sheet`, `sidebar`).
- **Thứ tự xử lý 1 lần nhấn Back (Android `App.addListener('backButton')` và phím `Esc` trên preview):**
  1. Nếu có popover đang mở -> đóng popover. Nếu có sheet nhiều bước ở bước ≥ 2 -> lùi 1 bước (có hỏi nếu dirty). Hết bước -> đóng sheet trên cùng (sheet con trước, rồi sheet mẹ; có hỏi nếu dirty).
  2. Nếu không còn sheet/popover và sidebar đang mở -> đóng sidebar.
  3. Nếu đang ở `Nhật ký` hoặc `Lịch` -> chuyển về `Thói quen`.
  4. Nếu đang ở `Thói quen` -> lần 1 hiện toast `"Nhấn Back lần nữa để thoát"`; lần 2 trong vòng 2 giây gọi `App.exitApp()`.
- **iOS:** Do iPhone không có nút Back phần cứng, mọi sheet luôn giữ hiển thị rõ nút thoát (`✕` / `←`), vuốt xuống và chạm vùng tối ngoài.

---

## 6. Quy tắc tránh rung bố cục (Layout Stability)

1. **Rãnh cuộn & Neo cuộn ổn định:**
   - Gốc tài liệu (`html` trong `src/index.css`) luôn bật `scrollbar-gutter: stable` và `overflow-anchor: none` (kèm `overflow-anchor: none` trên `main`) để thanh cuộn tùy biến (`::-webkit-scrollbar { width: 6px }`) không bao giờ thoắt ẩn thoắt hiện làm đổi `clientWidth` giữa các nhóm hoặc các tab, và tránh trình duyệt tự kéo `scrollY` khi gập/mở nhóm hay đổi tab.
   - Khung bọc app gốc dùng `min-h-dvh` thay cho `min-h-screen` (`100vh`) để khớp đúng khung nhìn động trên mobile.
   - Khi chuyển qua lại giữa 3 tab chính (`Thói quen`, `Nhật ký`, `Lịch`), reset cuộn về đầu trang (`window.scrollTo({ top: 0, left: 0, behavior: 'auto' })`) để không mang `scrollY` cũ sang màn hình khác chiều cao.
2. **Không đo DOM / chạy FLIP vô điều kiện:**
   - Mọi `useLayoutEffect` đo DOM (như `PeriodHabitGrid`) **bắt buộc** khai báo dependency array tường minh (`[orderSignature, animateContextKey]`) và kiểm tra hàm thuần `shouldRunFlipLayout` — không chạy `getBoundingClientRect()` trên các lần vẽ lại thông thường (tick `nowMs`, hover, gập/mở nhóm khác). Khi đổi kích thước cửa sổ (`resize`), phải xóa snapshot rect cũ để tránh trượt sai.
3. **Mọi `ResizeObserver` & `useLayoutEffect` đặt state phải so sánh bằng trước khi `setState`:**
   - Không bao giờ gọi `setState` từ `ResizeObserver` hoặc `useLayoutEffect` nếu giá trị đo chưa vượt ngưỡng thay đổi thực sự (`hasMeasuredRectChanged`, `hasHeatmapMetricsChanged`).
4. **Không chuyển động thuộc tính hình học khi `:hover` hoặc `transition-all`:**
   - Chỉ transition các thuộc tính thị giác cụ thể (`background-color`, `border-color`, `color`, `opacity`, `transform`). Không dùng `transition-all` trên card/button dễ ảnh hưởng bố cục và cấm thay đổi `width`, `height`, `padding`, `margin`, `border-width`, `font-weight` hay `font-size` trong `:hover`.
5. **Ổn định Context gốc:**
   - Mọi Context bọc ngoài toàn app (như `I18nContext.Provider`) phải `useMemo` đối tượng `value` để các tick nền (`nowMs`) không kéo toàn bộ 3 tab vẽ lại mỗi giây.

