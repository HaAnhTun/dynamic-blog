/**
 * The neutral E2E dataset: invented posts about a balcony garden and a bicycle, nothing from any real blog. `scripts/e2e-dataset.mjs`
 * loads it (`node scripts/e2e-bootstrap.mjs --sample-content --dataset`) before the frontend is built, and the specs that need a post
 * of a particular shape take its slug from here (`POSTS`, `SERIES`, `CATEGORIES`, `TAGS`); titles they read from the backend or from
 * this file, never from a copy of their own.
 *
 * The default language of an E2E stack is Vietnamese, so the text is Vietnamese (this folder is where the English guard allows it);
 * a few posts have an English translation for the English journeys.
 *
 * Plain ESM with no dependency: the bootstrap runs before `npm ci`.
 */

/** What a spec needs to know about the categories. Their slugs are the ones the backend derives from the names. */
export const CATEGORIES = {
  garden: {
    slug: 'lam-vuon',
    name: 'Làm vườn',
    english: 'Gardening',
    description:
      'Trồng rau và hoa trong chậu trên ban công nhỏ: chọn chậu, trộn đất, tưới nước và những lỗi người mới hay mắc trong vụ đầu tiên.',
    englishDescription:
      'Growing vegetables and flowers in pots on a small balcony: pots, soil, water and the mistakes of a first season.',
  },
  cycling: {
    slug: 'sua-xe-dap',
    name: 'Sửa xe đạp',
    english: 'Bicycle repair',
    description:
      'Giữ chiếc xe đi lại hằng ngày chạy êm: rửa xích, chỉnh phanh, chỉnh líp và xử lý những sự cố nhỏ giữa đường về nhà.',
    englishDescription: 'Keeping a commuting bicycle quiet: chains, brakes, gears and the small troubles of the road home.',
  },
}

/** Tags, from the one with the most posts to the one with the fewest. */
export const TAGS = {
  compost: { slug: 'compost', name: 'compost', english: 'compost' },
  soil: { slug: 'dat-trong', name: 'đất trồng', english: 'soil' },
  tools: { slug: 'dung-cu', name: 'dụng cụ', english: 'tools' },
  water: { slug: 'tuoi-cay', name: 'tưới cây', english: 'watering' },
}

export const SERIES = {
  balcony: {
    slug: 'vuon-rau-ban-cong',
    title: 'Vườn rau ban công',
    english: 'The balcony garden',
    description:
      'Bốn bài đi từ một ban công trống đến vụ thu hoạch đầu tiên: chọn chậu theo hướng nắng, trộn đất đủ tơi, tưới theo độ ẩm chứ không theo giờ, rồi giữ lại hạt giống tốt cho vụ sau. Mỗi bài đọc riêng được, đọc theo thứ tự thì dễ làm theo hơn.',
    englishDescription:
      'Four notes from an empty balcony to the first harvest: pots, a loose soil mix, watering by moisture and keeping seed for the next season.',
  },
  bicycle: {
    slug: 'cham-xe-dap',
    title: 'Chăm xe đạp đi lại',
    english: 'Looking after a commuting bicycle',
    description:
      'Hai việc bảo dưỡng ai cũng tự làm được ở nhà với vài dụng cụ rẻ tiền: giữ xích sạch và chỉnh líp cho xe không còn nhảy số khi leo dốc.',
    englishDescription: 'Two jobs anyone can do at home with a few cheap tools: a clean chain and gears that stay put.',
  },
}

/** The slugs of the posts, by what a spec uses them for. */
export const POSTS = {
  /** Part 2 of the balcony series: long, with a table of contents, a code block and a cover picture. */
  long: 'dat-trong-trong-chau',
  /** Part 1 of the balcony series. */
  seriesFirst: 'chon-chau-va-cho-dat',
  /** Part 3 of the balcony series: a middle part without a cover picture. */
  seriesNoCover: 'tuoi-vua-du',
  /** A post outside any series with a table wider than a phone. */
  wideTable: 'bang-do-ph-cua-dat',
  /** A post whose title has diacritics, translated into English. */
  compost: 'u-phan-compost',
  /** A post whose code holds a technical name (`CODE_TOKEN`). */
  script: 'script-nhac-lich-tuoi',
  /** A post with a long and unusual word in its title (`UNUSUAL_WORD`). */
  gears: 'chinh-derailleur',
}

