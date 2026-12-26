# Vy Wallet ୨ৎ — Sổ thu chi, Nợ & Tiết kiệm, Chứng khoán, Tài sản

App quản lý tài chính cá nhân, chỉ dùng một mình, chạy được trên cả điện thoại và máy tính.

| Màn hình | Có gì |
|---|---|
| 💗 Tổng quan | Thu, chi, còn lại, tỷ lệ tiết kiệm (mục tiêu 20%). Biểu đồ thu chi 6 tháng, cơ cấu chi, Ăn uống và Shopee theo tuần. Thanh ngân sách có cảnh báo 80% / 100% và dự báo cuối tháng. So sánh với tháng trước. |
| 📒 Giao dịch | Danh sách theo ngày, tìm kiếm, lọc theo loại và danh mục, sửa, xóa, xuất Excel theo tháng. |
| ✨ Thêm | **Thả, dán hoặc chọn ảnh chụp màn hình để AI đọc.** Nhập tay nhanh (gõ tắt `150k`, `1,5tr`). Nhập file Excel/CSV. Mọi dữ liệu đều qua **bảng kiểm tra** trước khi lưu, có tự phát hiện giao dịch trùng. |
| 🎀 Ngân sách | **Phong bì:** mỗi tháng lập ngân sách riêng (AI đề xuất hoặc theo trung bình 3 tháng), chi tiêu trừ dần, hiện còn lại bao nhiêu và còn tiêu được bao nhiêu mỗi ngày; cuối tháng **chốt sổ** để biết lệch tiền lẻ và tiền để dành. **Dịp đặc biệt:** sinh nhật người nhà, Tết, dịp khác tự cộng vào đúng tháng. **Danh mục:** thêm, sửa, xóa danh mục, hạn mức mặc định. |
| 🏛 Vay & Gửi | **Khoản nợ:** còn nợ bao nhiêu, đã trả bao nhiêu %, dự kiến trả xong tháng nào, lãi còn phải trả; nút "Ghi trả nợ" tự tách lãi/gốc. **Gửi tiết kiệm:** tính lãi theo kỳ hạn, lĩnh cuối kỳ hoặc hàng tháng, tái tục, rút trước hạn; so sánh các kỳ hạn trong 12 tháng; bảng lãi suất sửa được. **Tính khoản vay:** so sánh góp đều / gốc đều lãi giảm dần / lãi trên dư nợ ban đầu, có lãi suất thực và lịch trả từng tháng. **Trả sớm hay gửi?:** kiểm tra quỹ dự phòng 3 tháng chi tiêu trước, rồi so sánh trả nợ sớm với gửi tiết kiệm sau 6 tháng, 1 năm, 2 năm. |
| 📈 Chứng khoán | **Danh mục:** từng mã đang giữ với khối lượng, giá vốn bình quân, giá hiện tại, lãi/lỗ tạm tính (đồng và %), biểu đồ tỷ trọng. **Lệnh & nhập:** thêm lệnh mua, bán, cổ tức tiền, cổ tức cổ phiếu; đọc ảnh sổ lệnh, danh mục hoặc bảng giá bằng AI; nhập file Excel/CSV; sửa mức phí, thuế. **Lãi/lỗ đã chốt:** theo tháng, theo mã, theo năm, đã trừ phí và thuế. Lãi/lỗ bán và cổ tức tự ghi vào sổ thu chi. |
| 👛 Tài sản | **Tài sản ròng:** tài khoản/ví, sổ tiết kiệm (tự cộng lãi tới hôm nay), chứng khoán, vàng nhẫn 9999, USD, tài sản khác trừ đi nợ còn lại; biểu đồ cơ cấu và tài sản ròng theo tháng. **Nhàn rỗi:** tiền dư mỗi tháng, tiến độ quỹ dự phòng, tiền đang nằm không kỳ hạn và gợi ý nên để vào đâu. **Bất thường:** danh mục chi tăng mạnh so với 3 tháng trước, khoản chi lớn bất thường, khoản chi mới. Trang Tổng quan cũng có thẻ **Gợi ý** tóm tắt. |
| ⚙️ Cài đặt | Nằm ở biểu tượng góc trên bên phải. Sao lưu JSON (gồm khoản nợ, lệnh chứng khoán, tài sản, bảng lãi suất, giá) hoặc Excel, khôi phục từ bản sao lưu, đăng xuất. |

