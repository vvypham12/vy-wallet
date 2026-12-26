// Vy Wallet — Edge Function: đọc ảnh chụp màn hình và trích xuất giao dịch bằng Claude.
// mode "stocks" (Vòng 3): đọc lệnh khớp, cổ tức, danh mục, giá từ app chứng khoán.
// mode "prices" (Vòng 4): đọc giá vàng nhẫn 9999 và tỷ giá USD.
// mode "budget" (Vòng 5): đề xuất ngân sách tháng từ bảng số liệu tổng hợp (không có ảnh).
// Khóa API nằm trong Supabase secret ANTHROPIC_API_KEY, không bao giờ gửi xuống trình duyệt.
// Chỉ người đã đăng nhập mới gọi được function này (hàm requireUser tự kiểm tra với Supabase Auth).
import Anthropic from "npm:@anthropic-ai/sdk";

// Đổi sang "claude-haiku-5-5" nếu muốn rẻ hơn nhiều (độ chính xác có thể thấp hơn).
const MODEL = "claude-opus-5-5";
const MAX_IMAGES = 8;
const MAX_IMAGE_CHARS = 7_000_000; // ~5 MB base64 mỗi ảnh
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

const SYSTEM = `Bạn trích xuất giao dịch tài chính cá nhân từ ảnh chụp màn hình ở Việt Nam:
thông báo biến động số dư ngân hàng, lịch sử giao dịch, đơn hàng Shopee/sàn TMĐT, hóa đơn, lệnh khớp chứng khoán.

Quy tắc:
- Mỗi giao dịch thực sự là một phần tử. Không lấy "số dư", "số dư khả dụng", hạn mức hay mã giao dịch làm số tiền.
- amount: số dương, đơn vị VND, số nguyên. "1.250.000" = 1250000; "150K" = 150000.
- kind: "income" nếu tiền vào tài khoản (dấu +, "nhận", "ghi có", lương, lãi, cổ tức); "expense" nếu tiền ra (dấu -, "thanh toán", "chuyển đi", đơn hàng).
- Đơn hàng Shopee: một giao dịch chi cho mỗi đơn, lấy số tiền "Thành tiền"/"Tổng thanh toán" (đã gồm phí ship, trừ voucher).
- date: định dạng YYYY-MM-DD. Ảnh Việt Nam ghi ngày dạng dd/mm/yyyy. Nếu ảnh không có năm, dùng năm của ngày hôm nay được cung cấp; nếu không có ngày, dùng ngày hôm nay.
- category: chọn đúng một tên trong danh sách danh mục được cung cấp, theo đúng loại thu/chi. Ăn uống, cà phê, GrabFood, ShopeeFood → danh mục ăn uống. Mua hàng trên Shopee → danh mục Shopee. Không chắc thì chọn "Khác" (chi) hoặc "Thu khác" (thu).
- note: mô tả ngắn gọn tiếng Việt (tên người nhận/cửa hàng/sản phẩm), tối đa 80 ký tự. Không chép số tài khoản.
- confidence: "high" nếu đọc rõ, "medium" nếu phải suy đoán một phần, "low" nếu ảnh mờ hoặc không chắc.
- Ảnh không có giao dịch nào thì trả về mảng rỗng.`;

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["transactions"],
  properties: {
    transactions: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["date", "amount", "kind", "category", "note", "confidence"],
        properties: {
          date: { type: "string", description: "YYYY-MM-DD" },
          amount: { type: "number" },
          kind: { type: "string", enum: ["income", "expense"] },
          category: { type: "string" },
          note: { type: "string" },
          confidence: { type: "string", enum: ["high", "medium", "low"] },
        },
      },
    },
  },
};