/** The shared AI agent skill: the packaged defaults share none, so the specs of the skills pages need this one. */
export const SKILL = {
  slug: 'sample-skill',
  name: 'Nhắc lịch tưới',
  summary: 'Một skill bịa ra cho bộ kiểm thử: nhắc agent kiểm tra đất trước khi đề nghị tưới.',
  agents: ['Agent mẫu'],
  useWhen: ['Bạn muốn agent hỏi độ ẩm của đất trước khi khuyên tưới thêm.'],
  install: [{ label: 'Agent mẫu', command: 'git clone https://example.com/sample-skill.git skills/sample-skill' }],
  body: 'Skill này chỉ tồn tại trong bộ dữ liệu kiểm thử.',
  sourceUrl: 'https://example.com/sample-skill',
  postSlug: null,
  updated: '2026-01-15',
}

/** A word that is in the titles or the text of several posts. */
export const SEARCH_TERM = 'compost'
/** A technical name that only the code of `POSTS.script` contains. */
export const CODE_TOKEN = 'tinhThoiGianTuoi'
/** A long word of the title of `POSTS.gears`, for prefix and typo searches. */
export const UNUSUAL_WORD = 'derailleur'
/** The last part of a dotted name (`sensor.read_moisture`) that stands only inside the code of `POSTS.script`. */
export const DOTTED_PART = 'moisture'

/** Sentences of the invented posts: paragraphs are built from them, so a long post stays readable without pages of hand-written text. */
const GARDEN = [
  'Ban công hướng đông đón nắng buổi sáng, đủ cho rau ăn lá nhưng thường thiếu cho cà chua và ớt.',
  'Một cái chậu sâu hai mươi phân giữ ẩm lâu hơn hẳn khay nông, nhất là vào những ngày gió lớn.',
  'Lỗ thoát nước bị bí là nguyên nhân hay gặp nhất khiến rễ cây đen đi mà người trồng không hiểu vì sao.',
  'Đất mua sẵn thường quá mịn, tưới vài lần là nén chặt lại và nước chảy tuột xuống mép chậu.',
  'Trộn thêm xơ dừa và một ít trấu hun giúp đất tơi, rễ có chỗ thở và nước không đọng thành vũng.',
  'Phân compost ủ đủ ngày có mùi đất ẩm, không còn nhận ra vỏ rau hay bã cà phê ban đầu.',
  'Người mới hay bón quá tay, lá xanh rất nhanh nhưng thân yếu và sâu kéo đến ngay sau đó.',
  'Ghi lại ngày gieo, ngày nảy mầm và lượng nước mỗi tuần thì vụ sau bớt phải đoán.',
  'Buổi trưa nắng gắt, lá rũ xuống chưa chắc đã là thiếu nước; chờ đến chiều mát rồi hãy kết luận.',
  'Một lớp cỏ khô phủ trên mặt chậu làm chậm bay hơi và giữ đất không bị đóng váng.',
  'Xới nhẹ lớp mặt sau mỗi trận mưa để không khí vào được, tránh làm đứt rễ con ở gần thành chậu.',
  'Cây còi cọc ở góc khuất thường chỉ cần đổi chỗ chứ không cần thêm phân.',
]

const CYCLING = [
  'Xích bẩn kêu lạo xạo và mòn líp nhanh hơn nhiều so với một sợi xích được lau sau mỗi trận mưa.',
  'Tra dầu xong phải lau phần thừa, nếu không bụi đường bám vào thành một lớp nhão màu đen.',
  'Cáp số giãn dần theo thời gian, vài vòng ốc chỉnh ở tay đề thường đủ để líp hết nhảy.',
  'Treo bánh sau lên khi chỉnh để quay bàn đạp bằng tay và nghe xem xích cọ vào đâu.',
  'Hai con vít giới hạn giữ xích không rơi ra ngoài líp nhỏ nhất hay chui vào nan hoa.',
  'Lốp non hơi làm đạp nặng và dễ bị đá kênh cắn thủng săm ở cả hai mặt.',
]

/** `count` paragraphs of `size` sentences, taken in turn from `pool`, starting at `from`. */
function paragraphs(pool, from, count, size = 4) {
  return Array.from({ length: count }, (_, paragraph) =>
    Array.from({ length: size }, (_, sentence) => pool[(from + paragraph * size + sentence) % pool.length]).join(' '),
  ).join('\n\n')
}

