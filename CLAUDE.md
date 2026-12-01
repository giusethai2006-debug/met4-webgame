# MET-4 — Web Game thẻ bài Chuyển hóa Tế bào

Game thẻ bài giáo dục y sinh: mỗi người chơi điều khiển 1 **Chủng Tế Bào**, dùng thẻ Cơ chất/Enzyme để dựng Khiên và sinh AP, ném Độc tố vào đối thủ, đồng thời chống chọi các **Boss Thảm họa** (bệnh chuyển hóa).

## Kiến trúc web (đại tu 3 chặng đã xong + gói nâng cấp: sửa kẹt bỏ bài, Sảnh Phòng Thí Nghiệm Động, Hologram 3D, âm thanh)

| File | Vai trò |
|---|---|
| `index.html` + `css/lobby.css` + `js/lobby.js` | Sảnh chờ kiểu H5: sân khấu cố định 1600×900, JS co giãn `--s` cho khít 1 màn hình ngang. Hash `#adventure`/`#deck`/`#shop`/`#lab`/`#codex`/`#pvp`/`#arena-pvp` mở thẳng màn hình |
| `js/store.js` | `window.MET4Store` — tiến độ trong `localStorage` key `met4.profile.v1` (v2): tên, cấp, EXP, ATP, NAD+, nhân vật, điểm danh, `owned {mã: số lá}`, `deck {mã: số lá}` (15–30, không thẻ Tím), `stations` đã mở, `cleared` đã thắng, `lab` (quiz theo ngày, puzzle đã giải, `ctump` câu đề thi đã đúng, `mockDay`), `tutorial` (cờ Hướng dẫn Tân thủ). Phát `met4:change` |
| `js/content.js` | `window.MET4Content` — dùng chung Sảnh + trận: `STATIONS` (9 Trạm: AI, Boss, chu kỳ, Luật Trạm, thưởng), `VIP`, `TOPUP`, `PACKS`, `FIRST_GIFT`, `FRAMES`, `GACHA`, `priceOf` (giá Tiệm), `MED` (cơ chế y khoa từng thẻ), `QUIZ` (20 câu), `PUZZLES` (3 thế cờ) |
| `js/ui.js` | `window.MET4UI` — modal, toast, màn hình toàn trang (`openScreen`), `cardImg` (fallback mặt lưng), `openCard` (phóng to thẻ) |
| `js/scr-*.js` | 8 màn hình: `deck` (Deck Builder), `shop`, `lab` (Trắc nghiệm + Giải Thế Cờ), `codex` (Thám hiểm), `adventure` (Bản đồ 9 Trạm), `gacha` (Kho Sinh Phẩm), `arena` (Đấu trường Leo Rank), `quests` (Nhiệm vụ & Thành tựu) — đăng ký vào `window.MET4Screens`. Hash `#arena`, `#quests` cũng mở thẳng |
| `battle.html` + `css/battle.css` + `js/battle-engine.js` + `js/battle-ui.js` | **Chiến đấu PvPvE (Chặng 3)**: Người chơi (nửa dưới) vs AI Duelist (nửa trên), luật đối xứng. Thắng/thua duy nhất: bên nào về 0 HP trước. `?station=N` đọc `met4.battle.config` `{station, cell, deck}`; `?mode=arena&diff=easy|normal|hard` = Đấu trường Leo Rank; `?free=1` = Đấu tự do (không còn nút ở Sảnh, giữ để thử). Boss Môi trường (Boss của Trạm; Trạm 4 xoay vòng) giáng đòn cuối Lượt 4, 8, 12… lên cả hai bên: Enzyme khắc chế trên tay → hóa giải; Khiên đỡ từng điểm; còn lại mất HP + bị gắn trạng thái Tím. Kết quả ghi `met4.battle.last` rồi về `index.html#adventure` |
| `js/audio.js` | `window.MET4Audio` — nhạc nền + SFX dùng chung. `init(track,{slot})`, `play('lobby'|'battle'|'victory')`, `sfx(...)`, `setTension(bool)` (pha Boss / HP thấp), `setCritical(bool)` (nhịp tim lặp), `status`. Synth: Sảnh Cyberpunk 105 BPM, Trận Anime Rê thứ 140 BPM (căng 148), Chiến thắng kèn synth. SFX: `click summon hit shield shatter counter boss warn heartbeat lose chest flip rare celebrate vipup`. Ưu tiên `audio/bgm_*.mp3`, thiếu thì synth Web Audio. Âm lượng mặc định 0.8 (`v:2` nâng hồ sơ cũ còn 0.5 một lần); chuỗi tổng: highpass 55 Hz → nén → bù gain ×1.9 → limiter → soft-clip tanh (không rè loa điện thoại); bus nhạc 0.95 / SFX 0.8. MP3 phát qua thẻ audio (không qua đồ thị, vì `file://` làm MediaElementSource câm). Mở khóa ở cú click đầu; Bật/Tắt + âm lượng lưu `met4.audio` |
| `js/tutorial.js` + `css/tutorial.css` | `window.MET4Tutorial.run({steps, finishLabel})` → Promise<boolean> (true = xong, false = Bỏ qua). Lớp phủ tối + mặt nạ SVG nhiều lỗ sáng (`step.sel` chuỗi/mảng selector), khung thoại Đặc vụ Tế bào Gan (`images/avatar_gan.png`, fallback `cell_gan.jpg`), Enter/→ tiếp, ← lùi, Esc bỏ qua. Dùng chung Sảnh (`lobbySteps` trong `lobby.js`, 5 bước, xong lần đầu +150 ATP qua `S.claimTutorialGift()`) và Bàn đấu (`battleSteps` trong `battle-ui.js`, 4 bước, tự chạy sau `B.start()` ở trận đầu). Nút `#btn-help` "?" ở cả hai trang. Cờ lưu trong `profile.tutorial {tutorialLobbyDone, tutorialBattleDone, lobbyGift}` |
| `scripts/import_exams.py` (+ `.ps1` cùng thuật toán khi máy không có Python) | Nhập `raw_exams/*.docx` (Tổng hợp đề thi cuối kỳ Hóa sinh CTUMP) → `data/ctump_quiz.json` + `data/ctump_quiz.js` (`window.MET4_CTUMP`, để chạy được qua `file://`). In báo cáo số đề / số câu mỗi đề / câu lỗi. KHÔNG sửa tay 2 file data |
| `js/pvp.js` + `supabase/pvp_rooms.sql` | `window.MET4PvP` — Solo 1v1 Online theo Mã phòng 4 số: phòng `pvp_rooms` + kênh Realtime Broadcast/Presence đồng bộ trận kiểu lockstep. Xem mục "Solo 1v1 Online" bên dưới |
| `js/cloud.js` + `css/cloud.css` + `supabase/player_saves.sql` | `window.MET4Cloud` — Đăng nhập/Đăng ký Tên đăng nhập + Mật khẩu (Supabase Auth, thư viện `@supabase/supabase-js@2` qua CDN jsDelivr) + Cloud Save bảng `player_saves (user_id PK, save_data jsonb, updated_at)`. Xem mục "Tài khoản & Cloud Save" bên dưới |
| `js/lab-bg.js` | Nền động Sảnh (canvas `#lab-bg`): lưới phối cảnh, DNA, hạt ATP/lục giác, tia quét; ~30 fps, dừng khi ẩn tab hoặc `body.has-screen` |
| `legacy/` | Engine PvE cũ (cống nạp để thắng) — đã thay thế, giữ lại để tham khảo |
| `cards.js` | Sinh từ CSV bằng `tools/build_cards.ps1` — dùng chung cho mọi trang |