// Vòng 3 — chế độ "stocks": đọc ảnh từ app chứng khoán (sổ lệnh, danh mục, bảng giá)
const STOCK_SYSTEM = `Bạn đọc ảnh chụp màn hình app chứng khoán Việt Nam (sổ lệnh/lệnh khớp, danh mục nắm giữ, bảng giá, thông báo cổ tức).

Trả về hai mảng:
1) trades — các lệnh ĐÃ KHỚP và sự kiện cổ tức. Bỏ qua lệnh chờ khớp, đã hủy, bị từ chối.
   - side: "buy" (mua), "sell" (bán), "dividend_cash" (cổ tức tiền mặt về tài khoản), "dividend_stock" (cổ tức/thưởng bằng cổ phiếu).
   - quantity: khối lượng KHỚP (số cổ phiếu). Cổ tức tiền: 0.
   - price: giá khớp tính bằng ĐỒNG. App thường hiện theo nghìn đồng: "25,3" hoặc "25.30" = 25300. Cổ tức: 0.
   - amount: chỉ cho cổ tức tiền — số tiền thực nhận (đồng). Các loại khác: 0.
   - date: YYYY-MM-DD. Ảnh ghi dd/mm/yyyy. Không có năm thì dùng năm của hôm nay; không có ngày thì dùng hôm nay.
2) holdings — từng mã trong màn hình danh mục hoặc bảng giá.
   - quantity: tổng khối lượng đang có (gồm cả chờ về). Ảnh bảng giá không có số lượng: 0.
   - avg_price: giá vốn bình quân (đồng), không có thì 0.
   - market_price: giá hiện tại/giá thị trường/giá khớp gần nhất (đồng), không có thì 0.

Quy tắc chung:
- symbol: mã chứng khoán viết hoa (FPT, VNM, HPG, E1VFVN30...). Không lấy tên công ty.
- Không lấy số dư tiền, sức mua, tổng tài sản làm giá hay khối lượng.
- confidence: "high" nếu đọc rõ, "medium" nếu phải suy đoán, "low" nếu ảnh mờ.
- Không có gì thì trả mảng rỗng.`;

const STOCK_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["trades", "holdings"],
  properties: {
    trades: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["date", "symbol", "side", "quantity", "price", "amount", "confidence"],
        properties: {
          date: { type: "string", description: "YYYY-MM-DD" },
          symbol: { type: "string" },
          side: { type: "string", enum: ["buy", "sell", "dividend_cash", "dividend_stock"] },
          quantity: { type: "number" },
          price: { type: "number" },
          amount: { type: "number" },
          confidence: { type: "string", enum: ["high", "medium", "low"] },
        },
      },
    },
    holdings: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["symbol", "quantity", "avg_price", "market_price", "confidence"],
        properties: {
          symbol: { type: "string" },
          quantity: { type: "number" },
          avg_price: { type: "number" },
          market_price: { type: "number" },
          confidence: { type: "string", enum: ["high", "medium", "low"] },
        },
      },
    },
  },
};

// Vòng 4 — chế độ "prices": đọc bảng giá vàng nhẫn 9999 và tỷ giá USD
const PRICE_SYSTEM = `Bạn đọc ảnh chụp bảng giá vàng hoặc bảng tỷ giá ngoại tệ ở Việt Nam.

Trả về:
- gold_ring: giá VÀNG NHẪN TRƠN 9999 (nhẫn tròn trơn, vàng nhẫn 9999, "nhẫn 99,99"). Không lấy giá vàng miếng SJC hay vàng trang sức/nữ trang.
  - buy: giá tiệm MUA VÀO (giá người bán vàng nhận được), sell: giá tiệm BÁN RA. Đổi ra ĐỒNG.
  - per: "chi" nếu giá tính cho 1 chỉ, "luong" nếu cho 1 lượng (cây, 10 chỉ).
  - Bảng ghi "nghìn đồng/chỉ" thì nhân 1.000; "triệu đồng/lượng" thì nhân 1.000.000. Ví dụ "8.450" nghìn/chỉ = 8450000 per chi; "84,50" triệu/lượng = 84500000 per luong.
- usd: tỷ giá đô la Mỹ (USD) đổi ra đồng. buy_cash: mua tiền mặt, buy_transfer: mua chuyển khoản, sell: bán ra.
- Thứ gì không có trong ảnh thì để 0. source: tên ngân hàng/tiệm vàng nếu thấy, không có thì chuỗi rỗng.
- confidence: "high" nếu đọc rõ, "medium" nếu phải suy đoán, "low" nếu ảnh mờ.`;

const PRICE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["gold_ring", "usd", "source", "confidence"],
  properties: {
    gold_ring: {
      type: "object",
      additionalProperties: false,
      required: ["buy", "sell", "per"],
      properties: { buy: { type: "number" }, sell: { type: "number" }, per: { type: "string", enum: ["chi", "luong"] } },
    },
    usd: {
      type: "object",
      additionalProperties: false,
      required: ["buy_cash", "buy_transfer", "sell"],
      properties: { buy_cash: { type: "number" }, buy_transfer: { type: "number" }, sell: { type: "number" } },
    },
    source: { type: "string" },
    confidence: { type: "string", enum: ["high", "medium", "low"] },
  },
};

