# DESIGN.md — Habits Mono Design System

> **Quy tắc bất di bất dịch:**  
> **Không tự viết lại UI đã có component; cần biến thể mới thì thêm `variant` / `size` vào component đó.**  
> Mọi component UI không được phép dùng màu cứng (`#hex`, `bg-zinc-*`, `text-red-*`, `border-amber-*`, v.v.) — mọi màu sắc phải đi qua biến CSS / design token để hoạt động đồng nhất trên cả **3 theme**.

---

## 1. Phong cách & Nguyên tắc cốt lõi

- **Hệ thẩm mỹ:** `shadcn/ui`, tối giản, đơn sắc, tương phản rõ ràng, tập trung nội dung & thói quen.
- **Số liệu & Nhịp điệu:** Mọi bộ đếm, phần trăm, đồng hồ, thống kê bắt buộc dùng `tabular-nums`.
- **Icon:** Dùng thống nhất `lucide-react` với **`strokeWidth={1.75}`** (trừ icon trạng thái đặc biệt cần fill như ngôi sao/ngọn lửa/cờ ưu tiên).
- **Chuyển động:** Pill trượt mượt (`SlidingPillTrack`) dùng chung cho mọi `SegmentedControl`, bộ điều khiển dạng tab liền kề, và `BottomNav`.

---

## 2. Hệ thống 3 Theme & Token màu (`src/index.css`)

Tất cả token được khai báo cho `html[data-theme="oled"]`, `html[data-theme="dark"]`, và `html[data-theme="light"]`:

| Vai trò | Token shadcn | Token app tương ứng | OLED (`#000`) | Dark (Zinc) | Light |
|---|---|---|---|---|---|
| Nền chính app | `--background` | `--bg-app` | `#000000` | `#09090b` | `#ffffff` |
| Chữ chính | `--foreground` | `--text-primary` | `#fafafa` | `#fafafa` | `#09090b` |
| Bề mặt Card / Sheet | `--card` | `--bg-surface` | `#0b0b0d` | `#111113` | `#ffffff` |
| Nền phụ / Chip / Track | `--secondary` / `--muted` | `--bg-surface-2` | `#141417` | `#18181b` | `#f4f4f5` |
| Nền nổi / Popover | `--popover` | `--bg-surface-elevated` | `#202024` | `#27272a` | `#e4e4e7` |
| Nền ô nhập | `--bg-inset` | `--bg-inset` | `#050506` | `#09090b` | `#fafafa` |
| Pill trượt active | `--seg-active-bg` | `--seg-active-bg` | `#232329` | `#27272a` | `#ffffff` |
| Chữ phụ | `--text-secondary` | `--text-secondary` | `#a1a1aa` | `#a1a1aa` | `#52525b` |
| Chữ mờ / Caption | `--muted-foreground` | `--text-muted` | `#71717a` | `#71717a` | `#71717a` |
| Nút chính / Pill | `--primary` | `--pill-bg` | `#fafafa` | `#fafafa` | `#09090b` |
| Chữ trên nút chính | `--primary-foreground` | `--pill-fg` | `#09090b` | `#09090b` | `#fafafa` |
| Viền mảnh | `--border` | `--border-subtle` | `#232327` | `#27272a` | `#e4e4e7` |
| Viền nhấn / Focus ring | `--ring` | `--border-strong` | `#52525b` | `#52525b` | `#71717a` |
| Cảnh báo / Lỗi / Ưu tiên | `--status-*` / `--priority-*` | `--status-warning-*`, `--status-danger-*` | Token hóa theo theme | Token hóa theo theme | Token hóa theo theme |
| Cường độ biểu đồ | `--bar-0` .. `--bar-4` | `--bar-0` .. `--bar-4` | Thang xám đơn sắc | Thang xám đơn sắc | Thang xám đảo ngược |
| Chip gợi ý | `--chip-1` .. `--chip-3` | `--chip-1` .. `--chip-3`, `--chip-fg` | Trắng -> Xám sáng | Trắng -> Xám sáng | Đen -> Xám đậm |

---

## 3. Thang kích thước (Scales)

### Spacing
- Container ngang màn hình: `px-4 sm:px-5 lg:px-8`
- Khoảng cách giữa các section chính: `space-y-4 lg:space-y-5`
- Padding trong Card / Section: `p-4` (compact rows: `px-4 py-3`)
- Khoảng cách nhóm nút action: `gap-2` (`8px`) hoặc `gap-2.5` (`10px`)

### Border Radius
- **Card / Section / RadioCard / EmptyState / Select Content:** `16px` (`rounded-2xl`)
- **Nested item / Popover item / Small tile:** `12px` (`rounded-xl`)
- **Button / IconButton / Input / Chip / SegmentedControl / Switch:** `9999px` (`rounded-full`)
- **BottomSheet (Drawer):** `24px` đỉnh trên mobile (`rounded-t-3xl`), `16px` các góc trên desktop (`sm:rounded-2xl`)

### Typography
- **Page Title (4 tab chính):** `text-lg lg:text-xl font-semibold tracking-[-0.015em] text-[var(--text-primary)]`
- **SubPage Title (trang con):** `text-[17px] lg:text-lg font-semibold tracking-[-0.015em] text-[var(--text-primary)]`
- **Section Title:** `text-[15px] font-semibold tracking-[-0.01em] text-[var(--text-primary)]`
- **Body:** `text-[13px] sm:text-sm text-[var(--text-primary)] leading-snug`
- **Caption / Helper / Subtitle:** `text-xs text-[var(--text-muted)] leading-snug`

