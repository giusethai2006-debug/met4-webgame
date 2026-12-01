/* MET-4 · Nội dung game dùng chung (Sảnh + Trận đấu).
 * Trạm Phiêu lưu, bảng giá Tiệm bài, ngân hàng câu hỏi, thế cờ, giải thích cơ chế y khoa. */
(function () {
  'use strict';

  /* ---------- Phiêu lưu: 9 Trạm leo rank ----------
     bosses: danh sách Boss Môi trường xoay vòng theo thứ tự, hoặc 'random'. bossEvery: chu kỳ Boss (lượt).
     rules (áp dụng cho CẢ HAI BÊN trong battle-engine.js): aiHp (HP tuyệt đối) / aiHpBonus, aiAp (AP khởi đầu AI),
     toxBonus (+ST cho thẻ Độc bám bàn), redBonus (+ST mọi thẻ Đỏ), aiDrawEven (AI rút +1 lá lượt chẵn), bossDmg (+ST đòn Boss). */
  const STATIONS = [
    { n: 1, name: 'Phòng Lab Khởi Đầu', rank: 'Tân binh', ai: 'M4-TB01', bosses: ['B-03'], bossEvery: 4, color: '#3dffb0',
      desc: 'Bài kiểm tra đầu tiên: đối đầu bản sao AI của Tế bào Gan trong phòng thí nghiệm.',
      reward: { atp: 250, exp: 50, cardPool: 'lipid' }, rewardText: ['250 Xu ATP', '50 EXP', '1 thẻ Lipid'] },
    { n: 2, name: 'Khu Vận Động', rank: 'Chiến binh', ai: 'M4-TB02', bosses: ['B-02'], bossEvery: 4, color: '#ffb03d',
      desc: 'Cơ xương co rút liên tục — gốc tự do bùng nổ theo từng nhịp vận động.',
      reward: { atp: 350, exp: 80, nad: 20 }, rewardText: ['350 Xu ATP', '80 EXP', '20 Tinh thể NAD+'] },
    { n: 3, name: 'Trung Khu Thần Kinh', rank: 'Tinh anh', ai: 'M4-TB03', bosses: ['B-01'], bossEvery: 4, color: '#3de0ff',
      desc: 'Nơi điều khiển toàn cơ thể — và là mục tiêu của Hội chứng Chuyển hóa.',
      reward: { atp: 500, exp: 120, nad: 30 }, rewardText: ['500 Xu ATP', '120 EXP', '30 Tinh thể NAD+'] },
    { n: 4, name: 'Vùng Đột Biến', rank: 'Huyền thoại', ai: 'M4-TB04', bosses: 'random', bossEvery: 4, color: '#ff4fa3',
      desc: 'Khối u tăng sinh mất kiểm soát. Boss Thảm họa xoay vòng ngẫu nhiên mỗi trận.',
      reward: { atp: 700, exp: 200, nad: 50 }, rewardText: ['700 Xu ATP', '200 EXP', '50 Tinh thể NAD+'] },
    { n: 5, name: 'Phòng Cấp Cứu Toan Chuyển Hóa', rank: 'Bác sĩ nội trú', ai: 'M4-TB01', bosses: ['B-01'], bossEvery: 4, color: '#ff7a59',
      desc: 'Máu bệnh nhân đang toan hóa — mọi độc tố bám lâu đều nguy hiểm hơn.',
      rules: { aiHpBonus: 4, toxBonus: 1 }, ruleText: ['AI Gan +4 HP', 'Độc bám bàn +1 sát thương'],
      reward: { atp: 600, exp: 180, cardPool: 'red' }, rewardText: ['600 Xu ATP', '180 EXP', '1 thẻ Đỏ ngẫu nhiên'] },
    { n: 6, name: 'Lò Đốt Ty Thể', rank: 'Bác sĩ chuyên khoa', ai: 'M4-TB02', bosses: ['B-02'], bossEvery: 3, color: '#ffc940',
      desc: 'Ty thể hoạt động hết công suất — gốc tự do trào ra liên tục.',
      rules: { aiHpBonus: 4 }, ruleText: ['AI Cơ xương +4 HP', 'Chu kỳ Boss còn 3 lượt'],
      reward: { atp: 750, exp: 220, nad: 40 }, rewardText: ['750 Xu ATP', '220 EXP', '40 Tinh thể NAD+'] },
    { n: 7, name: 'Hàng Rào Máu Não', rank: 'Phó giáo sư', ai: 'M4-TB03', bosses: ['B-03', 'B-02'], bossEvery: 4, color: '#7fb2ff',
      desc: 'Hàng rào máu não suy yếu — độc tố nào lọt qua cũng gây tổn thương nặng.',
      rules: { aiHpBonus: 5, redBonus: 1 }, ruleText: ['AI Thần kinh +5 HP', 'Mọi thẻ Đỏ +1 sát thương', 'Boss luân phiên'],
      reward: { atp: 900, exp: 280, nad: 50 }, rewardText: ['900 Xu ATP', '280 EXP', '50 Tinh thể NAD+'] },
    { n: 8, name: 'Ổ Di Căn Tế Bào', rank: 'Giáo sư', ai: 'M4-TB04', bosses: ['B-01', 'B-02'], bossEvery: 4, color: '#c06bff',
      desc: 'Khối u đã di căn — tăng sinh không ngừng và kéo theo thảm họa toàn thân.',
      rules: { aiHpBonus: 6, aiDrawEven: 1, bossDmg: 2 }, ruleText: ['AI Ung thư +6 HP', 'AI rút +1 lá lượt chẵn', 'Đòn Boss +2 sát thương', 'Boss luân phiên'],
      reward: { atp: 1100, exp: 350, nad: 70 }, rewardText: ['1.100 Xu ATP', '350 EXP', '70 Tinh thể NAD+'] },
    { n: 9, name: 'Đỉnh Cao MET-4', rank: 'Bậc Thầy', ai: 'M4-TB04', aiName: 'Ung thư Tinh Anh', bosses: ['B-03', 'B-02', 'B-01'], bossEvery: 3, color: '#ff4fa3',
      desc: 'Thử thách cuối cùng: Tế bào Ung thư Tinh Anh giữa cơn bão của cả ba thảm họa chuyển hóa.',
      rules: { aiHp: 28, aiAp: 4 }, ruleText: ['AI Ung thư Tinh Anh 28 HP · 4 AP', 'Cả 3 Boss xoay vòng', 'Chu kỳ Boss 3 lượt'],
      reward: { atp: 1500, exp: 500, nad: 100, title: 'Bậc Thầy Hóa Sinh' }, rewardText: ['1.500 Xu ATP', '500 EXP', '100 Tinh thể NAD+', 'Danh hiệu "Bậc Thầy Hóa Sinh"'] },
  ];
  const BOSS_POOL = ['B-01', 'B-02', 'B-03'];
  /* Lá trên tay hóa giải hoàn toàn đòn Boss Môi trường (engine BOSS_RULE đọc lại từ đây; Bộ bài dùng để phân tích). */
  const BOSS_COUNTERS = {
    'B-01': ['M4-32', 'M4-52'],                   // HC Chuyển hóa: Insulin, Lipase
    'B-02': ['M4-04', 'M4-30'],                   // Cơn bão Oxy hóa: G6PD, DNA Methylase
    'B-03': ['M4-52', 'M4-09', 'M4-11', 'M4-33'], // Gan nhiễm mỡ: Lipase, LPL, CAT I, Glucagon
  };

  /* ---------- Tiệm bài: giá theo loại (trước giảm giá VIP) ----------
     Trả về { tier, group, opts:[{cur, price}] } — 1 hoặc 2 lựa chọn tiền tệ. null = không bán. */
  const SPECIAL_PRICES = { 'M4-34': 40, 'M4-32': 50, 'M4-33': 50, 'M4-53': 60, 'M4-52': 60 };
  const RED_STRONG = ['M4-37', 'M4-39'];          // Acid Uric, ROS: 350 ATP hoặc 35 NAD+
  const RED_ELITE = ['M4-51', 'M4-36'];           // Gout Cấp, Mảng xơ vữa LDL: 50 NAD+
  const RED_HEAVY = ['M4-54', 'M4-55', 'M4-56', 'M4-57', 'M4-58']; // Balance v1.1 — thẻ hạng nặng 4–6 AP: 400 ATP hoặc 40 NAD+
  function priceOf(c) {
    if (SPECIAL_PRICES[c.code]) return { tier: 'Đặc biệt', group: 'yellow', opts: [{ cur: 'nad', price: SPECIAL_PRICES[c.code] }] };
    if (RED_HEAVY.includes(c.code)) return { tier: 'Độc tố hạng nặng', group: 'red', opts: [{ cur: 'atp', price: 400 }, { cur: 'nad', price: 40 }] };
    if (c.color === 'Xanh lá') return { tier: 'Cơ chất', group: 'green', opts: [{ cur: 'atp', price: 150 }] };
    if (c.color === 'Vàng') return { tier: 'Enzyme', group: 'yellow', opts: [{ cur: 'atp', price: 250 }] };
    if (c.color === 'Vàng (Hormone)') return { tier: 'Đặc biệt', group: 'yellow', opts: [{ cur: 'nad', price: 50 }] };
    if (RED_ELITE.includes(c.code)) return { tier: 'Độc tố hiếm', group: 'red', opts: [{ cur: 'nad', price: 50 }] };
    if (RED_STRONG.includes(c.code)) return { tier: 'Độc tố mạnh', group: 'red', opts: [{ cur: 'atp', price: 350 }, { cur: 'nad', price: 35 }] };
    if (c.color === 'Đỏ') return { tier: 'Độc tố', group: 'red', opts: [{ cur: 'atp', price: 200 }] };
    return null; // Tím còn lại: không bán
  }

  /* ---------- VIP (1.000đ nạp = 1 điểm) ---------- */
  const VIP = [
    { lv: 1, pts: 20, perks: ['+10% Xu ATP sau trận'] },
    { lv: 2, pts: 50, perks: ['Giảm 10% giá Tiệm bài', '2 lượt Hộp Thử Nghiệm miễn phí/ngày'] },
    { lv: 3, pts: 150, perks: ['+20% EXP sau trận', 'Mở khóa Đặc vụ Tế bào Ung thư'] },
    { lv: 4, pts: 300, perks: ['Bảo hiểm Hộp Đột Biến giảm từ 5 xuống 4 lần'] },
    { lv: 5, pts: 500, perks: ['Giảm 20% giá Tiệm bài', 'Khung Avatar Neon Tím', 'Danh hiệu "Nhà Tài Trợ Y Sinh"'] },
  ];
  /* ---------- Nạp (thanh toán giả lập) ---------- */
  const TOPUP = [
    { id: 'nad60', vnd: 20000, nad: 60 },
    { id: 'nad160', vnd: 50000, nad: 160 },
    { id: 'nad350', vnd: 100000, nad: 350 },
    { id: 'nad750', vnd: 200000, nad: 750 },
  ];
  const PACKS = [
    { id: 'month', vnd: 49000, name: 'Thẻ Tháng Phòng Lab', icon: 'i-calendar', color: '#3dffb0', repeat: true,
      desc: ['Nhận ngay 150 Tinh thể NAD+', 'Mỗi lần Điểm danh: +30 NAD+ và +100 Xu ATP', '+20% EXP sau mỗi trận thắng', 'Hiệu lực 30 ngày (mua thêm để gia hạn)'] },
    { id: 'destroy', vnd: 69000, name: 'Gói Hủy Diệt', icon: 'i-skull', color: '#ff5d6c', cards: ['M4-37', 'M4-39', 'M4-51'],
      desc: ['3 thẻ tấn công: Acid Uric, ROS / Gốc Tự Do, Bệnh Gout Cấp'] },
    { id: 'counter', vnd: 69000, name: 'Gói Khắc Chế Boss', icon: 'i-flask', color: '#ffc940', cards: ['M4-52', 'M4-04', 'M4-53'],
      desc: ['3 thẻ khắc chế Boss: Lipase, G6PD, Allopurinol'] },
  ];
  const FIRST_GIFT = { cards: ['M4-32'], tickets: 1, atp: 500, nad: 100, frame: 'gold',
    text: ['1 thẻ Insulin', '1 Vé Hộp Đột Biến', '500 Xu ATP', '100 Tinh thể NAD+', 'Khung Avatar Bio-Gold'] };
  const FRAMES = { default: 'Mặc định', gold: 'Bio-Gold', neon: 'Neon Tím' };

  /* ---------- Gacha: Kho Sinh Phẩm ---------- */
  const GACHA = {
    basicCost: 300, mutantCost: 80, trialAtp: 150, pity: 5, pityVip4: 4,
    redBasic: ['M4-35', 'M4-38', 'M4-40', 'M4-41', 'M4-42'],
    redStrong: ['M4-37', 'M4-39', 'M4-43', 'M4-44', 'M4-36', 'M4-51', 'M4-54', 'M4-55', 'M4-56', 'M4-57', 'M4-58'],
    special: ['M4-32', 'M4-33', 'M4-34', 'M4-52', 'M4-53'],
  };

  /* ---------- Giải thích cơ chế y khoa (Thám hiểm, Phòng Lab) ---------- */
  const MED = {
    'M4-01': 'Đường phân biến 1 glucose thành 2 pyruvate, thu ròng 2 ATP và 2 NADH. Khi có oxy, pyruvate vào ty thể và tổng cộng một glucose cho khoảng 30–32 ATP. Glucose là nhiên liệu chính của não và hồng cầu.',
    'M4-02': 'Phosphoryl hóa glucose thành glucose-6-phosphat (tốn 1 ATP). G6P mang điện tích âm nên không qua được màng — glucose bị "nhốt" lại trong tế bào. Hexokinase bị chính G6P ức chế ngược; ở gan có đồng phân glucokinase hoạt động khi đường huyết cao.',
    'M4-03': 'Chuyển fructose-6-phosphat thành fructose-1,6-bisphosphat — bước cam kết và chậm nhất của đường phân. AMP và fructose-2,6-bisphosphat hoạt hóa; ATP và citrat ức chế, nên tế bào tự "phanh" đường phân khi đã dư năng lượng.',
    'M4-04': 'Enzyme mở đầu con đường pentose phosphat, tạo NADPH để giữ glutathion ở dạng khử — lá chắn chống gốc tự do. Thiếu G6PD khiến hồng cầu dễ vỡ (tan máu) khi gặp stress oxy hóa như ăn đậu fava hay dùng một số thuốc.',
    'M4-05': 'Polymer glucose phân nhánh (liên kết α-1,4 và α-1,6). Glycogen gan giữ đường huyết lúc đói; glycogen cơ chỉ dùng tại chỗ vì cơ thiếu glucose-6-phosphatase nên không trả glucose về máu.',
    'M4-06': 'Cắt liên kết α-1,4 bằng phosphat vô cơ, giải phóng glucose-1-phosphat. Được glucagon/adrenalin (qua phosphoryl hóa) và AMP hoạt hóa. Thiếu enzyme này ở cơ gây bệnh McArdle — chuột rút, mỏi cơ khi gắng sức.',
    'M4-07': 'Phức hợp V của chuỗi hô hấp. Dòng H+ chảy ngược qua kênh F0 làm quay rotor, đầu F1 ghép ADP + Pi thành ATP (thuyết hóa thẩm Mitchell). Chất tách cặp như DNP làm rò H+, năng lượng thành nhiệt thay vì ATP.',
    'M4-08': 'Triglycerid = glycerol + 3 acid béo, dự trữ trong mô mỡ. 1 gam mỡ cho khoảng 9 kcal so với 4 kcal của glucid. Acid béo là nhiên liệu chính của cơ tim và cơ xương lúc nghỉ.',
    'M4-09': 'Nằm ở nội mạc mao mạch, thủy phân triglycerid trong chylomicron và VLDL thành acid béo tự do cho mô hấp thu. Insulin tăng LPL ở mô mỡ; thiếu LPL gây tăng triglycerid máu rất nặng, dễ viêm tụy cấp.',
    'M4-11': 'Carnitine acyltransferase I gắn acid béo chuỗi dài với carnitine để vượt màng trong ty thể — bước giới hạn tốc độ của β-oxy hóa. Bị malonyl-CoA ức chế, nên tổng hợp và đốt mỡ không chạy cùng lúc.',
    'M4-12': 'Carboxyl hóa acetyl-CoA thành malonyl-CoA (cần biotin) — bước cam kết của tổng hợp acid béo. Insulin hoạt hóa; glucagon và AMPK ức chế enzyme này.',
    'M4-13': 'Ghép 2 phân tử farnesyl pyrophosphat thành squalene — bước đầu tiên chỉ dành cho tổng hợp cholesterol (sau HMG-CoA reductase, đích của statin). Squalene vòng hóa thành lanosterol rồi thành cholesterol.',
    'M4-14': 'Phospholipase C cắt PIP2 thành IP3 (giải phóng Ca²⁺) và DAG (hoạt hóa protein kinase C). Phospholipase A2 giải phóng acid arachidonic — nguyên liệu tạo prostaglandin gây viêm.',
    'M4-15': 'Phức hợp đa chức năng nối dần từng đơn vị 2 carbon lấy từ malonyl-CoA, dùng NADPH, tạo palmitat (C16). Hoạt động mạnh ở gan và mô mỡ khi ăn dư glucid.',
    'M4-16': 'Nhận nhóm amin từ các acid amin khác (chuyển amin), rồi glutamate dehydrogenase khử amin oxy hóa giải phóng NH3 đưa vào chu trình ure. Ở não, glutamate còn là chất dẫn truyền thần kinh kích thích chính.',
    'M4-17': 'Diễn ra ở gan (một phần trong ty thể, một phần ở bào tương): NH3 + CO2 + aspartat → ure không độc, thải qua thận. Enzyme mở đầu là carbamoyl phosphat synthetase I. Suy gan làm NH3 tăng, gây bệnh não gan.',
    'M4-18': 'Khung carbon còn lại sau chuyển amin (α-ketoglutarat, pyruvat, oxaloacetat…). Tùy loại, chúng đi vào tân tạo glucose (acid amin sinh đường) hoặc tạo thể ceton (acid amin sinh ceton).',
    'M4-19': 'Sản phẩm cuối của đường phân. Có thể thành acetyl-CoA (pyruvat dehydrogenase), oxaloacetat (pyruvat carboxylase), lactat (khi thiếu oxy) hoặc alanin (chuyển amin) — ngã tư của chuyển hóa glucid, lipid và protid.',
    'M4-20': 'Do gan tổng hợp, chiếm khoảng 60% protein huyết tương. Giữ áp suất keo và chở acid béo, bilirubin, thuốc, hormone. Albumin thấp (suy gan, hội chứng thận hư, suy dinh dưỡng) gây phù.',
    'M4-21': 'Transaminase chuyển nhóm amin giữa acid amin và α-keto acid (cần vitamin B6). Khi tế bào gan tổn thương, chúng rò ra máu: ALT đặc hiệu cho gan hơn, AST có nhiều cả ở tim và cơ.',
    'M4-22': '5-phosphoribosyl-1-pyrophosphat là "khung đường" để gắn base tạo nucleotide purin và pyrimidin, đồng thời dùng trong con đường tái sử dụng (HGPRT). PRPP synthetase hoạt động quá mức gây tăng acid uric.',
    'M4-23': 'Oxy hóa hypoxanthin → xanthin → acid uric, bước cuối của thoái hóa purin ở người. Là đích tác dụng của allopurinol và febuxostat trong điều trị gout.',
    'M4-24': 'Tái sử dụng hypoxanthin và guanin bằng cách gắn với PRPP thành IMP/GMP — tiết kiệm năng lượng so với tổng hợp mới. Thiếu hoàn toàn HGPRT gây hội chứng Lesch-Nyhan.',
    'M4-25': 'Helicase dùng ATP tách hai mạch DNA tại chạc tái bản; DNA polymerase nối nucleotide theo chiều 5\'→3\' và tự đọc sửa nhờ hoạt tính exonuclease 3\'→5\'.',
    'M4-26': 'Tạo liên kết phosphodiester nối các đoạn Okazaki trên mạch chậm và hàn chỗ đứt trong quá trình sửa chữa DNA. Ở người, phản ứng cần ATP.',
    'M4-27': 'Nucleosid của hypoxanthin, sinh ra khi adenosin deaminase (ADA) khử amin adenosin. Tiếp tục thoái hóa thành hypoxanthin → acid uric, hoặc được tái sử dụng qua HGPRT.',
    'M4-28': 'DNA polymerase không tự khởi đầu được nên primase tổng hợp một đoạn RNA ngắn cung cấp đầu 3\'-OH. Sau đó mồi được loại bỏ và thay bằng DNA.',
    'M4-29': 'Topoisomerase II của vi khuẩn, cắt cả hai mạch để giải siêu xoắn dương phía trước chạc tái bản. Là đích của kháng sinh nhóm quinolon (ciprofloxacin).',
    'M4-30': 'Gắn nhóm methyl lên base. Ở vi khuẩn, Dam methylase đánh dấu mạch khuôn cũ để hệ sửa ghép sai biết mạch nào cần sửa; ở người, methyl hóa đảo CpG điều hòa biểu hiện gen.',
    'M4-32': 'Do tế bào β đảo tụy tiết khi đường huyết tăng. Đưa GLUT4 lên màng tế bào cơ và mỡ, kích thích tổng hợp glycogen, lipid, protein và ức chế phân giải mỡ — hormone "đồng hóa" điển hình.',
    'M4-33': 'Do tế bào α đảo tụy tiết lúc đói, tác động chủ yếu lên gan qua cAMP: phân giải glycogen, tăng tân tạo glucose và tạo thể ceton để giữ đường huyết.',
    'M4-34': 'Glucocorticoid của vỏ thượng thận, tiết ra khi stress. Tăng tân tạo glucose, phân giải protein cơ, ức chế miễn dịch. Dùng kéo dài gây teo cơ, loãng xương, tăng đường huyết (hội chứng Cushing).',
    'M4-35': 'Gan chuyển hóa ethanol bằng alcohol dehydrogenase → acetaldehyd (độc) → acetat, tạo dư NADH. Dư NADH ức chế tân tạo glucose và β-oxy hóa, gây hạ đường huyết và gan nhiễm mỡ; ethanol còn tăng ức chế GABA ở não.',
    'M4-36': 'LDL chở cholesterol tới mô. LDL dư bị oxy hóa trong thành mạch, đại thực bào nuốt vào thành tế bào bọt → mảng xơ vữa làm hẹp lòng mạch, tăng nguy cơ nhồi máu cơ tim và đột quỵ.',
    'M4-37': 'Sản phẩm cuối của thoái hóa purin. Khi nồng độ máu vượt khoảng 6,8 mg/dL, tinh thể monosodium urat kết tủa trong khớp và kích hoạt viêm cấp (gout) — điển hình ở khớp ngón chân cái.',
    'M4-38': 'Sinh ra từ khử amin acid amin và vi khuẩn ruột. NH3 qua được hàng rào máu não, kéo α-ketoglutarat ra khỏi chu trình Krebs và làm tích glutamin, gây phù não và rối loạn ý thức (bệnh não gan).',
    'M4-39': 'Superoxid, H2O2 và gốc hydroxyl sinh ra từ rò rỉ chuỗi hô hấp. Chúng peroxy hóa lipid màng, oxy hóa protein và DNA. Tế bào phòng vệ bằng SOD, catalase và glutathion (cần NADPH từ G6PD).',
    'M4-40': 'Sản phẩm của acetyl-CoA carboxylase, vừa là nguyên liệu tổng hợp acid béo vừa ức chế CAT I — ngăn acid béo vừa tổng hợp bị đưa ngay vào ty thể đốt bỏ.',
    'M4-41': 'Sinh ra từ thoái hóa heme. Dạng tự do (gián tiếp) không tan trong nước, gắn albumin để về gan liên hợp. Ở trẻ sơ sinh, bilirubin tự do quá cao có thể ngấm vào nhân xám não gây vàng da nhân (kernicterus).',
    'M4-42': 'Gan tạo acetoacetat và β-hydroxybutyrat từ acetyl-CoA khi đói hoặc thiếu insulin. Là nhiên liệu thay thế cho não và cơ, nhưng bản chất là acid — tích tụ quá mức gây toan chuyển hóa.',
    'M4-43': 'pH máu dưới 7,35. H+ dư làm thay đổi điện tích các nhóm bên của enzyme, khiến enzyme mất cấu hình và hoạt tính. Cơ thể bù trừ bằng hệ đệm bicarbonat, tăng thông khí và thận tăng thải H+.',
    'M4-44': 'Methylmalonyl-CoA mutase cần vitamin B12 để chuyển chất này thành succinyl-CoA. Thiếu B12 hoặc thiếu enzyme gây tích tụ acid methylmalonic, toan máu và tổn thương thần kinh.',
    'M4-45': 'Thụ thể insulin và đường truyền tín hiệu sau thụ thể đáp ứng kém, GLUT4 ít lên màng nên glucose kẹt lại trong máu. Gắn với béo phì nội tạng — nền tảng của tiểu đường type 2 và hội chứng chuyển hóa.',
    'M4-46': 'Khi DNA polymerase mất hoạt tính đọc sửa exonuclease 3\'→5\' hoặc hệ sửa chữa DNA hỏng, sai sót sao chép tích lũy thành đột biến — cơ chế nền của nhiều loại ung thư.',
    'M4-47': 'Bệnh di truyền liên kết nhiễm sắc thể X do thiếu HGPRT. Purin không được tái sử dụng mà bị thoái hóa thành acid uric quá mức, kèm rối loạn thần kinh và hành vi tự gây thương tích.',
    'M4-48': 'Thiếu oxy làm chuỗi hô hấp dừng; tế bào chỉ còn đường phân yếm khí (2 ATP/glucose thay vì khoảng 30), pyruvate thành lactat gây toan. β-oxy hóa acid béo cần oxy nên mỡ không còn dùng được.',
    'M4-49': 'Thiếu insulin tuyệt đối (thường ở tiểu đường type 1): mỡ bị phân giải ồ ạt, gan tạo thể ceton quá mức → toan chuyển hóa, tăng đường huyết, mất nước. Cấp cứu bằng truyền dịch, insulin và bù kali.',
    'M4-50': 'Thiếu adenosin deaminase làm deoxyadenosin tích tụ, gây độc chọn lọc cho tế bào lympho T và B → suy giảm miễn dịch kết hợp nặng. Là một trong những bệnh đầu tiên được điều trị bằng liệu pháp gen.',
    'M4-51': 'Tinh thể urat lắng đọng trong khớp bị bạch cầu đa nhân thực bào, giải phóng cytokine gây sưng, nóng, đỏ, đau dữ dội. Cắt cơn bằng colchicin hoặc NSAID; dự phòng tái phát bằng thuốc hạ acid uric như allopurinol.',
    'M4-52': 'Lipase tụy tiêu hóa triglycerid trong ruột; lipase nhạy cảm hormone (HSL) và ATGL ở mô mỡ huy động mỡ dự trữ lúc đói. Sản phẩm là acid béo tự do và glycerol.',
    'M4-53': 'Đồng phân cấu trúc của hypoxanthin. Xanthin oxidase chuyển nó thành oxypurinol rồi bị chính chất này gắn chặt và ức chế, làm giảm tạo acid uric — thuốc dự phòng gout và hội chứng ly giải u.',
    'M4-54': 'Gốc hydroxyl (•OH) sinh từ H2O2 qua phản ứng Fenton (có Fe²⁺) là gốc tự do mạnh nhất, phản ứng tức thì với lipid màng, protein và DNA. Tế bào dựa vào glutathion (cần NADPH từ G6PD), catalase và SOD để dập chuỗi phản ứng.',
    'M4-55': 'Rotenon chặn phức hợp I; cyanid và CO gắn cytochrom c oxidase (phức hợp IV). Electron ngừng chảy về O2, gradient H+ sụp, ATP synthase dừng — tế bào chuyển sang đường phân kỵ khí và nhiễm toan lactic. Ngộ độc cyanid được giải bằng hydroxocobalamin hoặc nitrit + thiosulfat.',
    'M4-56': 'Thiếu oxy (sốc, ngừng tim, co giật) hoặc ty thể hỏng → NADH tích tụ, LDH khử pyruvat thành lactat để tái tạo NAD+ cho đường phân. Lactat máu > 4 mmol/L kèm pH giảm là nhiễm toan lactic — dấu hiệu tiên lượng nặng trong nhiễm khuẩn huyết.',
    'M4-57': 'IL-1, IL-6, TNF-α được đại thực bào tiết ra ồ ạt (nhiễm trùng nặng, liệu pháp CAR-T, COVID-19 nặng) gây sốt cao, giãn mạch, rò mao mạch, tụt huyết áp và suy đa tạng. Điều trị: ức chế thụ thể IL-6 (tocilizumab), corticoid.',
    'M4-58': 'Gốc tự do lấy H của acid béo không no đa nối đôi trong phospholipid, tạo gốc peroxyl lan truyền dây chuyền. Sản phẩm malondialdehyd (MDA) là chỉ dấu stress oxy hóa; vitamin E (tocopherol) trong màng cắt đứt chuỗi phản ứng.',
  };
  /* Balance v1.1 — phân loại vai trò thẻ (bảng tỷ lệ Năng lượng / Tấn công / Phòng thủ, phân tích Bộ bài).
     Năng lượng = thẻ mà tác dụng chính là sinh AP; Tấn công = mọi thẻ Đỏ + Gout Cấp + thẻ Vàng/Xanh đánh thẳng đối thủ;
     còn lại (Khiên, giải độc, bẫy, rút bài) = Phòng thủ / tiện ích. */
  const ENERGY_CARDS = ['M4-03', 'M4-06', 'M4-07', 'M4-09', 'M4-11', 'M4-18', 'M4-33', 'M4-34', 'M4-52'];
  const ATTACK_EXTRA = ['M4-14', 'M4-16', 'M4-23', 'M4-51'];
  const roleOf = c => (!c ? null : c.color === 'Đỏ' || ATTACK_EXTRA.includes(c.code) ? 'atk' : ENERGY_CARDS.includes(c.code) ? 'energy' : c.color === 'Tím' ? null : 'def');
  const RULES_VERSION = '1.1'; // tăng mỗi khi đổi luật/chỉ số chiến đấu — PvP Online từ chối ghép hai máy khác bản

  /* ---------- Trắc nghiệm Hóa sinh (20 câu) ---------- */
  const QUIZ = [
    { card: 'M4-02', q: 'Enzyme nào "giam giữ" glucose trong tế bào bằng cách phosphoryl hóa thành glucose-6-phosphat?', o: ['Hexokinase', 'PFK-1', 'G6PD', 'Glycogen phosphorylase'], a: 0, why: 'G6P mang điện tích âm, không qua được màng nên glucose bị giữ lại trong tế bào.' },
    { card: 'M4-03', q: 'Bước cam kết, chậm nhất và được điều hòa chặt nhất của đường phân do enzyme nào xúc tác?', o: ['Hexokinase', 'PFK-1', 'ATP Synthase', 'Lipoprotein lipase'], a: 1, why: 'PFK-1 chuyển F6P thành F1,6-bisP; bị ATP và citrat ức chế, được AMP hoạt hóa.' },
    { card: 'M4-04', q: 'Con đường pentose phosphat (mở đầu bởi G6PD) cung cấp chất nào giúp tế bào chống stress oxy hóa?', o: ['NADH', 'FADH2', 'NADPH', 'Acetyl-CoA'], a: 2, why: 'NADPH giữ glutathion ở dạng khử để trung hòa gốc tự do. Thiếu G6PD → hồng cầu dễ tan máu.' },
    { card: 'M4-05', q: 'Vì sao glycogen dự trữ ở cơ xương KHÔNG trực tiếp làm tăng đường huyết?', o: ['Cơ không có glycogen phosphorylase', 'Cơ thiếu glucose-6-phosphatase', 'Glycogen cơ không phân nhánh', 'Insulin luôn khóa glycogen cơ'], a: 1, why: 'Không có glucose-6-phosphatase, G6P từ glycogen cơ không thể thành glucose tự do để ra máu.' },
    { card: 'M4-07', q: 'ATP Synthase tổng hợp ATP nhờ nguồn năng lượng nào?', o: ['Thủy phân GTP', 'Oxy hóa trực tiếp glucose', 'Chênh lệch nồng độ H+ qua màng trong ty thể', 'Dòng Na+ qua màng tế bào'], a: 2, why: 'Thuyết hóa thẩm: H+ chảy ngược qua kênh F0 làm quay rotor, đầu F1 ghép ADP + Pi.' },
    { card: 'M4-40', q: 'Chất nào ức chế CAT I, ngăn acid béo đi vào ty thể để β-oxy hóa?', o: ['Malonyl-CoA', 'Carnitine', 'Acetyl-CoA', 'Glycerol'], a: 0, why: 'Malonyl-CoA (sản phẩm của ACC) báo hiệu đang tổng hợp mỡ nên khóa CAT I, tránh vòng lặp vô ích.' },
    { card: 'M4-17', q: 'Chu trình Ure biến NH3 thành ure diễn ra chủ yếu ở cơ quan nào?', o: ['Thận', 'Gan', 'Cơ xương', 'Não'], a: 1, why: 'Gan có đủ enzyme của chu trình; thận chỉ đào thải ure ra nước tiểu.' },
    { card: 'M4-38', q: 'NH3 tăng cao trong máu (như ở suy gan) gây độc nặng nhất cho cơ quan nào?', o: ['Tim', 'Não', 'Thận', 'Da'], a: 1, why: 'NH3 qua hàng rào máu não, làm cạn α-ketoglutarat và tích glutamin → bệnh não gan.' },
    { card: 'M4-47', q: 'Thiếu hoàn toàn enzyme HGPRT gây ra bệnh nào?', o: ['Hội chứng SCID', 'Nhiễm toan ceton DKA', 'Hội chứng Lesch-Nyhan', 'Bệnh McArdle'], a: 2, why: 'Purin không được tái sử dụng nên bị thoái hóa thành acid uric quá mức, kèm rối loạn thần kinh.' },
    { card: 'M4-53', q: 'Allopurinol phòng ngừa gout theo cơ chế nào?', o: ['Ức chế xanthin oxidase', 'Hoạt hóa HGPRT', 'Tăng thải ure qua thận', 'Trung hòa ion H+'], a: 0, why: 'Allopurinol giống hypoxanthin, ức chế xanthin oxidase nên giảm tạo acid uric.' },
    { card: 'M4-50', q: 'Thiếu enzyme adenosin deaminase (ADA) dẫn tới bệnh nào?', o: ['Gout cấp', 'Suy giảm miễn dịch kết hợp nặng (SCID)', 'Vàng da nhân', 'Đái tháo đường type 2'], a: 1, why: 'Deoxyadenosin tích tụ gây độc chọn lọc cho lympho T và B.' },
    { card: 'M4-49', q: 'Nhiễm toan ceton (DKA) điển hình xảy ra trong tình trạng nào?', o: ['Thừa insulin', 'Thiếu insulin tuyệt đối, thường ở tiểu đường type 1', 'Ăn quá nhiều glucid', 'Thiếu vitamin B12'], a: 1, why: 'Không có insulin, mỡ bị phân giải ồ ạt và gan tạo thể ceton quá mức → toan máu.' },
    { card: 'M4-20', q: 'Protein nào dồi dào nhất trong huyết tương và giữ áp suất keo?', o: ['Hemoglobin', 'Fibrinogen', 'Albumin', 'Insulin'], a: 2, why: 'Albumin do gan tổng hợp; khi giảm (suy gan, thận hư) gây phù.' },
    { card: 'M4-21', q: 'Trong hai transaminase AST và ALT, enzyme nào đặc hiệu cho tổn thương gan hơn?', o: ['AST', 'ALT', 'Cả hai như nhau', 'Không enzyme nào'], a: 1, why: 'ALT chủ yếu ở gan; AST có nhiều cả ở tim và cơ xương.' },
    { card: 'M4-28', q: 'Vì sao tái bản DNA cần một đoạn RNA mồi?', o: ['Để tháo xoắn DNA', 'DNA polymerase cần đầu 3\'-OH sẵn có để kéo dài mạch', 'Để methyl hóa mạch khuôn', 'Để nối các đoạn Okazaki'], a: 1, why: 'DNA polymerase không tự khởi đầu được; primase tạo mồi RNA cung cấp đầu 3\'-OH.' },
    { card: 'M4-09', q: 'Lipoprotein lipase (LPL) thủy phân triglycerid nằm trong các hạt nào?', o: ['Chylomicron và VLDL', 'LDL và HDL', 'Glycogen', 'Màng trong ty thể'], a: 0, why: 'LPL ở nội mạc mao mạch giải phóng acid béo từ chylomicron và VLDL cho mô hấp thu.' },
    { card: 'M4-19', q: 'Khi tế bào thiếu oxy, pyruvate chủ yếu được chuyển thành chất nào?', o: ['Acetyl-CoA', 'Lactat', 'Thể ceton', 'Ure'], a: 1, why: 'Lactat dehydrogenase tái tạo NAD+ để đường phân tiếp tục — nhưng lactat tích tụ gây toan.' },
    { card: 'M4-44', q: 'Tích tụ methylmalonyl-CoA xảy ra khi thiếu vitamin nào?', o: ['Vitamin B1', 'Vitamin B12', 'Vitamin C', 'Vitamin K'], a: 1, why: 'Methylmalonyl-CoA mutase cần B12 để tạo succinyl-CoA.' },
    { card: 'M4-41', q: 'Vì sao bilirubin tự do có thể gây vàng da nhân ở trẻ sơ sinh?', o: ['Vì nó tan trong nước', 'Vì nó tan trong lipid và vượt được hàng rào máu não', 'Vì nó phá hủy hồng cầu', 'Vì nó ức chế insulin'], a: 1, why: 'Bilirubin chưa liên hợp ưa lipid; khi vượt khả năng gắn albumin, nó ngấm vào nhân xám não.' },
    { card: 'M4-32', q: 'Hormone nào đưa kênh GLUT4 lên màng tế bào cơ và mỡ để thu nhận glucose?', o: ['Glucagon', 'Cortisol', 'Insulin', 'Adrenalin'], a: 2, why: 'Insulin là hormone đồng hóa; đề kháng insulin làm GLUT4 ít lên màng, glucose kẹt trong máu.' },
  ];

  /* ---------- Giải Thế Cờ (Puzzle 1 lượt) ---------- */
  const PUZZLES = [
    {
      id: 'gout', title: 'Cơn bão Urat', reward: 'M4-53', ap: 4, hp: 1,
      statuses: ['M4-51', 'M4-37'],
      board: 'Bạn đang dính Bệnh Gout Cấp (đánh thẻ Vàng tốn AP → mất 1 HP) và Acid Uric đang nhắm vào khớp. HP chỉ còn 1.',
      goal: 'Dập tắt Gout Cấp ngay trong lượt này mà không để HP về 0.',
      hand: [
        { code: 'M4-53', ok: true, why: 'Allopurinol ức chế xanthin oxidase, cắt nguồn sinh acid uric và dập tắt Bệnh Gout Cấp. Gout bị gỡ trước khi kịp phạt HP — bạn sống sót!' },
        { code: 'M4-24', why: 'HGPRT chỉ chặn được một viên Acid Uric; cơn Gout Cấp vẫn bùng phát. Đánh thẻ Vàng tốn 1 AP khi đang Gout → mất 1 HP, tế bào sụp đổ.' },
        { code: 'M4-06', why: 'Glycogen Phosphorylase sinh thêm AP nhưng không đụng tới Gout. Đánh thẻ Vàng tốn AP → Gout trừ 1 HP, bạn thua.' },
        { code: 'M4-34', why: 'Cortisol cho +3 AP nhưng cuối lượt tự trừ 1 HP và không chữa được viêm khớp do urat. HP về 0.' },
      ],
    },
    {
      id: 'ldl', title: 'Động mạch tắc nghẽn', reward: 'M4-52', ap: 4, hp: 6,
      statuses: ['M4-36'],
      board: 'Mảng xơ vữa LDL đang bám trên bảng: Max AP bị khóa −1 mỗi lượt. Trên bàn có 1 Khiên Axit Béo (ô Lipid).',
      goal: 'Gỡ bỏ Mảng xơ vữa LDL. Theo luật, chỉ duy nhất thẻ Lipase thông được mạch.',
      hand: [
        { code: 'M4-52', ok: true, why: 'Lipase thủy phân triglycerid, "thông tắc mạch" — gỡ ngay Mảng xơ vữa LDL, đồng thời đốt Khiên Lipid lấy +2 AP và hồi 1 HP.' },
        { code: 'M4-09', why: 'LPL phá Khiên Lipid lấy +3 AP nhưng không có quyền gỡ Mảng xơ vữa LDL — Max AP vẫn bị khóa.' },
        { code: 'M4-32', why: 'Insulin thúc đẩy tích trữ mỡ — chuyển Glucose thành Triglycerid chỉ làm tình trạng mỡ máu nặng thêm.' },
        { code: 'M4-13', why: 'Squalene Synthase là bước tổng hợp cholesterol: càng tạo thêm nguyên liệu cho mảng xơ vữa.' },
      ],
    },
    {
      id: 'ros', title: 'Bão gốc tự do', reward: 'M4-04', ap: 4, hp: 5,
      statuses: ['M4-39'],
      board: 'ROS chuẩn bị phá 2 Khiên Xanh lá của bạn. Trên bàn: 1 Khiên Glucose (ô Glucid) và 1 Khiên Axit Béo (ô Lipid).',
      goal: 'Hóa giải đòn ROS để không mất Khiên nào.',
      hand: [
        { code: 'M4-04', ok: true, why: 'G6PD mở con đường pentose phosphat tạo NADPH → dựng Khiên chống oxy hóa, hóa giải trọn đòn ROS.' },
        { code: 'M4-03', why: 'PFK-1 tự đốt Khiên Glucose đổi +4 AP — ROS vẫn đến và phá nốt Khiên còn lại.' },
        { code: 'M4-02', why: 'Hexokinase gắn dưới Khiên Glucose chỉ hoàn 1 AP khi Khiên vỡ; không ngăn được ROS.' },
        { code: 'M4-05', why: 'Glycogen cần bỏ 2 Glucose trên tay để dựng Siêu Khiên — bạn không có đủ nguyên liệu, và nó cũng không chống oxy hóa.' },
      ],
    },
  ];

  /* ---------- Đấu trường Leo Rank ----------
     RANKS: 5 bậc theo điểm Rank; nad = thưởng nóng ở lần ĐẦU TIÊN thăng lên bậc đó.
     DIFF: 3 mức đối thủ. hp = cộng/trừ HP gốc Chủng Tế Bào (+ hpPerRank × bậc Rank hiện tại của người chơi),
           skill = độ khéo AI (battle-engine cfg.aiSkill), ap = cộng AP khởi đầu, drawEven = AI rút +1 lá lượt chẵn. */
  const ARENA = {
    unlockLevel: 3, unlockStation: 2,
    RANKS: [
      { id: 'tapsu', name: 'Tập Sự', min: 0, nad: 0, color: '#8fd3ff', glyph: 'I' },
      { id: 'ncs', name: 'Nghiên Cứu Sinh', min: 100, nad: 30, color: '#3dffb0', glyph: 'II' },
      { id: 'bsnt', name: 'Bác Sĩ Nội Trú', min: 250, nad: 50, color: '#ffc940', glyph: 'III' },
      { id: 'cghs', name: 'Chuyên Gia Hóa Sinh', min: 450, nad: 75, color: '#ff4fa3', glyph: 'IV' },
      { id: 'gs', name: 'Giáo Sư MET-4', min: 700, nad: 100, color: '#c06bff', glyph: 'V' },
    ],
    DIFF: {
      easy: { label: 'Dễ', color: '#3dffb0', hp: -4, hpPerRank: 0, skill: 0.5, ap: 0, drawEven: 0, pts: 25, atp: 80, exp: 25, nad: 0 },
      normal: { label: 'Trung bình', color: '#ffc940', hp: 0, hpPerRank: 1, skill: 0.85, ap: 0, drawEven: 0, pts: 32, atp: 130, exp: 35, nad: 0 },
      hard: { label: 'Khó', color: '#ff4f6a', hp: 3, hpPerRank: 1, skill: 1, ap: 1, drawEven: 1, pts: 40, atp: 200, exp: 50, nad: 5 },
    },
    lossPts: 10, streakAt: 3, streakAtp: 0.3, streakPts: 5,
    freeRefresh: 3, refreshCost: 20,
    AGENTS: ['Đặc vụ Lysosome', 'Bác sĩ Ribosome', 'Kỹ sư Golgi', 'Trinh sát Peroxisome', 'Đặc vụ Ty Thể X', 'Nữ hoàng Glycogen',
      'Thợ săn Gốc Tự Do', 'Kiến trúc sư Lipid', 'Cảnh vệ Màng Tế Bào', 'Phù thủy Coenzyme', 'Đội trưởng Kinase', 'Bóng ma Prion',
      'Hiệp sĩ Hemoglobin', 'Học giả Krebs', 'Sát thủ Protease', 'Thủ lĩnh Nucleotid'],
    /* Bảng xếp hạng giả lập (điểm gốc; mỗi ngày dao động nhẹ theo hạt giống ngày). */
    BOARD: [
      { name: 'GS. Krebs Ngọc Lan', pts: 905, cell: 'M4-TB01' }, { name: 'Ty Thể Bất Diệt', pts: 812, cell: 'M4-TB02' },
      { name: 'Dr. NADPH', pts: 736, cell: 'M4-TB03' }, { name: 'Enzyme Hoàng Kim', pts: 618, cell: 'M4-TB04' },
      { name: 'Huyết Thanh Xanh', pts: 534, cell: 'M4-TB01' }, { name: 'Bé Glucose 2k6', pts: 461, cell: 'M4-TB03' },
      { name: 'Kinase Thầm Lặng', pts: 372, cell: 'M4-TB02' }, { name: 'Acetyl Phiêu Bạt', pts: 288, cell: 'M4-TB04' },
      { name: 'Lipid Ca Sĩ', pts: 196, cell: 'M4-TB01' }, { name: 'Tân Binh Ribose', pts: 118, cell: 'M4-TB02' },
      { name: 'Urê Lạc Quan', pts: 64, cell: 'M4-TB03' }, { name: 'Thực Tập Sinh ATP', pts: 22, cell: 'M4-TB01' },
    ],
  };

  /* ---------- Nhiệm vụ Hàng ngày (reset theo ngày YYYY-MM-DD) ----------
     key = bộ đếm trong profile.quests.prog (hoặc 'checkin' = đã điểm danh hôm nay). */
  const QUESTS = [
    { id: 'checkin', key: 'checkin', need: 1, icon: 'i-calendar', title: 'Điểm danh hôm nay', desc: 'Nhận quà Điểm danh 7 ngày ở Sảnh chờ.', atp: 50, exp: 20, go: 'checkin' },
    { id: 'adv', key: 'adv', need: 1, icon: 'i-flag', title: 'Thắng 1 trận Phiêu lưu', desc: 'Chiến thắng bất kỳ Trạm nào trên Bản đồ 9 Trạm.', atp: 100, exp: 30, go: 'adventure' },
    { id: 'arena', key: 'arena', need: 1, icon: 'i-vs', title: 'Thắng 1 trận Đấu trường', desc: 'Hạ 1 đặc vụ AI ở Đấu trường Leo Rank.', atp: 120, exp: 30, go: 'arena' },
    { id: 'ctump', key: 'ctump', need: 10, icon: 'i-quiz', title: 'Đúng 10 câu Đề Hóa sinh CTUMP', desc: 'Luyện theo Đề hoặc Thi thử ở Phòng Lab (mọi câu trả lời đúng đều tính).', atp: 80, exp: 30, go: 'lab' },
    { id: 'box', key: 'box', need: 1, icon: 'i-box', title: 'Mở 1 Hộp Ma Thuật', desc: 'Mở bất kỳ hộp nào ở Kho Sinh Phẩm (Hộp Thử Nghiệm miễn phí cũng tính).', atp: 60, exp: 20, go: 'gacha' },
  ];
  const QUEST_MILESTONES = [
    { at: 3, nad: 20, label: '+20 NAD+' },
    { at: 5, tickets: 1, label: '+1 Vé Hộp Đột Biến' },
  ];

  /* ---------- Thành tựu Vĩnh viễn ----------
     stat: wins (tổng trận thắng mọi chế độ) · streak (chuỗi thắng Đấu trường cao nhất) · ctump (câu CTUMP đã chinh phục)
           · cards (loại thẻ đã sưu tầm) · station9 (đã thắng Trạm 9). */
  const ACHIEVEMENTS = [
    { id: 'win5', stat: 'wins', need: 5, group: 'Chiến binh', title: 'Tân Binh Thực Chiến', name: 'Thắng 5 trận', atp: 200, nad: 0 },
    { id: 'win15', stat: 'wins', need: 15, group: 'Chiến binh', title: 'Chiến Binh Tế Bào', name: 'Thắng 15 trận', atp: 400, nad: 30 },
    { id: 'win30', stat: 'wins', need: 30, group: 'Chiến binh', title: 'Huyền Thoại Chuyển Hóa', name: 'Thắng 30 trận', atp: 800, nad: 80 },
    { id: 'streak3', stat: 'streak', need: 3, group: 'Đấu trường', title: 'Chuỗi Phản Ứng', name: 'Chuỗi thắng Đấu trường 3', atp: 250, nad: 20 },
    { id: 'streak5', stat: 'streak', need: 5, group: 'Đấu trường', title: 'Phản Ứng Dây Chuyền', name: 'Chuỗi thắng Đấu trường 5', atp: 500, nad: 50 },
    { id: 'ctump20', stat: 'ctump', need: 20, group: 'Học thuật', title: 'Mọt Sách Hóa Sinh', name: 'Chinh phục 20 câu CTUMP', atp: 200, nad: 0 },
    { id: 'ctump60', stat: 'ctump', need: 60, group: 'Học thuật', title: 'Thủ Khoa Enzyme', name: 'Chinh phục 60 câu CTUMP', atp: 400, nad: 30 },
    { id: 'ctump120', stat: 'ctump', need: 120, group: 'Học thuật', title: 'Bách Khoa CTUMP', name: 'Chinh phục 120 câu CTUMP', atp: 800, nad: 80 },
    { id: 'cards25', stat: 'cards', need: 25, group: 'Sưu tầm', title: 'Nhà Sưu Tầm Phân Tử', name: 'Sưu tầm 25 loại thẻ', atp: 300, nad: 0 },
    { id: 'cards40', stat: 'cards', need: 40, group: 'Sưu tầm', title: 'Thủ Thư Enzyme', name: 'Sưu tầm 40 loại thẻ', atp: 500, nad: 40 },
    { id: 'cards51', stat: 'cards', need: 51, group: 'Sưu tầm', title: 'Bộ Gen Hoàn Chỉnh', name: 'Sưu tầm 51 loại thẻ', atp: 1000, nad: 100 },
    { id: 'station9', stat: 'station9', need: 1, group: 'Phiêu lưu', title: 'Kẻ Chinh Phục 9 Trạm', name: 'Vượt Trạm 9 · Đỉnh Cao MET-4', atp: 1000, nad: 100 },
  ];

  /* ---------- Solo 1v1 Online (PvP theo Mã phòng) ----------
     Thưởng mỗi trận (cộng thêm đặc quyền VIP / Thẻ Tháng). dailyCap = số trận có thưởng mỗi ngày (chống cày bằng tài khoản phụ).
     turnSec = đồng hồ mỗi lượt; leaveSec = đối thủ mất kết nối quá chừng này giây → xử thắng. */
  const PVP_ONLINE = {
    win: { atp: 80, exp: 40 }, lose: { atp: 25, exp: 15 }, draw: { atp: 40, exp: 25 },
    dailyCap: 10, turnSec: 45, leaveSec: 10,
  };

  window.MET4Content = { STATIONS, BOSS_POOL, BOSS_COUNTERS, SPECIAL_PRICES, priceOf, MED, QUIZ, PUZZLES, VIP, TOPUP, PACKS, FIRST_GIFT, FRAMES, GACHA,
    ARENA, QUESTS, QUEST_MILESTONES, ACHIEVEMENTS, PVP_ONLINE, RED_HEAVY, ENERGY_CARDS, ATTACK_EXTRA, roleOf, RULES_VERSION };
})();