// Vòng 5 — chế độ "budget": đề xuất số tiền chừa cho từng danh mục chi của một tháng (không có ảnh)
const BUDGET_SYSTEM = `Bạn giúp một người ở Việt Nam lập ngân sách chi tiêu cho một tháng theo kiểu chia phong bì.
Dữ liệu gồm: chi tiêu từng danh mục ở các tháng trước, thu nhập trung bình, các dịp đặc biệt của tháng (đã có phong bì riêng), ghi chú của người dùng.

Quy tắc:
- Đề xuất một số tiền cho MỖI danh mục được liệt kê, dùng đúng tên danh mục. Không thêm danh mục mới.
- Căn cứ chủ yếu vào mức chi thực tế các tháng trước; danh mục chi đều (hóa đơn, nhà ở, trả nợ) giữ sát mức cũ.
- Tính mùa vụ: tháng 12 và tháng trước Tết thường mua sắm nhiều hơn; tháng có Tết hoặc sinh nhật người nhà có thể cần thêm ăn uống, đi lại.
- Người dùng không khắt khe với ăn uống: đừng cắt ăn uống thấp hơn mức thường chi.
- Nếu tổng đề xuất (cộng các dịp) vượt thu nhập trung bình, giảm nhẹ các danh mục linh hoạt (Shopee, giải trí, làm đẹp, khác) trước.
- amount: số nguyên VND. reason: một câu ngắn tiếng Việt, tối đa 80 ký tự.
- summary: 1–2 câu tiếng Việt nói điểm chính của tháng (dịp gì, nên chú ý gì). Đây chỉ là gợi ý tham khảo.`;

const BUDGET_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["lines", "summary"],
  properties: {
    lines: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["category", "amount", "reason"],
        properties: { category: { type: "string" }, amount: { type: "number" }, reason: { type: "string" } },
      },
    },
    summary: { type: "string" },
  },
};
const MAX_BUDGET_CHARS = 20_000;

type InImage = { media_type: string; data: string };

// Chỉ người đã đăng nhập mới gọi được: hỏi Supabase Auth xem phiên đăng nhập có hợp lệ không.
// Cách này chạy được với cả khóa mới (sb_publishable_, JWT ký bất đối xứng) lẫn khóa cũ, nên có thể tắt "Verify JWT with legacy secret".
async function requireUser(req: Request): Promise<Response | null> {
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  const url = Deno.env.get("SUPABASE_URL");
  const key = req.headers.get("apikey") || Deno.env.get("SUPABASE_ANON_KEY") || "";
  if (!token || !url || !key || token === key) return json({ error: "Cần đăng nhập để dùng AI" }, 401);
  try {
    const r = await fetch(`${url}/auth/v1/user`, { headers: { Authorization: `Bearer ${token}`, apikey: key } });
    if (!r.ok) return json({ error: "Phiên đăng nhập đã hết hạn, chị đăng nhập lại nhé" }, 401);
  } catch {
    return json({ error: "Chưa kiểm tra được đăng nhập, chị thử lại sau" }, 503);
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Chỉ hỗ trợ POST" }, 405);
  const denied = await requireUser(req);
  if (denied) return denied;

  let body: { images?: InImage[]; today?: string; mode?: string; categories?: { income: string[]; expense: string[] }; budget?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ error: "Dữ liệu gửi lên không hợp lệ" }, 400);
  }

  if (body.mode === "budget") return suggestBudget(body.budget, body.today);

  const images = Array.isArray(body.images) ? body.images : [];
  if (images.length === 0 || images.length > MAX_IMAGES) {
    return json({ error: `Cần từ 1 đến ${MAX_IMAGES} ảnh mỗi lần` }, 400);
  }
  for (const img of images) {
    if (!ALLOWED_TYPES.includes(img?.media_type) || typeof img?.data !== "string" || img.data.length > MAX_IMAGE_CHARS) {
      return json({ error: "Ảnh không đúng định dạng hoặc quá lớn" }, 400);
    }
  }
  const today = /^\d{4}-\d{2}-\d{2}$/.test(body.today ?? "") ? body.today! : new Date().toISOString().slice(0, 10);
  const income = body.categories?.income ?? [];
  const expense = body.categories?.expense ?? [];
  const stocks = body.mode === "stocks";
  const prices = body.mode === "prices";
  const prompt = prices
    ? `Hôm nay: ${today}.\nHãy đọc giá vàng nhẫn 9999 và tỷ giá USD trong ${images.length} ảnh trên.`
    : stocks
    ? `Hôm nay: ${today}.\nHãy đọc lệnh khớp, cổ tức, danh mục và giá trong ${images.length} ảnh trên.`
    : `Hôm nay: ${today}.\nDanh mục chi: ${expense.join(", ")}.\nDanh mục thu: ${income.join(", ")}.\nHãy trích xuất các giao dịch trong ${images.length} ảnh trên.`;
  const schema = prices ? PRICE_SCHEMA : stocks ? STOCK_SCHEMA : SCHEMA;
  const system = prices ? PRICE_SYSTEM : stocks ? STOCK_SYSTEM : SYSTEM;

  const client = new Anthropic(); // đọc ANTHROPIC_API_KEY từ secret

  try {
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema } },
      system,
      messages: [
        {
          role: "user",
          content: [
            ...images.map((img) => ({
              type: "image" as const,
              source: { type: "base64" as const, media_type: img.media_type, data: img.data },
            })),
            { type: "text" as const, text: prompt },
          ],
        },
      ],
    } as never);

    // deno-lint-ignore no-explicit-any
    const res = response as any;
    if (res.stop_reason === "refusal") return json({ error: "AI từ chối xử lý ảnh này" }, 422);
    if (res.stop_reason === "max_tokens") return json({ error: "Ảnh có quá nhiều giao dịch, hãy chia nhỏ" }, 422);

    // deno-lint-ignore no-explicit-any
    const text = res.content.find((b: any) => b.type === "text")?.text;
    if (!text) return json({ error: "AI không trả về kết quả" }, 502);
    const parsed = JSON.parse(text);
    if (prices) {
      if (!parsed?.gold_ring || !parsed?.usd) return json({ error: "Kết quả AI sai định dạng" }, 502);
      return json({ prices: parsed, model: res.model });
    }
    if (stocks) {
      if (!Array.isArray(parsed?.trades) || !Array.isArray(parsed?.holdings)) return json({ error: "Kết quả AI sai định dạng" }, 502);
      return json({ trades: parsed.trades, holdings: parsed.holdings, model: res.model });
    }
    if (!Array.isArray(parsed?.transactions)) return json({ error: "Kết quả AI sai định dạng" }, 502);
    return json({ transactions: parsed.transactions, model: res.model });
  } catch (err) {
    return apiError(err);
  }
});