---

## 4. Hợp đồng Header (Header Contracts)

### `<PageHeader>` — Dùng cho 4 tab chính (`Thói quen`, `Nhật ký`, `Lịch`, `Cài đặt`)
- **Bố cục thống nhất 1 kiểu:** Tiêu đề căn trái (`left-aligned`) + phụ đề tùy chọn bên dưới + khe `actions` bên phải (`flex items-center gap-2 shrink-0`).
- **Không** dùng hai giao diện header khác hướng căn (trái vs giữa) giữa các tab chính.
- Không có đường gạch ngang thô trên mobile (`pb-3` thoáng sạch); hỗ trợ tùy chọn slot `below` cho thanh lọc/thanh ngày khi cần.

### `<SubPageHeader>` — Dùng cho mọi trang con có nút quay lại
- Trái: Nút quay lại tròn `<IconButton variant="surface">` (`ChevronLeft`, `strokeWidth={1.75}`).
- Giữa: Tiêu đề căn giữa (`truncate`) + phụ đề tùy chọn bên dưới.
- Phải: Khe `actions` (tự chèn spacer cân xứng `w-9`/`w-10` nếu không có nút phải để giữ tiêu đề chính giữa tuyệt đối).
- **TUYỆT ĐỐI KHÔNG CÓ ĐƯỜNG GẠCH DƯỚI (`border-b`)** ở dưới header (đồng bộ với *Bộ hẹn giờ*, *Thói quen mới*, *Mục hoạt động mới*, *Chi tiết thói quen*, *Loại theo dõi*, *Thống kê tổng*, *Form thói quen*).

---

## 5. Danh sách Component dùng chung

### `src/components/ui/` (Shadcn primitives)
1. `button.tsx` — `Button` với `variant`: `'primary' | 'secondary' | 'outline' | 'ghost' | 'destructive'`, `size`: `'sm' | 'md' | 'lg' | 'icon'`.
2. `card.tsx` — `Card` (`rounded-2xl`, token `--bg-surface`, `--border-subtle`).
3. `input.tsx` — `Input` (`rounded-full`, token `--bg-inset`, `--border-subtle`) và `Textarea` (`rounded-2xl`).
4. `switch.tsx` — `Switch` đơn sắc chuẩn shadcn.
5. `select.tsx` — `Select`, `SelectTrigger`, `SelectValue`, `SelectContent`, `SelectItem` dựa trên `@radix-ui/react-select`.
6. `drawer.tsx` — `Drawer`, `DrawerContent`, `DrawerHeader`, `DrawerTitle`, `DrawerDescription`, `DrawerFooter`, `DrawerClose` dựa trên `vaul`.

### `src/components/app/` (Component dùng chung của app)
1. `PageHeader.tsx` — Header chuẩn cho 4 tab chính.
2. `SubPageHeader.tsx` — Header trang con (nút back tròn, tiêu đề giữa, không `border-b`).
3. `Section.tsx` — Khung section đồng nhất: tiêu đề + mô tả tùy chọn + icon đầu mục chuẩn `strokeWidth={1.75}` + nội dung trong `Card` hoặc layout thoáng.
4. `SlidingPillTrack.tsx` — Hiệu ứng pill xám trượt mượt giữa các item cùng cấp.
5. `SegmentedControl.tsx` — Dựng trên `SlidingPillTrack`, dùng cho mọi cụm chọn liền nhau (`Bấm giờ|Đếm ngược`, `Theo dõi|Thống kê|Hoạt động`, `Tiếng Việt|English`, `OLED|Tối|Sáng`, `Tuần|Tháng|Năm`, bộ lọc trạng thái, v.v.).
6. `Chip.tsx` — Pill chip với `variant`: `'default' | 'selected' | 'muted' | 'locked'` và `size`: `'sm' | 'md' | 'lg'`.
7. `ChipScroller.tsx` — Hàng chip cuộn ngang chuẩn: ẩn thanh cuộn (`.no-scrollbar`) và làm mờ mượt ở hai mép cuộn (`scroll-fade`) tùy theo vị trí cuộn.
8. `IconButton.tsx` — Nút tròn chứa icon (`size`: `'sm' | 'md' | 'lg'`, `variant`: `'surface' | 'primary' | 'ghost' | 'outline'`), chuẩn kích thước & `strokeWidth={1.75}`.
9. `BottomSheet.tsx` — Dựng trên `vaul` (`Drawer`), hỗ trợ `title`, `subtitle`, `footer` (danh sách hành động), `centered` hoặc responsive bottom-sheet / dialog.
10. `RadioCard.tsx` — Thẻ lựa chọn kiểu radio chuẩn hóa (viền, bo góc `rounded-2xl`, chỉ báo radio tròn thống nhất).
11. `WheelPicker.tsx` — Con lăn chọn số / giờ / phút / ngày chuẩn hóa (`WheelColumn`, `WheelPickerFrame`).
12. `EmptyState.tsx` — Khối trạng thái trống thống nhất (`rounded-2xl border-dashed`, icon tùy chọn, text `--text-muted`).
13. `BottomNav.tsx` — Thanh điều hướng đáy mobile nổi bo tròn với `SlidingPillTrack` & `strokeWidth={1.75}`.
14. `HelpBubble.tsx` & `ProgressRings.tsx` — Bong bóng giải thích `?` và vòng/thanh tiến trình SVG (`SegmentedProgressBorder`, `QuitOrbitBorder`, `getIntensityBarStyle`).