const code = (language, lines) => `\`\`\`${language}\n${lines.join('\n')}\n\`\`\``

/** An article of a few sections, long enough to scroll several screens. */
function longArticle() {
  return [
    paragraphs(GARDEN, 0, 2),
    '## Vì sao đất trong chậu nhanh bí',
    paragraphs(GARDEN, 2, 3),
    '### Dấu hiệu nhìn thấy được',
    paragraphs(GARDEN, 5, 2),
    '## Công thức trộn đất',
    paragraphs(GARDEN, 3, 3),
    code('text', ['3 phần đất sạch', '2 phần xơ dừa đã xả', '1 phần compost', '1 nắm trấu hun cho mỗi chậu']),
    '### Trộn khô trước, ẩm sau',
    paragraphs(GARDEN, 7, 2),
    '## Theo dõi sau khi trồng',
    paragraphs(GARDEN, 8, 3),
    '## Cải tạo đất sau mỗi vụ',
    paragraphs(GARDEN, 4, 3),
    '## Những điều không nên làm',
    paragraphs(GARDEN, 1, 3),
  ].join('\n\n')
}

/** A short article of two or three sections. */
function article(pool, from, headings, extra) {
  const sections = headings.flatMap((heading, index) => [`## ${heading}`, paragraphs(pool, from + index * 3, 2, 3)])
  return [paragraphs(pool, from, 1), ...sections, ...(extra === undefined ? [] : [extra])].join('\n\n')
}

const PH_TABLE = [
  '| Chậu | Mã cảm biến | Độ pH | Việc cần làm |',
  '| --- | --- | --- | --- |',
  '| Rau thơm | `cam_bien_do_am_va_ph_chau_rau_thom_01` | 6,8 | Giữ nguyên, kiểm tra lại sau hai tuần |',
  '| Xà lách | `cam_bien_do_am_va_ph_chau_xa_lach_02` | 5,4 | Rắc một ít vôi bột rồi tưới đẫm |',
  '| Cà chua | `cam_bien_do_am_va_ph_chau_ca_chua_03` | 7,6 | Trộn thêm compost và xơ dừa |',
].join('\n')

/**
 * The posts in the order they are published, oldest first (the public lists show the newest first). `category` and `tags` are keys of
 * `CATEGORIES` and `TAGS`; `series` of `SERIES`, whose parts are in this order. `en` is the English translation, when there is one.
 */
