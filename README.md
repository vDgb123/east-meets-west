# EAST MEETS WEST — Cờ Vua vs Cờ Tướng 3D (8×8 Hybrid)

Tựa game chiến thuật 3D WebGL kết hợp **Cờ Vua (FIDE)** và **Cờ Tướng (Xiangqi)** trên bàn cờ cẩm thạch **8×8 Hybrid**, giao diện **Liquid Glass**, chạy hoàn toàn tĩnh (Zero Build / Static Hosting ready cho GitHub Pages).

## Tính năng nổi bật
- **Rules Engine thuần JS tách biệt (`src/engine/`)**: Đầy đủ luật Cờ Vua (Nhập thành gần/xa, Bắt tốt qua đường En Passant, Phong cấp) & Cờ Tướng (Cung Tướng 3×3, Sông Sở Hà – Hán Giới, Cản chân Mã, Cản mắt Tượng & không qua sông, Pháo nhảy 1 ngòi ăn quân, Tốt qua sông đi ngang), kèm **Lộ Mặt Tướng (Flying General)**, lặp lại 3 lần và luật 50 nước.
- **Hệ thống Preview thông minh**: Đĩa Ngọc Bích xoay cho ô đi thường, vòng ngắm Đỏ Hổ Phách khi ăn quân, bóng mờ 3D Ghost Piece + đường quỹ đạo thẳng/Parabol khi rê chuột, dấu `✕` đỏ cam kèm tooltip khi bị cản chân Mã / cản mắt Tượng, viền Vàng Hổ Phách quanh Ngòi Pháo, phát sáng Cung & Sông, và Radar cảnh báo ô nguy hiểm.
- **Đồ họa 3D & VFX**: Three.js PBR + Studio HDRI + 6 model Staunton CC0 + quân Cờ Tướng khắc thư pháp Hán 1024×1024 + Bump/Roughness Map + hệ thống hạt InstancedMesh (pháo bắn vòng cung, sóng xung kích, cột sáng phong cấp, slow-motion chiếu hết).
- **3 Chế độ chơi**: Đấu với AI Bot 3 cấp độ trên Web Worker (Minimax + Alpha-Beta + Quiescence + PST riêng 2 phe), 2 Người cùng máy (Pass & Play), và **Online 1v1 P2P** (tạo phòng + copy link `?room=XXXX`, ghép trận nhanh, danh sách phòng công khai, phòng chờ staging, đồng bộ đồng hồ, cầu hòa, xin đi lại, chat + emoji, tái đấu/đổi phe).

## Chạy cục bộ
```bash
npx serve .
# hoặc
python -m http.server 8080
```

## Deploy lên GitHub Pages
1. Push thư mục này lên repository GitHub nhánh `main`.
2. Vào **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Workflow `.github/workflows/deploy.yml` sẽ tự động deploy game lên `https://<username>.github.io/<repo>/`.