- Engine (`battle-engine.js`): một "Lượt" = lượt Bạn + lượt AI; đồng hồ `G.clock` 4→3→2→1 rồi Boss. `EFFECTS[mã]` định nghĩa `need/play/ai` cho từng thẻ (thẻ Đỏ dùng chung `RED`); AI chọn hành động điểm cao nhất (`aiCandidates`). Thẻ Tím không vào bộ bài, chỉ xuất hiện như trạng thái do Boss gắn. Bộ bài AI theo Tế bào: `AI_DECKS`. Sát thương Boss: `BOSS_RULE[mã].dmg` + 2 mỗi lần giáng tiếp theo.
- Đánh bài: engine gọi `H.flash` (chiếu 3D Hologram ~0,65 s) → áp hiệu ứng → `H.flashEnd` (giữ 0,3 s rồi tan). Màu hiệu ứng theo `Hệ Màu` (Xanh/Vàng/Đỏ/Tím). `url()` ảnh phải gắn inline trên phần tử, KHÔNG qua biến CSS (bị phân giải theo đường dẫn file CSS).
- **Game feel (Lượt 2):** engine gọi `H.fx(key, text, kind, zone)` (zone `'cell'` = vùng HP, `'sh'` = hàng Khiên; kind `dmg|heal|ap|block|counter|pierce|break` → UI tự phát SFX) — số bay nằm ở lớp `#fx-layer` nên không bị `render()` xóa. `H.shake('tiny'|'light'|'boss')` (rung bằng thuộc tính CSS `translate`, không đụng `transform` scale của sân khấu) + chớp `#hit-flash`. `H.bossWarn(boss, rule)` khi đầu lượt người chơi `G.clock === 1` → dải `#boss-warn`. HP ≤ 30% → `body.critical` (viền `.crit-vignette` đập nhịp tim) + `setCritical`. Huy hiệu `.kc-badge` "KHẮC CHẾ BOSS" trên lá trong `BOSS_RULE[G.boss()].counters` (Boss sắp ra, theo vòng xoay). Nút `#btn-speed` 1x/2x lưu `met4.battle.speed`: chia thời gian `sleepFx` và tăng `playbackRate` hoạt ảnh Hologram.
- Modal trận đấu (`battle-ui.js` `openModal`): mỗi lần mở bọc nội dung trong phần tử mới để listener cũ không bắt nhầm click (nguyên nhân lỗi đứng màn khi bỏ bài đầy tay). Modal bị thay/đóng mà chưa trả lời → Promise trả `null`; engine tự bỏ lá kém giá trị nhất để luồng lượt luôn chạy tiếp.
- **Đọc lá bài (phản hồi người chơi):** lá trên tay có dải tên `.hc-name` chữ đậm, chip `.hc-atk` (sát thương thẻ Đỏ), nút kính lúp `.hc-zoom[data-detail]`; lá trên sân có `.mini-name`. Lá trong tay KHÔNG chồng mép (để kính lúp bấm được). `@media (hover:none) and (pointer:coarse)` phóng chữ thêm. Khung chi tiết cỡ lớn `openDetail(key)` (modal `.card-detail`, key giống `data-zoom`) mở bằng: bấm giữ 450 ms, kính lúp, nút "Chi tiết" trong popover, chuột phải, phím I — chỉ xem, đánh bài phải bấm nút riêng; không mở đè lên hộp thoại đang chờ của engine.
- Sảnh: cụm chức năng là các mô-đun `.mod` (DECK.SYS, BIO-SHOP, ARENA, GACHA.BOX, GUILD.NET, SKIN.LAB) trong `.lab`; id `#hex-deck-sub`, `#hex-arena`, `#arena-lock`, `#arena-code` được `lobby.js` cập nhật.
- **Kinh tế (Lượt 1):** `js/pay.js` (`window.MET4Pay`: `openTopup`, `openFirstGift`, `openVip`, `checkout`) — THANH TOÁN GIẢ LẬP, không gọi cổng thanh toán nào; QR chỉ là hình minh họa. Logic cộng vật phẩm ở `MET4Store.purchase(id)` / `claimFirstGift()`; dữ liệu `profile.pay {vnd, firstPaid, firstClaimed, tiers[], packs[], monthUntil}`. Điểm VIP = `pay.vnd / 1000`; bảng `MET4Content.VIP` (20/50/150/300/500). Quyền lợi đọc qua `S.vipLevel()`, `S.shopDiscount()`, `S.battleBonus()`, `S.cellUnlocked()` (Ung thư cần VIP 3 hoặc Demo), `S.trialMax()`, `S.pityMax()`. Khung avatar `profile.frames/frame` (`default|gold|neon`), danh hiệu `profile.titles/title`.
- **Gacha** `js/scr-gacha.js` (màn `gacha`, mô-đun Hộp ma thuật): `S.openBox('trial'|'basic'|'mutant')`; cấu hình `MET4Content.GACHA`; `profile.gacha {trialDay, trialUsed, pity, tickets}`. Thẻ vượt `Số Lượng Trong Bộ` CSV → quy đổi ATP (thẻ cực hiếm: 15 NAD+).
- **Đấu trường Leo Rank (Đợt 1)** — cấu hình `MET4Content.ARENA` (`RANKS` 5 bậc + NAD+ thăng hạng lần đầu, `DIFF` easy/normal/hard: hp, `skill`, ap, drawEven, pts/atp/exp/nad; `lossPts`, `streakAt/streakAtp/streakPts`, `freeRefresh/refreshCost`, `AGENTS`, `BOARD` giả lập). Mở khóa `S.arenaUnlocked()`: Cấp 3 HOẶC đã thắng Trạm 2 HOẶC Demo. Dữ liệu `profile.arena {pts, streak, best, wins, losses, ranks[], opps[3], refreshDay, refreshUsed, pending}`. Lobby → `SCR.arena()` (scr-arena.js) → `battle.html?mode=arena&diff=…`; battle-ui đọc đối thủ từ `S.arenaOpps()` (không tin URL ngoài độ khó), truyền `rules {aiHp, aiAp, aiDrawEven}` + `aiSkill` (engine `aiTurn`: xác suất 1−skill chọn ngẫu nhiên / dừng sớm). Kết thúc: `S.arenaResult(win, diff)` tính điểm, chuỗi, thưởng (đã gồm VIP), thăng hạng, làm mới đối thủ; "Rời trận" giữa chừng cũng tính thua. Kết quả về `index.html#arena`; `pending` = thông báo chúc mừng thăng hạng hiện 1 lần ở màn Đấu trường.
- **Nhiệm vụ & Thành tựu (Đợt 1)** — `MET4Content.QUESTS` (5 nhiệm vụ/ngày), `QUEST_MILESTONES` (3/5 → +20 NAD+, 5/5 → +1 Vé), `ACHIEVEMENTS` (stat `wins|streak|ctump|cards|station9`, mỗi mốc mở 1 Danh hiệu). Dữ liệu `profile.quests {day, prog{adv,arena,ctump,box}, claimed[], miles[]}` (tự reset khi `day` ≠ hôm nay — `questRoll`), `profile.ach[]`, `profile.stats.wins` (mọi chế độ). Bộ đếm tự cộng trong store: `winStation` (adv), `arenaResult` (arena), `ctumpGrant` (ctump, mọi câu đúng), `openBox` (box); Điểm danh suy ra từ `checkin.last`. Đấu tự do thắng gọi `S.recordWin()`. Mô-đun `.mod-quest` (#mod-quest, #quest-dot, #quest-sub) nằm cạnh Đấu trường (đã thu hẹp còn 420px).
- **Bệnh Gout Cấp (M4-51)** là ngoại lệ duy nhất của thẻ Tím được lắp vào bộ (`PLAYABLE_PURPLE` trong store): trong trận là thẻ tấn công gắn trạng thái lên đối thủ (đánh thẻ Vàng tốn AP → −1 HP; gỡ 4 AP hoặc Allopurinol). Allopurinol úp Bẫy `xo` chặn Acid Uric/Gout; HGPRT Bẫy `uric` chỉ chặn Acid Uric.
- **9 Trạm** (`MET4Content.STATIONS`): `bosses` (danh sách luân phiên hoặc `'random'`), `bossEvery`, `rules {aiHp, aiHpBonus, aiAp, toxBonus, redBonus, aiDrawEven, bossDmg}` + `ruleText` (hiển thị). Engine đọc qua `rule(k)`; luật áp dụng cho cả hai bên.
- **Tiệm bài:** `priceOf(c)` trả `{tier, group, opts:[{cur, price}]}`; giá hiển thị qua `S.discounted()`. Thẻ Đỏ bán tới khi đủ số lượng CSV.
- Thưởng Trạm: ATP + EXP mỗi lần thắng (+10% ATP VIP 1, +20% EXP VIP 3, +20% EXP Thẻ Tháng); NAD+ và thẻ chỉ ở lần thắng đầu (`MET4Store.winStation` trả về `first`).
- Quiz Thẻ bài (`C.QUIZ`): 1 lượt có thưởng mỗi ngày (50 ATP + 20 EXP/câu đúng), sau đó là luyện tập. Puzzle: thưởng 150 ATP + thẻ liên quan ở lần giải đầu.
- **Đề thi CTUMP** (`scr-lab.js`, tab Trắc nghiệm có 3 chế độ: Luyện theo Đề / Thi thử Tổng hợp / Quiz Thẻ bài). Banner nguồn `src-banner` ở đầu mục + `srcLine()` trong lúc làm và ở kết quả — bắt buộc giữ ghi nguồn. Luyện theo Đề: đợt 15 câu hoặc trọn bộ, chấm ngay, giữ thứ tự A–D gốc. Thi thử: 20 câu/10' hoặc 60 câu/30', rút ngẫu nhiên không trùng nội dung, nộp mới chấm, hết giờ tự nộp. Tiến độ `profile.lab.ctump` (id câu đã đúng; làm đúng 1 câu thì các câu trùng nội dung ở đề khác — `q.ids` — cũng được đánh dấu), `profile.lab.mockDay`. Thưởng ở `S.CTUMP_REWARD`: đúng lần đầu +40 ATP +15 EXP, câu đã thuộc +10 ATP; thi thử ≥80% +20 NAD+, ≥95% thêm 1 Vé Hộp Đột Biến (1 lần/ngày, `S.ctumpMockReward`).
- Cấu trúc file đề thực tế: **6 đề × 70 câu** (không phải 60), bảng đáp án 14×5 dưới mỗi đề; câu đầu mỗi trang bị bộ chuyển PDF→Word đẩy vào header chẵn/lẻ (script ghép lại theo số câu). Đề 5 (Mã 231) không có bảng đáp án → chỉ giữ 35 câu suy được đáp án từ câu trùng ở đề khác (`answerFrom`). Đề 2 Câu 20 và Đề 4 Câu 53 bị mất phương án trong file gốc → bị loại. Tổng 383 câu hợp lệ.

- **Đợt 2 · 3 ô Bộ bài:** `profile.decks [{name, cards}] ×3` + `profile.deckSlot`; `profile.deck` luôn là **bí danh cùng object** với `decks[deckSlot].cards` (mọi code cũ dùng `deck` vẫn chạy) — muốn thay cả bộ phải qua `setActiveDeck()` trong store, KHÔNG gán `profile.deck = {...}`. API: `deckSlots()`, `setDeckSlot(i)`, `renameDeck(i, tên)`, `slotCodes(i)`, `deckReport(i, bosses)` (tỷ lệ Xanh/Vàng/Đỏ + cảnh báo: Khiên < 30%, Vàng < 15%, không/quá nhiều Đỏ, thiếu lá khắc chế Boss theo `MET4Content.BOSS_COUNTERS` — engine `BOSS_RULE.counters` cũng đọc từ đây). Hồ sơ cũ chỉ có `deck` → ô 1 giữ bộ cũ. Bộ chọn nhanh dùng chung: `MET4UI.deckPickerHTML(bosses)` + `bindDeckPicker(root, onChange)` (Phiêu lưu, Đấu trường).
- **Cài đặt & Sao lưu** (`⚙` trong `.sysbar`): `S.exportSave()` → `MET4SAVE.` + Base64(JSON `{app:'MET-4', v, at, data:{khóa met4.*}}`), bỏ khóa tạm `met4.battle.last/config/pvp`; `S.parseSave(code)` chỉ kiểm tra; `S.importSave(code)` xóa khóa `met4.*` cũ, ghi mới (hồ sơ qua `sanitize`) rồi người gọi tải lại trang. Đặt lại: nút 2 lần + hộp thoại gõ "XÓA".
- **Bố cục góc trên phải Sảnh:** `.hud-r` = 1 dải flex `[.sysbar (âm thanh · ⛶ · ⚙ · ?) | .wallet]`; `.utils` dưới ví chỉ còn Điểm danh. Không đặt thêm nút tuyệt đối vào hàng này — thêm vào `.sysbar`. Thẻ meta viewport có `minimum-scale=1` (bắt buộc: thiếu nó, Chrome/tablet tự zoom-out vì sân khấu 1600px tràn trước khi JS co giãn → `--s` sai, mép bị cắt) + `maximum-scale=3, user-scalable=yes` (người chơi được pinch-zoom). Hàm co giãn (`fitStage` / `fit`) bỏ qua khi `visualViewport.scale > 1.01` để iOS không co sân khấu lại lúc đang zoom.
- **Đấu 2 Người cùng máy** (`battle.html?mode=pvp2p`): tab trong màn Đấu trường (`SCR.arena({tab:'pvp'})`; khi Đấu trường còn khóa: `SCR.pvp()`, hash `#pvp` / `#arena-pvp`). Cấu hình `met4.battle.pvp {p1:{name, cell, slot}, p2:{name, cell, deck:'std'|0|1|2}}` — `'std'` = `AI_DECKS[cell]`. Engine `G.pvp`: không AI; bên đang đi luôn được **hoán vào `G.p`** (`seatActive`) sau `H.passDevice(s, o)` (màn che `#pass-cover`, nền đặc + `body.passing` ẩn `.stage`); thứ tự lượt cố định qua `G.first/G.second`; `isAI(s)` thay cho `s === G.a`. Kết quả `H.end({pvp, winner 0|1|2, sides})`, không thưởng, không Rank.
- Đòn Boss đánh **cả hai bên rồi mới** xét thắng/thua (`G.bossing` hoãn `checkEnd` trong `loseHP`); cùng gục → bên còn HP cao hơn (âm ít hơn) thắng, bằng nhau = thua (vs AI) / hòa (PvP).
- **Tài khoản & Cloud Save** (`js/cloud.js`, `<script data-role="lobby|battle">`): tên đăng nhập `^[A-Za-z0-9_]{3,20}$` → `trim().toLowerCase()` + `@met4.app` làm email Supabase (giao diện chỉ hiện phần trước `@`); mật khẩu ≥ 6. Supabase **phải tắt Confirm email**. `save_data` = `MET4Store.snapshot()` (cùng định dạng gói Mã Lưu: mọi khóa `met4.*` trừ dữ liệu tạm và `met4.cloud.*`); tải về qua `S.importPack()`. Cờ cục bộ không đồng bộ: `met4.cloud.meta {owner, syncedAt, hash}`, `met4.cloud.guest`. Lưu: `met4:change` → debounce 2,5 s; ép lưu `MET4Cloud.flush(ms)` khi kết thúc trận (`battle-ui` `cloudSave()`) và trước khi rời trang trận (`leave()`). Sảnh khởi động (`adopt`): máy chưa thuộc tài khoản → đám mây có dữ liệu thì tải về + reload, chưa có thì đẩy dữ liệu Khách lên; máy đã thuộc tài khoản → `updated_at` đám mây ≠ `syncedAt` thì tải về (đám mây thắng), hash khác thì đẩy lên. Trang trận chỉ đẩy, không tải. Đăng xuất: ép lưu (thất bại → hỏi "vẫn đăng xuất") → `signOut` → xóa mọi khóa `met4.*` + `sb-*` → `index.html` (màn đăng nhập). `lobby.js` chờ `MET4Cloud.ready` rồi mới mở hash / Hướng dẫn. Chip `#pf-acct` trên thẻ Hồ sơ; mục Tài khoản trong Cài đặt. Thiếu thư viện (mất mạng) → chơi Khách ngoại tuyến.
- **Solo 1v1 Online (PvP theo Mã phòng 4 số)** — `js/pvp.js` (`window.MET4PvP`, dùng client Supabase qua `MET4Cloud.client()` / `userId()`) + bảng `pvp_rooms` (`supabase/pvp_rooms.sql`: unique index mã khi `waiting|playing`, RLS, `pvp_cleanup()`, bật Realtime). Sảnh: tab "Solo 1v1 Online" trong `SCR.arena` (3 tab: Leo Rank / Online / Cùng máy) và `SCR.pvp({tab})` khi Đấu trường khóa; hash `#arena-online`/`#online`. Khách (chưa đăng nhập) → nhắc + nút `openAuth({mode:'upgrade'})`. Tạo phòng → khung chờ (mã lớn, Sao chép, Hủy = `cancelRoom`; đóng khung cũng hủy) → `watchRoom` (postgres_changes + hỏi lại 3 s) thấy `guest_id` → `battle.html?mode=pvp&room=MÃ&role=host`. `joinRoom`: update có điều kiện `status='waiting' and guest_id is null` (chống 2 người vào cùng lúc). Meta phòng = `MET4PvP.myMeta()` `{nick, cell, level, deck:[mã], seed (chủ phòng)}`.
  - **Đồng bộ kiểu lockstep**: cả hai máy chạy cùng engine với hạt giống chung (`host_meta.seed` → `rnd` mulberry32 trong engine; `uidSeq` reset = 1; dựng bên chủ phòng trước). Chỉ gửi hành động qua Broadcast kênh `met4-pvp-<mã>`: `play{uid} fee{uid} active end{fp,auto} choose{v} cards{uids} surrender`, đánh số `seq` (thiếu → `RESEND`; nối lại kênh → xin gửi lại). Engine `G.online`: `G.p` luôn là máy này, `G.a.remote`; `ask()`/bỏ bài đầy tay của bên đối thủ đọc `G.net.recv()`, của mình thì `G.net.send()`. `end.fp` = `B.fingerprint()` để phát hiện lệch. **Mọi thứ tốn ngẫu nhiên trong luật phải dùng `rnd()` và chạy theo thứ tự cố định** (Boss đánh `[G.first, G.second]`, Boss kế bốc ngay sau đòn) — nếu không hai máy lệch nhau.
  - `battle-ui`: hàng đợi `enqueue` tuần tự cho hành động của cả hai bên (mở sau `B.start`); `doPlay/doFee/doActive/doEnd` gửi rồi mới chạy. Bắt tay: Presence thấy đối thủ → chủ phòng gửi `MATCH_READY` (lặp 1,5 s) → khách `ACK` → cả hai `B.start`. Đồng hồ `PVP_ONLINE.turnSec` (45 s, `H.turnStart`, `online.turnOf`): hết giờ → `dismissModal` + tự kết thúc lượt; bên chờ quá giờ gửi `NUDGE` (tab nền bị hãm đồng hồ), quá 60 s nữa → xử thắng. Presence vắng > `leaveSec` (10 s) → thắng; Đầu hàng → `surrender`. `#wait-lock` khóa tay bài + "Đang chờ lượt của …", `#net-bar` báo mất kết nối. Kết thúc: `finishRoom` (chỉ lần ghi đầu có hiệu lực, đọc lại làm kết quả chính thức) → `S.pvpOnlineResult(roomId, outcome, {noReward})` (thưởng `PVP_ONLINE.win/lose/draw` + VIP, tối đa `dailyCap` trận/ngày, mỗi phòng 1 lần; đầu hàng không thưởng; `profile.pvpOnline {wins, losses, draws, rooms[], day, rewarded}`) → `cloudSave` → nút về Sảnh. Tải lại trang giữa trận (`sessionStorage met4.pvp.entered`) = thua.
- Avatar nhân vật: `images/avatar_<slug>.png` (nền trong suốt, tách từ `avatar_*.png.jpeg` bằng `tools/remove_white_bg.py` hoặc bản `.ps1` khi máy không có Python). Thiếu PNG → tự fallback `images/cell_<slug>.jpg`.
- Demo Giám khảo (ẩn): bấm 5 lần trong 2,5 giây vào huy hiệu Cấp. Bật: sao lưu hồ sơ vào `met4.profile.v1.preDemo`; tắt: khôi phục (giữ tên + nhân vật).
- Bộ khởi đầu 18 lá: xem `STARTER` trong `js/store.js`.

## Nguồn dữ liệu

| File | Nội dung |
|---|---|
| `Data_Export_CSV.csv` | 51 thẻ bài chính `M4-01` → `M4-51` (UTF-8, có dấu phẩy trong ô được bọc `"..."`) |
| `Cell_Cards.csv.csv` | 4 thẻ Chủng Tế Bào `M4-TB01` → `M4-TB04`. **Lưu ý: tên file thực tế có đuôi lặp `.csv.csv`** |
| `images/` | Ảnh thẻ, đã đổi tên khớp cột `Tên File Ảnh`. Log đổi tên: `images/_rename_log.csv` |
| `check_cards.html` | Trang lưới để kiểm tra ảnh bằng mắt |

**CSV là nguồn chuẩn cho luật/thông số.** Chữ in trên ảnh có thể là bản cũ (xem mục "Lệch giữa ảnh và CSV").

Cột quan trọng của `Data_Export_CSV.csv`: `Mã Thẻ`, `Tên Thẻ / Phân tử (Màu sắc)`, `Chức Năng Trong Game`, `Nhãn Ribbon`, `AP` (chi phí đánh), `Phí Gỡ (AP)`, `Phân Hệ` (Glucid/Lipid/Protid/DNA/Hormone/Độc tố/Boss), `Hệ Màu`, `Phe` (Người chơi/Boss), `Tên File Ảnh`, `Thông Số Hiệu Ứng`, `Số Lượng Trong Bộ`.

## Ảnh thẻ — quy ước tên & đuôi file

- **Tất cả ảnh đều là `.jpg`** (không có `.png`). Code gọi đúng `images/<Tên File Ảnh>`.
- Mặt lưng: `images/card_back.jpg`.
- Thẻ chính: `card_*.jpg`; Chủng Tế Bào: `cell_*.jpg`.
- **Chưa có ảnh** (code cần fallback, ví dụ hiển thị khung chữ + `card_back.jpg`):
  - `M4-10` HMG-CoA Reductase → `card_hmg_coa_reductase.jpg`
  - `M4-31` Adenosin deaminase (ADA) → `card_ada.jpg`
- Ảnh `extra_*.jpg` = thẻ có ảnh nhưng **không có trong CSV** (bản thiết kế cũ hoặc thẻ chưa nhập dữ liệu): `extra_axit_amin`, `extra_nucleotide`, `extra_pentose_1_phosphate`, `extra_triglyceride`, `extra_nuoc`, `extra_protease`, `extra_lipase`, `extra_dpd_enzyme`, `extra_allopurinol`, `extra_axit_lactic`, `extra_goc_tu_do`, `extra_boss_con_bao_oxy_hoa`, `extra_boss_gan_nhiem_mo`, `extra_boss_hc_chuyen_hoa`, và bản cũ `extra_axit_beo_v1`, `extra_acid_uric_v1`, `extra_amoniac_v1`, `extra_the_ketone_v1`.

## Luật chơi cốt lõi

### Tài nguyên
- **HP** — sinh mệnh. Về 0 là bị loại. HP gốc tùy Chủng Tế Bào (18–22). Một số thẻ hồi HP (+1: Chu trình Ure, Insulin) hoặc tự trừ HP (Cortisol, Thể Ketone).
- **AP (Action Point)** — điểm hành động mỗi lượt. Mỗi thẻ có chi phí `AP` để đánh (0–3). AP khởi đầu 3–4, **AP tối đa 10**. Nhiều thẻ sinh AP tức thời (đốt Khiên, bỏ thẻ) hoặc giảm Max AP (PFK-1, Mảng xơ vữa LDL).
- **Khiên (Lớp Khiên)** — đặt thẻ Xanh lá vào các ô phân hệ trên Dashboard (Glucid, Lipid, DNA; Protid). Mỗi Khiên có **độ bền** = số đòn tấn công Đỏ chặn được trước khi vỡ. Khiên cơ bản độ bền 1; Glycogen / Squalene (Cholesterol) = Siêu Khiên độ bền 3; HMG-CoA Reductase, Fatty Acid Synthase → độ bền 2. Khiên có thể bị "đốt" để đổi AP.
- **Phí Gỡ (AP)** — số AP nạn nhân phải trả để gỡ một thẻ trạng thái/Boss đang gắn trên bảng mình (VD Malonyl-CoA 2, Thể Ketone 1, Đề kháng Insulin 2, Lesch-Nyhan 3, Thiếu Oxy 4 – cộng dồn từ nhiều người, Gout Cấp 4). Phí gỡ 0 nghĩa là phải gỡ bằng điều kiện khác (thẻ giải độc, hy sinh thẻ Vàng…).
- **Mộ Bài** — nơi chứa thẻ bị bỏ/hủy; một số thẻ thu hồi từ Mộ (HGPRT, DNA Gyrase).
- Tay bài tối đa mặc định **5 lá** (Bilirubin giảm còn 4).

### 4 hệ màu
| Màu | Vai trò | Ví dụ |
|---|---|---|
| **Xanh lá** — Cơ chất | Vật liệu: dựng Khiên, nguyên liệu cho Enzyme. Phần lớn 0 AP | Glucose, Glycogen, Axit Béo, Glutamate, α-Keto Acid (Joker), Pyruvate, Albumin, PRPP, Inosine, RNA Mồi |
| **Vàng** — Enzyme / Hormone | Hành động: biến đổi Khiên ↔ AP, rút bài, phản đòn, giải độc. Hormone (Insulin, Glucagon, Cortisol) có `Hệ Màu = Vàng (Hormone)` | Hexokinase, PFK-1, G6PD, ATP Synthase, LPL, CAT I, Chu trình Ure, AST/ALT, DNA Ligase, ADA… |
| **Đỏ** — Độc tố (Phe Boss) | Tấn công: gây sát thương HP, phá Khiên, gắn trạng thái xấu | Acid Uric (xuyên giáp), Amoniac, ROS (phá 2 Khiên), Malonyl-CoA, Bilirubin, Thể Ketone, Ion H+, Methylmalonyl-CoA, Ethanol, Mảng xơ vữa LDL |
| **Tím** — Boss Thảm họa | Thảm họa gắn lên bảng 1 người hoặc tác động toàn bàn; cần trả Phí Gỡ / điều kiện để loại bỏ | Đề kháng Insulin, Đột Biến Gen, Lesch-Nyhan, Thiếu Oxy Cục Bộ, Nhiễm toan Ceton DKA, SCID, Gout Cấp |

Các phân hệ (`Phân Hệ`): **Glucid, Lipid, Protid, DNA** (4 ô Dashboard), cộng **Hormone**, **Độc tố**, **Boss**.

### Tương tác đáng chú ý
- Chu trình Ure hóa giải toàn bộ Amoniac; G6PD tạo Khiên chống oxy hóa hóa giải 1 ROS; HGPRT chặn Acid Uric (0 AP); DNA Ligase hủy sát thương vào Lõi DNA; ADA loại vĩnh viễn 1 thẻ Tím hoặc Đỏ nhắm vào DNA/Miễn dịch.
- Phản đòn tức thời (0 AP, đánh ngoài lượt): AST/ALT (khi Khiên vỡ), DNA Ligase, HGPRT (chặn Acid Uric).
- Bảo vệ: Albumin (thẻ Xanh miễn nhiễm phá hủy/loại bỏ/đánh cắp), DNA Methylase (miễn nhiễm đánh cắp/loại bỏ), RNA Mồi (thẻ Vàng tiếp theo không bị chặn).
- Nhiễm toan Ceton DKA chỉ được đánh chồng lên nạn nhân đang dính Đề kháng Insulin; trừ 2 HP/lượt xuyên khiên.
- Gout Cấp được dập bởi thẻ "Allopurinol" (chỉ có ảnh `extra_allopurinol.jpg`, chưa có trong CSV) hoặc 4 AP. Mảng xơ vữa LDL gỡ bằng "Enzyme Lipase" (chỉ có ảnh `extra_lipase.jpg`, chưa có trong CSV).

## 4 Chủng Tế Bào (`Cell_Cards.csv.csv`)

| Mã | Tế bào | Ảnh | HP | AP đầu | AP max | Nội tại | Điểm yếu |
|---|---|---|---|---|---|---|---|
| M4-TB01 | Tế bào Gan | `cell_gan.jpg` | 20 | 3 | 10 | **Đại công xưởng**: Chu trình Ure, ADA tốn 0 AP | **Kho quá tải**: ≥3 Khiên/thẻ Lipid trên bàn → mất lượt rút bài đầu lượt |
| M4-TB02 | Tế bào Cơ xương | `cell_co_xuong.jpg` | 22 | 3 | 10 | **Năng lượng cơ**: 1 lần/lượt hủy 1 Khiên của mình → +2 AP | **Tích tụ Lactic**: đánh ≥3 thẻ/lượt → lượt sau −1 AP |
| M4-TB03 | Tế bào Thần kinh | `cell_than_kinh.jpg` | 18 | 4 | 10 | **Kẻ tham đường**: đặt Glucose làm Khiên Glucid → rút +1 lá | **Hàng rào yếu**: nhận x2 sát thương từ Amoniac/NH3 |
| M4-TB04 | Tế bào Ung thư | `cell_ung_thu.jpg` | 20 | 4 | 10 | **Xâm lấn ký sinh**: đầu lượt +1 AP và rút +1 lá | **Mất kiểm soát DNA**: không được đặt Khiên hệ DNA (Inosine, PRPP không tạo khiên) |

Logic lập trình gốc (cột `Thông Số Logic Lập Trình`):
- Gan: `AP_Cost(Chu trình Ure, ADA) = 0; Lipid_Shields >= 3 -> StartTurn_Draw = 0`
- Cơ xương: `Active_OncePerTurn: Destroy_Own_Shield(1) -> AP +2; Cards_Played_Turn >= 3 -> NextTurn_AP -1`
- Thần kinh: `OnPlay(Glucose) -> Draw +1; Incoming_Damage(Amoniac / NH3) * 2`
- Ung thư: `StartTurn -> AP +1, Draw +1; DNA_Shield_Allowed = false`

## Boss tối thượng: Hội chứng Chuyển hóa (HC Chuyển hóa)

Không có trong CSV; chỉ có ảnh `images/extra_boss_hc_chuyen_hoa.jpg` (khung Tím, "Thảm họa mạn tính"). Nội dung in trên thẻ:
- **Áp bức — Suy đa tạng:** Khóa TẤT CẢ Nội tại của 4 Chủng Tế Bào. Giới hạn AP của mọi người chơi tối đa **2 AP/lượt**.
- **Điều kiện giải cứu:** Toàn bàn phải cùng cống nạp đồng thời **2 Lá chắn (Xanh) + 2 Thẻ Enzyme (Vàng) + 2 Thẻ Độc tố (Đỏ)**.

Hai Boss toàn bàn khác cũng chỉ có ảnh (cùng format "Áp bức / Điều kiện giải cứu"):
- **Cơn bão Oxy hóa** (`extra_boss_con_bao_oxy_hoa.jpg`): phá toàn bộ Lá chắn DNA, cấm đặt khiên DNA mới, cuối mỗi lượt mọi người −1 HP. Giải: toàn bàn nộp 4 thẻ Nước.
- **Gan nhiễm mỡ không do rượu** (`extra_boss_gan_nhiem_mo.jpg`): khóa hệ Lipid (cấm đặt khiên Axit Béo/Triglyceride), mỗi người −1 AP đầu lượt. Giải: nộp 3 Enzyme Lipase HOẶC 4 AP tổng.

## Lệch giữa ảnh và CSV (cần thiết kế lại ảnh hoặc chốt số liệu)

- Tế bào: HP/AP in trên ảnh khác CSV — Cơ xương ảnh 25 HP/2 AP (CSV 22/3); Thần kinh ảnh 15/4 (CSV 18/4); Ung thư ảnh 30/3 (CSV 20/4); chữ Nội tại/Điểm yếu cũng là bản cũ. Gan khớp.
- `card_insulin.jpg`, `card_cortisol.jpg`: phần hiệu ứng in nhầm chữ của Glucagon.
- AP trên ảnh ≠ CSV: Hexokinase (ảnh 3, CSV 0), Phospholipase / Fatty Acid Synthase / Acetyl-CoA Carboxylase (ảnh 1, CSV 2), Glucose (ảnh 1, CSV 0).
- `card_glycogen.jpg` ghi "Hệ Protid" (CSV: Glucid).
- Chữ hiệu ứng bản cũ: G6PD, Squalene Synthase, ROS, Glucose, Đề kháng Insulin.
- `card_ethanol.jpg`, `card_mang_xo_vua_ldl.jpg` dùng khung xanh dương (kiểu Hormone) dù CSV là Đỏ.
- `card_methylmalonyl_coa.jpg` dùng chung artwork với `card_ion_h.jpg`.
- `card_the_ketone.jpg` không có ô AP, ribbon "Vũ khí - Thoái hóa Lipid" (CSV: Trạng Thái - Độc Tố).