export const DATASET = [
  {
    slug: POSTS.seriesFirst,
    title: 'Chọn chậu và chỗ đặt cho ban công nhiều nắng',
    excerpt: 'Đo hướng nắng trước khi mua chậu: rau ăn lá và cây ăn quả cần số giờ nắng rất khác nhau.',
    category: 'garden',
    tags: ['soil', 'tools'],
    series: 'balcony',
    content: article(GARDEN, 0, ['Đo nắng trong một ngày', 'Chậu sâu hay chậu rộng', 'Đường thoát nước']),
    en: {
      title: 'Pots and places for a sunny balcony',
      excerpt: 'Count the hours of sun before buying pots: leaves and fruit ask for very different amounts.',
      content: '## Count the sun\n\nWatch the balcony for one day and note the hours of direct sun in each corner.',
    },
  },
  {
    slug: POSTS.long,
    title: 'Đất trồng trong chậu: trộn, theo dõi và cải tạo sau mỗi vụ',
    excerpt: 'Một công thức trộn đất dễ nhớ, cách nhận ra đất đã bí và việc cần làm trước khi gieo vụ mới.',
    category: 'garden',
    tags: ['soil', 'compost', 'water'],
    series: 'balcony',
    cover: 'Một góc ban công với ba chậu đất mới trộn',
    content: longArticle(),
    en: {
      title: 'Soil in pots: mixing, watching and reviving it',
      excerpt: 'A mix that is easy to remember and the signs of soil that has packed down.',
      content: '## The mix\n\nThree parts of clean soil, two of coconut fibre and one of compost.',
    },
  },
  {
    slug: POSTS.wideTable,
    title: 'Bảng theo dõi độ pH của đất',
    excerpt: 'Ghi độ pH của từng chậu mỗi tháng để biết chậu nào cần cải tạo trước.',
    category: 'garden',
    tags: ['soil', 'tools'],
    content: article(GARDEN, 3, ['Đo vào buổi sáng', 'Đọc kết quả'], PH_TABLE),
  },
  {
    slug: 'rua-va-tra-dau-xich',
    title: 'Rửa và tra dầu xích trong hai mươi phút',
    excerpt: 'Bàn chải cũ, một miếng giẻ và đúng loại dầu là đủ để xe đạp bớt kêu.',
    category: 'cycling',
    tags: ['tools'],
    series: 'bicycle',
    content: article(CYCLING, 0, ['Chuẩn bị', 'Rửa xích', 'Tra dầu']),
  },
  {
    slug: POSTS.seriesNoCover,
    title: 'Tưới vừa đủ: đọc độ ẩm thay vì tưới theo giờ',
    excerpt: 'Ngón tay cắm sâu hai đốt nói được nhiều hơn một cái hẹn giờ.',
    category: 'garden',
    tags: ['water', 'compost'],
    series: 'balcony',
    content: article(GARDEN, 6, ['Kiểm tra bằng tay', 'Tưới sáng hay tối', 'Khi đi vắng']),
  },
  {
    slug: POSTS.compost,
    title: 'Ủ phân compost từ rau thừa trong thùng nhỏ',
    excerpt: 'Một thùng có nắp, lá khô và chút kiên nhẫn: không mùi, không ruồi, sau hai tháng có phân.',
    category: 'garden',
    tags: ['compost'],
    content: article(GARDEN, 5, ['Cho gì vào thùng', 'Đảo và chờ', 'Khi nào dùng được']),
    en: {
      title: 'Compost from vegetable scraps in a small bin',
      excerpt: 'A bin with a lid, dry leaves and patience: no smell, and compost after two months.',
      content: '## What goes in\n\nVegetable peels, coffee grounds and twice as much dry leaf.',
    },
  },
  {
    slug: POSTS.gears,
    title: 'Chỉnh derailleur khi xe đạp nhảy líp',
    excerpt: 'Ba con ốc quyết định sợi xích đi đâu; chỉnh từng cái một rồi quay thử.',
    category: 'cycling',
    tags: ['tools'],
    series: 'bicycle',
    content: article(CYCLING, 2, ['Nhận ra lỗi', 'Chỉnh cáp', 'Chỉnh giới hạn']),
  },
  {
    slug: 'thu-hoach-va-giu-giong',
    title: 'Thu hoạch và giữ giống cho vụ sau',
    excerpt: 'Chọn cây khoẻ nhất để lấy hạt, phơi trong bóng râm và ghi ngày lên bao.',
    category: 'garden',
    tags: ['soil'],
    series: 'balcony',
    content: article(GARDEN, 9, ['Hái đúng lúc', 'Phơi và cất hạt']),
  },
  {
    slug: 'bo-dung-cu-toi-thieu',
    title: 'Bộ dụng cụ tối thiểu cho người mới làm vườn',
    excerpt: 'Xẻng nhỏ, bình tưới vòi sen và kéo sạch; phần còn lại mua khi thấy thiếu.',
    category: 'garden',
    tags: ['tools', 'compost'],
    content: article(GARDEN, 2, ['Ba thứ nên có', 'Ba thứ chưa cần']),
  },
  {
    slug: POSTS.script,
    title: 'Một đoạn script nhắc lịch tưới',
    excerpt: 'Đọc số từ cảm biến rồi chỉ nhắc khi đất thật sự khô.',
    category: 'garden',
    tags: ['water', 'compost'],
    content: article(
      GARDEN,
      7,
      ['Đọc cảm biến', 'Gửi lời nhắc'],
      code('python', [
        `def ${CODE_TOKEN}(sensor):`,
        '    # A dry pot is watered for longer.',
        '    level = sensor.read_moisture()',
        '    return 0 if level > 40 else (40 - level) * 2',
      ]),
    ),
  },
  {
    slug: 'va-lop-doc-duong',
    title: 'Vá lốp dọc đường không cần tháo bánh',
    excerpt: 'Miếng vá tự dính và bơm mini đủ đưa bạn về đến nhà.',
    category: 'cycling',
    tags: ['tools', 'compost'],
    content: article(CYCLING, 4, ['Tìm lỗ thủng', 'Dán và bơm']),
  },
]

/** The "Best posts" list, in order. */
export const FEATURED = [POSTS.long, POSTS.compost, 'rua-va-tra-dau-xich']
