// Vy Wallet — cấu hình.
// Để trống SUPABASE_URL / SUPABASE_ANON_KEY thì app chạy ở "chế độ thử": dữ liệu chỉ lưu trong trình duyệt này.
// Anon key là khóa công khai (an toàn khi để trong code nhờ Row Level Security). KHÔNG dán service_role key hay Claude API key vào đây.
window.VY_CONFIG = {
  SUPABASE_URL: 'https://olivecizbbkqcczmdkio.supabase.co',
  SUPABASE_ANON_KEY: 'sb_publishable_hOT0Gt4bfvF_n3-bWVAQtg_2HpllBtB',
  // Bật (true) khi đã có Claude API key trong Supabase secret ANTHROPIC_API_KEY: hiện các nút Đọc ảnh và AI đề xuất
  AI_ENABLED: false,
  SAVINGS_TARGET: 0.2, // mục tiêu tỷ lệ tiết kiệm mỗi tháng (20%)
  // Icon mèo ở banner chào và trang đăng nhập (để trống '' nếu không muốn hiện)
  HERO_KITTY: '≽^• ˕ • ྀི≼',
  USER_NAME: 'Vy',
};
