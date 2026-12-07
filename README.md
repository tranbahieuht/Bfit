# BFit · Beyond the Surface

Website giới thiệu BFit, một thương hiệu thuộc Banana Group. Tám chương kết nối logo titan, DNA, mạng neuron, dải vô cực và BANA trong một hành trình WebGL điều khiển bằng cuộn trang.

[Quy trình dựng ảnh CGI bằng Blender và Cycles](tools/cgi/README.md) mô tả cách tái tạo bộ ảnh duyệt và kiểm tra mesh logo trong Three.js.

## Hero → Body

Đợt này dựng lại phần mở đầu và đoạn camera đi từ logo vào cấu trúc BODY. Mốc 100% của đoạn này tương ứng với điểm bắt đầu chương BODY. Bộ ảnh kiểm thử lưu cục bộ trong `review/hero-body/` ghi lại năm trạng thái trên desktop và điện thoại.

Các đường biên Bézier của logo được dựng theo ảnh BFit, với mặt cong, mép bắt sáng và độ dày thay đổi theo từng đoạn. Ba nút sáng có các cụm sợi cong thuôn nhỏ nối vào hai dải. Vệt phản chiếu và xung sáng bám vào hình học khi camera lướt qua mép và tiến vào khoảng mở. Hai dải xoắn của BODY bắt đầu ngay phía sau logo và mở rộng theo chiều sâu. Vật liệu PBR dùng môi trường studio HDR thủ tục. Ảnh dự phòng của hero được xuất từ chính canvas.

Các nếp ánh bạc ở hai góc được dựng bằng hình học WebGL và đặt ở nhiều độ sâu. Chúng dịch chuyển tương đối với logo khi camera tiến vào. Ánh nền phía sau BODY và các nếp phía sau logo ở cảnh trở về dùng cùng hệ màu graphite. Chế độ tĩnh của hero dùng các lớp nền WebP xuất riêng từ chính cảnh 3D.

### Đối chiếu hình học

Bảng kiểm tra cục bộ `review/hero-body/geometry-check.jpg` đặt ảnh duyệt cạnh mesh WebGL chiếu thẳng với vật liệu phẳng và ảnh chồng đường biên. Trên 75 điểm được lấy mẫu dọc các mép hiện rõ của ảnh crop 560 × 412, khoảng cách trung bình tới đường biên mesh giảm từ 2,37 px xuống 0,68 px. Sai lệch lớn nhất trong mẫu sau khi dựng lại là 2,17 px. Phép đo mô tả đường viền nhìn thẳng từ ảnh tham chiếu.

Tiết diện của hai dải có gờ cuộn và mặt gập ở mép trong. Camera giữ góc nhìn gần chính diện trước khi tiến vào khoảng mở. Hai đầu dải DNA biến hình theo độ mở của logo và nhập tiếp vào các vòng xoắn. Đường bay được lấy mẫu riêng ở tỷ lệ desktop và điện thoại để kiểm tra khoảng cách tới bề mặt.

Camera lọc các bước cuộn nhỏ với độ trễ giới hạn, đồng thời bám ngay khi người đọc nhảy đến một đoạn khác. Phản chiếu studio thay đổi nhẹ theo góc nhìn. Hai dải DNA và các nhánh nối chia sẻ cùng trường biến dạng để các điểm nối đi cùng nhau, còn vệt sáng chạy theo chiều sâu của cảnh. Video cuộn trong Chromium được lưu cục bộ tại `review/hero-body/hero-to-dna-motion.mp4`.

Các ảnh trong bảng được chụp từ bản build bằng Chromium WebGL ở 1440 × 900 và 390 × 844. Kiểm tra đi qua năm mốc theo cả hai chiều cuộn, cùng canvas xuyên suốt, CTA, menu điện thoại, khôi phục WebGL context và chế độ giảm chuyển động.

## Chạy local

Yêu cầu Node.js 20.9 trở lên. Từ thư mục dự án, chạy:

```sh
npm ci
npm run dev
```