## Hai chế độ chạy

- **Chế độ thử:** khi `js/config.js` còn trống. Dữ liệu chỉ nằm trong trình duyệt đang dùng. Ở chế độ này **chưa đọc được ảnh**.
- **Chế độ đám mây:** sau khi làm xong các bước dưới đây. Dữ liệu đồng bộ giữa điện thoại và máy tính, cần đăng nhập, và đọc được ảnh bằng AI.

---

## Cài đặt (làm một lần, khoảng 20 phút)

### Bước 1 — Supabase: tạo nơi lưu dữ liệu

1. Vào [supabase.com](https://supabase.com) → **New project**. Region nên chọn **Singapore** cho gần Việt Nam. Lưu lại mật khẩu database ở nơi an toàn.
2. Mở **SQL Editor** → **New query**, dán toàn bộ nội dung file `supabase/schema.sql` rồi bấm **Run**.
3. Tạo tài khoản đăng nhập cho chị:
   - Vào **Authentication → Users → Add user → Create new user**, nhập email và mật khẩu của chị, tick *Auto Confirm User*.
4. **Chặn người lạ đăng ký:** vào **Authentication → Sign In / Providers**, tắt **Allow new users to sign up**.
5. Lấy thông tin kết nối:
   - Vào **Project Settings → API** (hoặc **Data API**), copy **Project URL** và khóa **anon public**.
   - Dán 2 giá trị này vào `js/config.js`:
     ```js
     SUPABASE_URL: 'https://xxxx.supabase.co',
     SUPABASE_ANON_KEY: 'eyJ...',
     ```
   - Khóa *anon* để công khai cũng an toàn, vì mọi bảng đã bật Row Level Security. **Tuyệt đối không** dán khóa `service_role` vào đây.

### Bước 2 — Claude API: để AI đọc ảnh chụp màn hình

1. Vào Claude Console tại [platform.claude.com](https://platform.claude.com):
   - Tạo tài khoản (tài khoản này tách riêng với claude.ai).
   - Nạp một ít credit trong **Billing**.
   - Vào **API Keys → Create Key** để tạo khóa.
2. Quay lại Supabase:
   - Vào **Edge Functions → Secrets**, thêm secret tên `ANTHROPIC_API_KEY` với giá trị là khóa vừa tạo.
   - Khóa nằm trên máy chủ Supabase, không bao giờ xuất hiện trong trình duyệt.
3. Tạo hàm đọc ảnh:
   - Vào **Edge Functions → Deploy a new function → Via Editor**, đặt tên đúng là `extract-transactions`.
   - Dán toàn bộ nội dung `supabase/functions/extract-transactions/index.ts` rồi bấm **Deploy**.
   - Hàm tự kiểm tra người gọi đã đăng nhập chưa. Với dự án dùng khóa mới (`sb_publishable_...`), vào tab **Settings** của hàm, **tắt** "Verify JWT with legacy secret" rồi **Save changes**; để bật thì phiên đăng nhập có thể bị từ chối.

**Chi phí ước tính:**
- App đang dùng model `claude-opus-5-5` (giá $4 / $20 cho mỗi triệu token đầu vào / đầu ra).
- Mỗi ảnh chụp màn hình (đã được app thu nhỏ về tối đa 1600px) tốn khoảng **0,01–0,03 USD (~250–750đ)**. Với khoảng 100 ảnh mỗi tháng, chi phí vào khoảng **1–3 USD/tháng**.
- Muốn rẻ hơn khoảng 40 lần: đổi dòng `const MODEL = "claude-opus-5-5"` thành `"claude-haiku-5-5"` trong file function rồi Deploy lại. Model này rẻ hơn nhưng có thể đọc ảnh mờ kém hơn.

**Quyền riêng tư:** ảnh được gửi tới Anthropic để xử lý. App không lưu ảnh, chỉ lưu các dòng giao dịch chị đã duyệt. Trước khi thả ảnh, nên che số tài khoản nếu có thể.

### Bước 3 — GitHub Pages: đưa app lên một đường link

1. Trên GitHub tạo repo mới, ví dụ `vy-wallet`, để **Public** (miễn phí).
2. Bấm **Add file → Upload files**, kéo toàn bộ nội dung thư mục `vy-wallet` vào: `index.html`, `css/`, `js/`, `supabase/`, `tests/`... Sau đó bấm **Commit**.
3. Vào **Settings → Pages**:
   - Mục **Source** chọn *Deploy from a branch*, chọn `main` và `/ (root)`, rồi **Save**.
   - Sau khoảng 1 phút, app có địa chỉ dạng `https://<tên-github>.github.io/vy-wallet/`.
4. Quay lại Supabase:
   - Vào **Authentication → URL Configuration**.
   - Điền địa chỉ trên vào **Site URL**.

Repo public chỉ chứa code. Dữ liệu tài chính nằm trong Supabase và chỉ xem được sau khi đăng nhập.

**Trên điện thoại:** mở link bằng Safari/Chrome → **Thêm vào màn hình chính**. App sẽ hiện như một app thật 💎

---

## Mẹo dùng hằng ngày

- **Chụp màn hình rồi dán:** trên máy tính bấm `Ctrl+V` ngay ở tab ✨ Thêm. Trên điện thoại bấm vào khung kim cương để chọn ảnh, chọn được nhiều ảnh một lúc (tối đa 8).
- **Bảng kiểm tra:**
  - Dòng **nền vàng** là giao dịch có thể đã nhập rồi. Dòng trùng hẳn sẽ tự bỏ tick.
  - Tag **"Ảnh mờ"** nghĩa là AI không chắc, chị xem kỹ dòng đó.
- **Nhập Excel/CSV:** file cần có các cột `Ngày | Số tiền | Loại | Danh mục | Ghi chú` (xem file mẫu `mau-nhap-lieu.csv`).
- **Sao lưu:** mỗi tháng vào ⚙️ Cài đặt, tải **bản sao lưu JSON** một lần.

### Vay & Gửi

- **Thêm khoản nợ:** nhập dư nợ hiện tại theo sao kê và ngày chốt, lãi suất, số góp mỗi tháng. Có phí trả trước hạn thì nhập luôn để phép so sánh "trả sớm hay gửi" tính đúng.
- **Mỗi lần trả nợ:** bấm **Ghi trả nợ** trên thẻ khoản nợ. Nếu chị nhập khoản "Trả nợ" ở tab Thêm hoặc từ ảnh, app tự gắn vào khoản nợ khi chỉ có một khoản đang trả. Có nhiều khoản thì mở giao dịch đó và chọn ô **Thuộc khoản nợ**.
- **Dư nợ trong app là số ước tính:** lãi = dư nợ × lãi suất × số ngày / 365. Mỗi lần có sao kê, bấm biểu tượng bút trên thẻ khoản nợ để nhập dư nợ thực tế và ngày chốt mới.
- **Bảng lãi suất tiết kiệm:** có sẵn bảng mẫu theo mặt bằng lãi suất gửi online tháng 12/2026. Lãi suất thay đổi thường xuyên và khác nhau giữa các ngân hàng, nên chị sửa theo ngân hàng mình gửi rồi bấm **Lưu bảng lãi suất**.
- Các con số chỉ để tham khảo khi tự quyết định, không phải lời khuyên tài chính.

### Chứng khoán

- **Bắt đầu:** vào 📈 Chứng khoán → **Nhập danh mục đang giữ**. Gõ mã, số lượng và giá vốn bình quân lấy từ mục Danh mục/Tài sản trong app chứng khoán. Ở chế độ đám mây có thể chụp màn hình danh mục rồi thả vào ô **Đọc ảnh**: app tạo dòng "Số dư đầu" cho các mã chưa có.
- **Từ nay về sau:** mỗi lệnh khớp thì chụp sổ lệnh rồi đọc ảnh, hoặc bấm **Thêm lệnh**, hoặc cuối tháng nhập file Excel/CSV. File cần các cột `Ngày | Mã | Loại | Khối lượng | Giá | Phí | Thuế | Số tiền` (xem file mẫu `mau-chung-khoan.csv`). Loại ghi là Mua, Bán, Cổ tức tiền, Cổ tức CP hoặc Đầu kỳ. Phí và Thuế để trống thì app tự tính.
- **Giá:** gõ theo nghìn đồng như trên app chứng khoán (`25,3`) hay đủ số (`25.300`) đều được. App không tự lấy giá trên mạng (chưa có nguồn giá chính thức miễn phí). Bấm **Cập nhật giá**, hoặc chụp bảng giá/danh mục rồi đọc ảnh.
- **Phí & thuế:** mặc định phí giao dịch 0,15%, thuế bán 0,1%, thuế cổ tức tiền mặt 5%. Chị xem Biểu phí trong app chứng khoán rồi sửa ở tab **Lệnh & nhập**.
- **Cách tính:** giá vốn bình quân gia quyền (đã gồm phí mua), như các công ty chứng khoán Việt Nam. Lãi/lỗ bán = tiền bán − phí bán − thuế bán − giá vốn. Cổ tức cổ phiếu tăng số lượng, giữ nguyên tổng vốn nên giá vốn bình quân giảm.
- **Sổ thu chi:** lãi bán ghi vào danh mục thu *Chứng khoán*, lỗ bán vào danh mục chi *Lỗ chứng khoán*, cổ tức tiền vào *Cổ tức*. Xóa lệnh thì khoản ghi đi kèm cũng được xóa. Tiền mua cổ phiếu không tính là chi tiêu.

### Tài sản

- **Bắt đầu:** vào 👛 Tài sản → **Thêm**, tạo từng tài khoản/ví (Vietcombank, MoMo, tiền mặt...) với số dư hiện tại. Tài khoản nào là quỹ dự phòng thì tick **Đây là quỹ dự phòng**: app tự tính tiến độ quỹ ở mọi trang.
- **Mỗi tháng một lần:** bấm bút chì trên từng tài khoản để nhập số dư mới. App tự lưu tài sản ròng của tháng để vẽ biểu đồ.
- **Sổ tiết kiệm:** nhập tiền gốc, kỳ hạn, lãi suất, ngày gửi. App cộng lãi tới hôm nay và nhắc khi sổ đáo hạn.
- **Vàng nhẫn 9999:** nhập số chỉ và giá mua mỗi chỉ. Bấm **Cập nhật giá** để nhập giá tiệm **mua vào** (gõ `8.450` nghìn đồng, `8.450.000` hay giá 1 lượng `84.500.000` đều được), hoặc **Đọc ảnh bảng giá** khi đã kết nối Supabase. USD làm tương tự, đã dựng sẵn khi chị cần.
- **Chi bất thường:** một danh mục được báo khi chi nhiều hơn trung bình các tháng trước từ 30% và 300k trở lên. Tháng đang chạy được ước tính tới cuối tháng theo nhịp chi (từ ngày 7, chỉ với khoản chi rải rác như ăn uống, Shopee). Khoản trả nợ không tính.
- **Tiền nhàn rỗi:** thứ tự gợi ý là lấp đủ quỹ dự phòng 3 tháng chi tiêu → so sánh trả nợ sớm với gửi tiết kiệm → gửi có kỳ hạn phần tiền đang nằm không kỳ hạn (đã chừa 1 tháng chi tiêu). Chỉ để tham khảo, không phải lời khuyên tài chính.

### Ngân sách theo tháng (phong bì)

- **Đầu tháng:** 🎀 Ngân sách → **Lập ngân sách**. Bấm **AI đề xuất** (cần Supabase + Claude API; app chỉ gửi số tổng theo danh mục, không gửi ghi chú từng giao dịch) hoặc **Theo trung bình 3 tháng**, sửa lại số rồi **Lưu ngân sách**. Mọi số tự làm tròn lên 10.000đ.
- **Dịp đặc biệt:** tab **Dịp đặc biệt** → **Thêm**. Sinh nhật mặc định 1 triệu, Tết 2 triệu (tự rơi vào tháng của ngày 7 ngày trước mùng 1 Tết âm lịch). Dịp nào cũng chọn được phong bì để cộng vào, ví dụ "Mua sắm cuối năm" tháng 12 cộng vào Shopee. Mặc định cộng vào phong bì riêng **Dịp đặc biệt**, chị ghi khoản quà sinh nhật vào danh mục này.
- **Trong tháng:** ghi chi ở ✨ Thêm, khoản chi tự làm tròn lên 10.000đ (47.500 → 50.000; bỏ tick nếu không muốn). Lưu xong app báo khi phong bì đã dùng 80% hoặc đã vượt. **Ăn uống chỉ báo khi đã vượt.** Hóa đơn hay khoản trả một lần không bị báo "sắp hết".
- **Cuối tháng:** bấm **Chốt tháng**, nhập tổng chi thực tế từng phong bì (để trống là đúng bằng số đã ghi). App thêm khoản "Điều chỉnh tiền lẻ" cho khớp sổ, tính tiền để dành, và nếu chị chọn thì cộng số đó vào một tài khoản ở trang Tài sản. Bấm **Mở lại tháng** để hoàn tác.

### Kế hoạch chi tiêu (nhập từ tệp)

- **Nhập:** ⚙️ Cài đặt → **Nhập tệp kế hoạch**, hoặc 🎀 Ngân sách → tab **Kế hoạch**. Tệp `.json` phải có `"app": "vy-wallet-plan"`. Tệp chỉ lưu trong dữ liệu riêng của chị (trình duyệt hoặc Supabase), **không đưa tệp kế hoạch vào thư mục code** vì GitHub Pages có thể công khai. App không lưu số dư từng tài khoản trong tệp.
- **Phong bì:** tháng nào kế hoạch phủ trọn (từ ngày 1 đến cuối tháng) thì app tự lập ngân sách: ăn uống = hạn mức ngày × số ngày; phần chi khác chia cho các phong bì linh hoạt theo tỷ lệ chi 3 tháng gần nhất; cộng thêm các khoản chi cố định của kế hoạch (tiền nhà, trả góp, bảo hiểm...) vào danh mục theo `categoryMap`. Số làm tròn lên 10.000đ, chị vẫn sửa tay được. Nếu kế hoạch có khoản Tết riêng thì dịp Tết cố định trong thời gian kế hoạch được thay bằng số của kế hoạch.
- **Thẻ Gợi ý (Tổng quan):** báo đỏ, insight quan trọng trước, mốc kiểm tra kế tiếp (tick ngay trên thẻ; quá hạn thì hiện cách xử lý dự phòng), số dư thấp nhất dự kiến, số câu còn cần hỏi.
- **Báo đỏ:** khi ghi giao dịch có ghi chú như "trả sau / SPayLater", "rút sổ Cake / tất toán Cake", "nạp chứng khoán / SSI", "cọc tour Hàn", app hỏi lại trước khi lưu; lưu rồi thì hiện đỏ trên Tổng quan. Khoản "Trả nợ" ví trả sau cũ không bị báo. Chỉ dò các quy tắc `bnpl`, `lock-cake`, `no-stock`, `no-trip-deposit`; quy tắc khác chỉ hiện để nhắc.
- Nội dung insight và cách xử lý dự phòng lấy nguyên từ tệp, chỉ để tham khảo.

## Nâng cấp từ vòng trước

Nếu chị đã cài Supabase trước đó:
1. Mở **SQL Editor**, dán lại toàn bộ `supabase/schema.sql` rồi bấm **Run**. File này chạy lại an toàn, không xóa dữ liệu cũ. Nó chỉ thêm bảng và cột mới: `debts`, `user_settings`, `stock_trades`, các cột mới của `assets`, cột `debt_id` cho giao dịch, và (Vòng 5) cho phép khoản "Điều chỉnh tiền lẻ" mang số âm. Chưa chạy thì app vẫn mở, riêng trang Vay & Gửi, Chứng khoán hoặc Tài sản sẽ nhắc chạy lại, và chốt tháng sẽ báo lỗi khi cần ghi số âm.
2. Mở lại function `extract-transactions` trong **Edge Functions**, dán nội dung mới của `supabase/functions/extract-transactions/index.ts` rồi **Deploy**, để đọc được ảnh chứng khoán, bảng giá vàng/USD và để AI đề xuất ngân sách.

## Kiểm thử

Mở `tests/test.html` qua link GitHub Pages (`.../vy-wallet/tests/test.html`) để chạy 177 bài kiểm tra cho các hàm tính toán:
- đọc số tiền, ngày tháng, tổng hợp, ngân sách, phát hiện trùng;
- lịch trả nợ 3 cách tính, lãi suất thực, ngày trả xong, lãi tiết kiệm, rút trước hạn, trả sớm hay gửi, quỹ dự phòng;
- giá cổ phiếu, phí, thuế, giá vốn bình quân, lãi/lỗ bán, cổ tức tiền và cổ phiếu, báo cáo theo tháng và theo mã, lệnh trùng;
- lãi sổ tiết kiệm dồn tích, giá vàng/USD, tài sản ròng, chi tiêu bất thường, tiền nhàn rỗi;
- làm tròn 10.000đ, ngày Tết, dịp theo tháng, đề xuất ngân sách, phong bì, cảnh báo, chốt tháng;
- đọc tệp kế hoạch, thứ tự insight, mốc kiểm tra, phong bì theo hạn mức ngày, quy tắc báo đỏ.

## Cấu trúc

```
index.html            giao diện
css/style.css         theme hồng pastel 💎
js/config.js          cấu hình Supabase + mục tiêu tiết kiệm
js/calc.js            hàm tính toán thu chi (có test)
js/finance.js         hàm tính nợ, vay, tiết kiệm, so sánh (có test) + bảng lãi suất mẫu
js/stocks.js          hàm tính danh mục chứng khoán, lãi/lỗ, phí, thuế (có test)
js/assets.js          hàm tính tài sản ròng, vàng/USD, chi bất thường, tiền nhàn rỗi (có test)
js/budget.js          hàm tính ngân sách phong bì, dịp đặc biệt, Tết, làm tròn, chốt tháng (có test)
js/plan.js            đọc tệp kế hoạch, mốc kiểm tra, phong bì theo kế hoạch, quy tắc báo đỏ (có test)
js/store.js           lưu trữ: chế độ thử / Supabase
js/app.js             các màn hình
supabase/schema.sql   bảng dữ liệu + Row Level Security (giao dịch, khoản nợ, cài đặt, lệnh chứng khoán, tài sản)
supabase/functions/extract-transactions/index.ts   hàm AI bằng Claude (đọc ảnh thu chi, chứng khoán, bảng giá vàng/USD; đề xuất ngân sách)
mau-nhap-lieu.csv     file mẫu nhập thu chi
mau-chung-khoan.csv   file mẫu nhập lệnh chứng khoán
tests/test.html       kiểm thử
```

## Lộ trình tiếp theo

- ~~**Vòng 2:** theo dõi dư nợ cũ, máy tính tiền gửi và khoản vay, so sánh trả nợ trước hạn với gửi tiết kiệm.~~ Đã xong.
- ~~**Vòng 3:** danh mục chứng khoán Việt Nam (giá vốn, phí, thuế 0,1%, cổ tức, lãi/lỗ).~~ Đã xong.
- ~~**Vòng 4:** tối ưu chi tiêu, quỹ dự phòng, vàng/USD, tài sản ròng.~~ Đã xong.
- ~~**Vòng 5:** ngân sách theo tháng kiểu phong bì, dịp đặc biệt, làm tròn 10.000đ, chốt sổ cuối tháng.~~ Đã xong.
- ~~**Vòng 6:** nhập kế hoạch chi tiêu: insight, mốc kiểm tra, câu hỏi, phong bì theo hạn mức ngày, báo đỏ.~~ Đã xong.
- Sau này (chưa làm): biểu đồ dòng tiền và so sánh kịch bản, thanh tiến độ mục tiêu.