function apiError(err: unknown) {
  if (err instanceof Anthropic.RateLimitError) return json({ error: "Đang quá tải, thử lại sau ít phút" }, 429);
  if (err instanceof Anthropic.AuthenticationError) return json({ error: "Sai ANTHROPIC_API_KEY trong secret" }, 500);
  if (err instanceof Anthropic.APIError) return json({ error: `Lỗi Claude API: ${err.message}` }, 502);
  if (err instanceof SyntaxError) return json({ error: "Không đọc được kết quả AI" }, 502);
  return json({ error: "Lỗi không xác định" }, 500);
}

// Dữ liệu ngân sách là bảng số liệu tổng hợp app gửi lên (không có ảnh, không có ghi chú từng giao dịch)
async function suggestBudget(data: unknown, todayRaw?: string) {
  const text = JSON.stringify(data ?? null);
  // deno-lint-ignore no-explicit-any
  const d = data as any;
  if (!d || !Array.isArray(d.categories) || d.categories.length === 0 || text.length > MAX_BUDGET_CHARS) {
    return json({ error: "Dữ liệu ngân sách không hợp lệ" }, 400);
  }
  const today = /^\d{4}-\d{2}-\d{2}$/.test(todayRaw ?? "") ? todayRaw! : new Date().toISOString().slice(0, 10);
  const client = new Anthropic();
  try {
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 8000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: { type: "json_schema", schema: BUDGET_SCHEMA } },
      system: BUDGET_SYSTEM,
      messages: [{ role: "user", content: `Hôm nay: ${today}.\nDữ liệu (JSON, số tiền tính bằng đồng):\n${text}\n\nHãy đề xuất ngân sách cho tháng ${d.month ?? ""}.` }],
    } as never);
    // deno-lint-ignore no-explicit-any
    const res = response as any;
    if (res.stop_reason === "refusal") return json({ error: "AI từ chối yêu cầu này" }, 422);
    // deno-lint-ignore no-explicit-any
    const out = res.content.find((b: any) => b.type === "text")?.text;
    if (!out) return json({ error: "AI không trả về kết quả" }, 502);
    const parsed = JSON.parse(out);
    if (!Array.isArray(parsed?.lines)) return json({ error: "Kết quả AI sai định dạng" }, 502);
    return json({ budget: parsed, model: res.model });
  } catch (err) {
    return apiError(err);
  }
}