Mở [localhost:3000](http://localhost:3000). Để kiểm tra bản build có endpoint gửi tư vấn, chạy các lệnh sau.

```sh
npm run typecheck
npm run build
npm run start -- --port 4173
```

Mở [localhost:4173](http://127.0.0.1:4173).

## Build và triển khai

### Vercel

Kết nối Vercel với nhánh production chứa `package.json`, `package-lock.json`, `next.config.ts`, `src/` và `public/`. Đặt **Root Directory** ở gốc repo và giữ **Output Directory** theo mặc định của Next.js. `vercel.json` đặt preset Next.js, cài từ lockfile bằng `npm ci` và chạy `npm run build`.

Project sử dụng Node.js 26.x trong **Settings → Build and Deployment**. Khi website ở gốc tên miền, để trống `NEXT_PUBLIC_BASE_PATH`. `NEXT_PUBLIC_SITE_URL` là tùy chọn và nhận URL tuyệt đối, ví dụ `https://bfit.example`. Next.js tạo sẵn các trang và triển khai `POST /api/consultation/` dưới dạng Vercel Function.

### Host tĩnh khác

1. Sao chép [.env.example](.env.example) thành `.env.local` và điền các giá trị cần thiết trước khi build. Các biến `NEXT_PUBLIC_*` được đưa vào bản build và có thể đọc từ trình duyệt.
2. Đặt `NEXT_PUBLIC_SITE_URL` thành origin HTTPS của website, chẳng hạn `https://bfit.example`, để tạo canonical URL và ảnh chia sẻ Open Graph. Nếu website nằm trong thư mục con, đặt thêm `NEXT_PUBLIC_BASE_PATH` với giá trị dạng `/bfit`.
3. Đặt `NEXT_PUBLIC_STATIC_EXPORT=1` trong `.env.local`, sau đó chạy `npm ci` và `npm run build`. Dùng toàn bộ thư mục `out/` làm thư mục xuất bản trên host tĩnh. Nếu đã đặt base path, phục vụ thư mục xuất bản đúng ở đường dẫn đó. Máy chủ cần phục vụ `index.html` tại gốc và giữ nguyên thư mục `_next` cùng các tài sản trong `out/`. Build lại khi thay đổi biến môi trường. Để xem bản xuất tĩnh trên máy, chạy `npm run preview -- --listen 4173`.
4. Bản xuất tĩnh cần `NEXT_PUBLIC_MEMBERSHIP_ENDPOINT` để bật nút gửi. Đặt biến này thành URL HTTPS của dịch vụ riêng tiếp nhận JSON gồm `name`, `channel`, `contact`, `goal`, `consent` và `membershipPlan` (gửi `monthly` hoặc `90-days` khi khách chọn gói). Dịch vụ cần trả `{"ok":true}` với mã 2xx khi đã nhận yêu cầu. Nếu khác origin, dịch vụ cần xử lý CORS và preflight `OPTIONS`.

### Email đăng ký tư vấn

- Nút Liên hệ trên thanh điều hướng mở trang `/lien-he/`. Nút chọn gói trong mục Membership mở cùng trang và điền sẵn gói đã chọn. Endpoint của dự án tra gói và giá từ `src/lib/membership-plans.ts` để đưa vào email tư vấn.
- Trong Vercel, mở **Settings → Environment Variables**, chọn môi trường **Production** và điền ba biến sau. Khi thử SMTP thật trên máy, đặt các biến này trong `.env.local`, tệp đã được Git bỏ qua.
  - `SMTP_USER` là địa chỉ Gmail dùng để gửi thư.
  - `SMTP_APP_PASSWORD` là App Password của tài khoản gửi, tạo sau khi bật xác minh hai bước. [Hướng dẫn của Google](https://support.google.com/accounts/answer/185833)
  - `CONTACT_TO_EMAIL` là địa chỉ Gmail nhận đăng ký.
- Triển khai lại sau khi lưu các biến. Mở `/lien-he/` trên website đã triển khai, chọn Email, nhập địa chỉ bạn có thể nhận thư, đánh dấu đồng ý rồi gửi. Tìm thư **[BFit] Đăng ký tư vấn mới** trong Gmail của `CONTACT_TO_EMAIL` và bấm Trả lời để kiểm tra địa chỉ phản hồi.

## Mã nguồn và chuyển động

| Tệp | Vai trò |
| --- | --- |
| [src/app/page.tsx](src/app/page.tsx) | Nội dung HTML của tám chương |
| [src/app/globals.css](src/app/globals.css) | Bố cục responsive, typography, điều hướng và chuyển động của nội dung |
| [src/components/content.ts](src/components/content.ts) | Nội dung biên tập và các mốc chuẩn hóa theo brief |
| [src/components/Journey.tsx](src/components/Journey.tsx) | Đo chiều dài các chương, đồng bộ điều hướng, canvas và chế độ tĩnh |
| [src/experience/camera.ts](src/experience/camera.ts) | Hai đường spline cho vị trí và điểm nhìn, góc nhìn và framing trên màn hình hẹp |
| [src/experience/world.ts](src/experience/world.ts) | Một scene Three.js, chiếu sáng, chuyển động, ba mức chi tiết và điều chỉnh mật độ pixel |
| [src/experience/geometry.ts](src/experience/geometry.ts) | Hai biên của logo, bề mặt dải bo tròn, đường DNA và đường vô cực |
| [src/experience/sculptures.ts](src/experience/sculptures.ts) | Logo, phiến xoắn DNA và các dải dẫn về logo |
| [src/experience/anatomy.ts](src/experience/anatomy.ts) | Thân neuron, nhánh cong phân cấp, xung tín hiệu và các đoạn nối hình học |
| [src/experience/forms.ts](src/experience/forms.ts) | Dải kim loại Infinity và các lớp gấp của BANA |
| [src/experience/materials.ts](src/experience/materials.ts) | Vật liệu PBR, phản chiếu môi trường và shader xước mịn |
| [src/experience/kinetic-material.ts](src/experience/kinetic-material.ts) | Biến dạng bề mặt, sinh trưởng theo đường cong và chi tiết màng neuron |
| [src/components/Membership.tsx](src/components/Membership.tsx) | Form tư vấn, chính sách dữ liệu và cổng thành viên |

`Journey.tsx` ánh xạ từng đoạn cuộn vào một giá trị chuẩn hóa từ 0 đến 1. Camera, các chuyển tiếp hình học và typography đọc cùng tiến độ này. Nhịp thở của logo, xung neuron và phản hồi nhẹ với con trỏ dùng đồng hồ riêng cho phần chuyển động vi mô. Canvas dừng vẽ khi tab ẩn. Trình đọc có thể đi trực tiếp đến từng chương bằng cùng một bộ liên kết.

- Chỉnh tốc độ theo từng chương bằng cách đổi chiều dài của chương trong CSS. Tăng khoảng cách giữa hai mốc camera trong `keys` để camera đi chậm hơn trên đoạn đó.
- Chỉnh đường bay trong `camera.ts`. Mỗi phần tử `keys` gồm tiến độ, tọa độ camera, tọa độ điểm nhìn và FOV. Cập nhật vị trí các cấu trúc tương ứng nếu đổi chiều sâu. Kiểm tra cả cuộn tiến và cuộn ngược quanh mốc vừa chỉnh.
- Chỉnh silhouette logo qua hai cặp biên Bézier trong `geometry.ts`. Khi thay model, giữ cách tách hai dải và các sợi điểm nối trong `logo()` để giữ chuyển động lắp ghép. Cập nhật `public/brand.svg` nếu thay nhận diện. Chỉnh roughness, clearcoat và môi trường phản chiếu trong `materials.ts`.
- Bốn ảnh đời sống là ảnh minh họa được tạo cho dự án, lưu dạng WebP trong `public/`.

## Kiểm thử

Kết quả đợt rà soát 3D Ascension và bản ghi cuộn được lưu cục bộ trong `review/ascension/`.

- Bản xuất tĩnh Next.js và kiểm tra TypeScript đã chạy thành công trên Windows với Node.js 24.
- Kiểm thử Chromium bằng Playwright ở 1440×900, 390×844, 320×740, 768×1024 và 844×390. Kiểm tra ảnh chụp của tám chương, tràn ngang, điều hướng, CTA, cuộn xuôi và ngược, chế độ giảm chuyển động, WebGL bị tắt và tình huống mất rồi khôi phục WebGL context.
- Lấy mẫu 501 điểm trên mỗi đường camera desktop và dọc để so sánh vị trí và hướng nhìn khi cuộn hai chiều, đồng thời kiểm tra giao cắt gần các bề mặt chính.
- Thử form với endpoint mô phỏng. Kiểm tra trường bắt buộc, email, số điện thoại, đồng ý dữ liệu, trạng thái đang gửi, phản hồi từ chối, gửi lại và phản hồi thành công. WebKit với viewport iPhone đã được dùng để kiểm tra menu, chế độ giảm chuyển động và hộp thoại đăng ký.
- Chromium dùng SwiftShader trong môi trường kiểm thử. Các phép kiểm tra này chưa xác nhận FPS trên GPU thật, Safari iOS hoặc trình duyệt trong ứng dụng TikTok.
