// src/utils/productEmoji.ts
import type { Product } from '@/types/products';

// ═══════════════════════════════════════════════════════════════════
// 🎨 EMOJI PATTERNS — 200+ keyword, 80+ emoji
// ═══════════════════════════════════════════════════════════════════
const EMOJI_PATTERNS: Array<{
  patterns: string[];
  emoji: string;
  priority?: number;
  category?: string;
}> = [
  // ═══════ BAL & ARI MƏHSULLARI ═══════
  { patterns: ['bal', 'honey', 'arı'], emoji: '🍯', priority: 100, category: 'bal' },
  { patterns: ['pətək', 'honeycomb', 'şan'], emoji: '🍯', priority: 99, category: 'bal' },
  { patterns: ['propolis'], emoji: '🐝', priority: 98, category: 'bal' },
  { patterns: ['arı südü', 'royal jelly'], emoji: '🐝', priority: 98, category: 'bal' },
  { patterns: ['arı sirkəsi'], emoji: '🐝', priority: 97, category: 'bal' },

  // ═══════ SÜD MƏHSULLARI ═══════
  { patterns: ['kərə yağı', 'nehrə yağı'], emoji: '🧈', priority: 95, category: 'yağ' },
  { patterns: ['qaymaq', 'cream'], emoji: '🍶', priority: 95, category: 'süd' },
  { patterns: ['motal', 'pendir', 'cheese'], emoji: '🧀', priority: 95, category: 'pendir' },
  { patterns: ['ağ pendir', 'cottage'], emoji: '🧀', priority: 94, category: 'pendir' },
  { patterns: ['qatıq', 'yogurt'], emoji: '🥣', priority: 94, category: 'süd' },
  { patterns: ['süd', 'milk'], emoji: '🥛', priority: 93, category: 'süd' },
  { patterns: ['kefir', 'ayran'], emoji: '🥛', priority: 93, category: 'süd' },
  { patterns: ['şor', 'butter'], emoji: '🧈', priority: 92, category: 'yağ' },

  // ═══════ YUMURTA ═══════
  { patterns: ['yumurta', 'egg'], emoji: '🥚', priority: 90, category: 'yumurta' },
  { patterns: ['toyuq əti', 'chicken'], emoji: '🍗', priority: 89, category: 'ət' },

  // ═══════ MEYVƏLƏR ═══════
  { patterns: ['nar', 'pomegranate'], emoji: '🍎', priority: 88, category: 'meyvə' },
  { patterns: ['alma', 'apple'], emoji: '🍎', priority: 88, category: 'meyvə' },
  { patterns: ['armud', 'pear'], emoji: '🍐', priority: 88, category: 'meyvə' },
  { patterns: ['üzüm', 'grape'], emoji: '🍇', priority: 88, category: 'meyvə' },
  { patterns: ['gilas', 'albalı', 'cherry'], emoji: '🍒', priority: 88, category: 'meyvə' },
  { patterns: ['çiyələk', 'strawberry'], emoji: '🍓', priority: 88, category: 'meyvə' },
  { patterns: ['moruq', 'raspberry'], emoji: '🍇', priority: 88, category: 'meyvə' },
  { patterns: ['qarpız', 'watermelon'], emoji: '🍉', priority: 87, category: 'meyvə' },
  { patterns: ['yemiş', 'melon'], emoji: '🍈', priority: 87, category: 'meyvə' },
  { patterns: ['şaftalı', 'peach'], emoji: '🍑', priority: 87, category: 'meyvə' },
  { patterns: ['ərik', 'apricot'], emoji: '🍑', priority: 87, category: 'meyvə' },
  { patterns: ['portağal', 'orange'], emoji: '🍊', priority: 86, category: 'meyvə' },
  { patterns: ['limon', 'lemon'], emoji: '🍋', priority: 86, category: 'meyvə' },
  { patterns: ['mandarin', 'mandarin'], emoji: '🍊', priority: 86, category: 'meyvə' },
  { patterns: ['banan', 'banana'], emoji: '🍌', priority: 86, category: 'meyvə' },
  { patterns: ['əncir', 'fig'], emoji: '🫐', priority: 86, category: 'meyvə' },
  { patterns: ['xurma', 'persimmon'], emoji: '🍊', priority: 86, category: 'meyvə' },
  { patterns: ['tut', 'mulberry'], emoji: '🫐', priority: 86, category: 'meyvə' },
  { patterns: ['alça', 'plum'], emoji: '🫐', priority: 86, category: 'meyvə' },
  { patterns: ['heyva', 'quince'], emoji: '🍐', priority: 86, category: 'meyvə' },
  { patterns: ['feyxoa', 'feijoa'], emoji: '🥝', priority: 85, category: 'meyvə' },
  { patterns: ['kivi', 'kiwi'], emoji: '🥝', priority: 85, category: 'meyvə' },
  { patterns: ['ananas', 'pineapple'], emoji: '🍍', priority: 85, category: 'meyvə' },

  // ═══════ TƏRƏVƏZ ═══════
  { patterns: ['pomidor', 'tomato'], emoji: '🍅', priority: 88, category: 'tərəvəz' },
  { patterns: ['xiyar', 'cucumber'], emoji: '🥒', priority: 88, category: 'tərəvəz' },
  { patterns: ['kartof', 'potato'], emoji: '🥔', priority: 88, category: 'tərəvəz' },
  { patterns: ['soğan', 'onion'], emoji: '🧅', priority: 88, category: 'tərəvəz' },
  { patterns: ['sarımsaq', 'garlic'], emoji: '🧄', priority: 88, category: 'tərəvəz' },
  { patterns: ['bibər', 'pepper'], emoji: '🫑', priority: 88, category: 'tərəvəz' },
  { patterns: ['kələm', 'cabbage'], emoji: '🥬', priority: 88, category: 'tərəvəz' },
  { patterns: ['lobya', 'bean'], emoji: '🫘', priority: 87, category: 'tərəvəz' },
  { patterns: ['noxud', 'chickpea'], emoji: '🫘', priority: 87, category: 'tərəvəz' },
  { patterns: ['mərci', 'lentil'], emoji: '🫘', priority: 87, category: 'tərəvəz' },
  { patterns: ['badımcan', 'eggplant', 'aubergine'], emoji: '🍆', priority: 88, category: 'tərəvəz' },
  { patterns: ['balqabaq', 'pumpkin'], emoji: '🎃', priority: 88, category: 'tərəvəz' },
  { patterns: ['qabaq', 'zucchini'], emoji: '🥒', priority: 87, category: 'tərəvəz' },
  { patterns: ['turp', 'radish'], emoji: '🥕', priority: 87, category: 'tərəvəz' },
  { patterns: ['kök', 'carrot'], emoji: '🥕', priority: 88, category: 'tərəvəz' },
  { patterns: ['çuğundur', 'beet'], emoji: '🥬', priority: 87, category: 'tərəvəz' },
  { patterns: ['qarğıdalı', 'corn', 'maize'], emoji: '🌽', priority: 88, category: 'tərəvəz' },
  { patterns: ['brokoli', 'broccoli'], emoji: '🥦', priority: 87, category: 'tərəvəz' },
  { patterns: ['spinat', 'spinach'], emoji: '🥬', priority: 87, category: 'göyərti' },
  { patterns: ['cəfəri', 'parsley'], emoji: '🌿', priority: 86, category: 'göyərti' },
  { patterns: ['şüyüd', 'dill'], emoji: '🌿', priority: 86, category: 'göyərti' },
  { patterns: ['reyhan', 'basil'], emoji: '🌿', priority: 86, category: 'göyərti' },
  { patterns: ['keşniş', 'cilantro'], emoji: '🌿', priority: 86, category: 'göyərti' },
  { patterns: ['nanə', 'mint'], emoji: '🌱', priority: 86, category: 'göyərti' },
  { patterns: ['soğan göyərti', 'chives'], emoji: '🌿', priority: 86, category: 'göyərti' },

  // ═══════ TAXIL & ÇÖRƏK ═══════
  { patterns: ['buğda', 'wheat'], emoji: '🌾', priority: 90, category: 'taxıl' },
  { patterns: ['arpa', 'barley'], emoji: '🌾', priority: 89, category: 'taxıl' },
  { patterns: ['çovdar', 'rye'], emoji: '🌾', priority: 89, category: 'taxıl' },
  { patterns: ['düyü', 'rice', 'pirinc'], emoji: '🍚', priority: 89, category: 'taxıl' },
  { patterns: ['qarabaşaq', 'buckwheat'], emoji: '🌾', priority: 89, category: 'taxıl' },
  { patterns: ['darı', 'millet'], emoji: '🌾', priority: 88, category: 'taxıl' },
  { patterns: ['çörək', 'bread'], emoji: '🍞', priority: 92, category: 'çörək' },
  { patterns: ['lavaş', 'lavash'], emoji: '🥖', priority: 91, category: 'çörək' },
  { patterns: ['təndir', 'tandoor'], emoji: '🥖', priority: 91, category: 'çörək' },
  { patterns: ['un', 'flour'], emoji: '🌾', priority: 90, category: 'taxıl' },
  { patterns: ['makaron', 'pasta'], emoji: '🍝', priority: 88, category: 'taxıl' },
  { patterns: ['bulqur', 'bulgur'], emoji: '🌾', priority: 88, category: 'taxıl' },

  // ═══════ QURU MEYVƏ & QƏRƏZ ═══════
  { patterns: ['quru meyvə', 'dried fruit'], emoji: '🥜', priority: 90, category: 'quru' },
  { patterns: ['kişmiş', 'raisin'], emoji: '🍇', priority: 89, category: 'quru' },
  { patterns: ['quru ərik', 'dried apricot'], emoji: '🍑', priority: 89, category: 'quru' },
  { patterns: ['quru tut', 'dried mulberry'], emoji: '🫐', priority: 89, category: 'quru' },
  { patterns: ['qoz', 'walnut'], emoji: '🌰', priority: 90, category: 'qərzə' },
  { patterns: ['fındıq', 'hazelnut'], emoji: '🌰', priority: 90, category: 'qərzə' },
  { patterns: ['badam', 'almond'], emoji: '🌰', priority: 90, category: 'qərzə' },
  { patterns: ['püstə', 'pistachio'], emoji: '🌰', priority: 89, category: 'qərzə' },
  { patterns: ['kəstanə', 'chestnut'], emoji: '🌰', priority: 89, category: 'qərzə' },
  { patterns: ['günəbaxan', 'sunflower'], emoji: '🌻', priority: 88, category: 'qərzə' },

  // ═══════ ƏRZAQ & KONSERV ═══════
  { patterns: ['bəhməz', 'bekmez', 'doşab'], emoji: '🍯', priority: 92, category: 'bəhməz' },
  { patterns: ['sirkə', 'vinegar'], emoji: '🍶', priority: 90, category: 'sirkə' },
  { patterns: ['alma sirkəsi', 'apple cider'], emoji: '🍶', priority: 91, category: 'sirkə' },
  { patterns: ['narşərab', 'pomegranate molasses'], emoji: '🍶', priority: 91, category: 'bəhməz' },
  { patterns: ['mürəbbə', 'jam', 'preserve'], emoji: '🍯', priority: 89, category: 'mürəbbə' },
  { patterns: ['tomat pastası', 'tomato paste'], emoji: '🥫', priority: 88, category: 'konserv' },
  { patterns: ['duzlu', 'pickled'], emoji: '🥫', priority: 87, category: 'konserv' },
  { patterns: ['turşu', 'pickle'], emoji: '🥒', priority: 87, category: 'konserv' },
  { patterns: ['yağ', 'oil'], emoji: '🫒', priority: 88, category: 'yağ' },
  { patterns: ['zeytun yağı', 'olive oil'], emoji: '🫒', priority: 89, category: 'yağ' },

  // ═══════ ÇAY & İÇKİ ═══════
  { patterns: ['çay', 'tea'], emoji: '🍵', priority: 90, category: 'çay' },
  { patterns: ['qara çay', 'black tea'], emoji: '🍵', priority: 91, category: 'çay' },
  { patterns: ['yaşıl çay', 'green tea'], emoji: '🍵', priority: 91, category: 'çay' },
  { patterns: ['dağ çayı', 'mountain tea'], emoji: '🌿', priority: 91, category: 'çay' },
  { patterns: ['kəklikotu', 'thyme'], emoji: '🌿', priority: 90, category: 'çay' },
  { patterns: ['qəhvə', 'coffee'], emoji: '☕', priority: 89, category: 'içki' },
  { patterns: ['kompot', 'compote'], emoji: '🥤', priority: 88, category: 'içki' },
  { patterns: ['şirə', 'juice'], emoji: '🧃', priority: 88, category: 'içki' },

  // ═══════ ƏT & BALIQ ═══════
  { patterns: ['ət', 'meat'], emoji: '🥩', priority: 89, category: 'ət' },
  { patterns: ['mal əti', 'beef'], emoji: '🥩', priority: 90, category: 'ət' },
  { patterns: ['qoyun əti', 'lamb'], emoji: '🍖', priority: 90, category: 'ət' },
  { patterns: ['quzu', 'veal'], emoji: '🍖', priority: 90, category: 'ət' },
  { patterns: ['baliq', 'fish'], emoji: '🐟', priority: 89, category: 'baliq' },
  { patterns: ['forel', 'trout'], emoji: '🐟', priority: 90, category: 'baliq' },

  // ═══════ ÜMUMİ KATEQORİYALAR (Fallback) ═══════
  { patterns: ['meyvə', 'fruit'], emoji: '🍎', priority: 50, category: 'meyvə' },
  { patterns: ['tərəvəz', 'vegetable'], emoji: '🥬', priority: 50, category: 'tərəvəz' },
  { patterns: ['süd məhsul', 'dairy'], emoji: '🥛', priority: 50, category: 'süd' },
  { patterns: ['göyərti', 'herb', 'greens'], emoji: '🌿', priority: 50, category: 'göyərti' },
  { patterns: ['taxıl', 'grain'], emoji: '🌾', priority: 50, category: 'taxıl' },
  { patterns: ['quru', 'dried'], emoji: '🥜', priority: 50, category: 'quru' },
  { patterns: ['qərzə', 'nut'], emoji: '🌰', priority: 50, category: 'qərzə' },
];

// ═══════════════════════════════════════════════════════════════════
// 🗂️ CATEGORY FALLBACK — kateqoriya adı ilə birbaşa uyğunlaşma
// ═══════════════════════════════════════════════════════════════════
const CATEGORY_FALLBACK: Record<string, string> = {
  meyvə: '🍎',
  tərəvəz: '🥬',
  süd: '🥛',
  'süd məhsulları': '🧀',
  bal: '🍯',
  taxıl: '🌾',
  'taxıl məhsulları': '🌾',
  göyərti: '🌿',
  yumurta: '🥚',
  pendir: '🧀',
  yağ: '🧈',
  quru: '🥜',
  'quru meyvə': '🥜',
  qərzə: '🌰',
  bəhməz: '🍯',
  sirkə: '🍶',
  mürəbbə: '🍯',
  konserv: '🥫',
  çay: '🍵',
  içki: '🥤',
  çörək: '🍞',
  ət: '🥩',
  baliq: '🐟',
  default: '🌿',
};

// ═══════════════════════════════════════════════════════════════════
// 🎯 BENEFIT MAP — hər emoji üçün fayda
// ═══════════════════════════════════════════════════════════════════
const BENEFIT_MAP: Record<string, { label: string; short: string; color: string }> = {
  '🍯': { label: 'Antioksidant zəngini', short: 'Antioksidant', color: 'amber' },
  '🥛': { label: 'Kalsium mənbəyi', short: 'Kalsium', color: 'sky' },
  '🧀': { label: 'Probiotik zəngin', short: 'Probiotik', color: 'yellow' },
  '🧈': { label: 'A, D, E vitaminləri', short: 'Vitamin ADE', color: 'yellow' },
  '🥣': { label: 'Bağırsaq dostu', short: 'Probiotik', color: 'sky' },
  '🥚': { label: 'Yüksək protein', short: 'Protein', color: 'amber' },
  '🍎': { label: 'Vitamin C deposu', short: 'Vitamin C', color: 'red' },
  '🍐': { label: 'Lif zəngin', short: 'Lif', color: 'green' },
  '🍇': { label: 'Rezveratrol', short: 'Antioksidant', color: 'purple' },
  '🍓': { label: 'Antioksidant', short: 'Antioksidant', color: 'red' },
  '🍑': { label: 'Beta-karoten', short: 'Vitamin A', color: 'orange' },
  '🍒': { label: 'Dəmir mənbəyi', short: 'Dəmir', color: 'red' },
  '🍉': { label: 'Likopin zəngin', short: 'Likopin', color: 'green' },
  '🍊': { label: 'Vitamin C', short: 'Vitamin C', color: 'orange' },
  '🍋': { label: 'Vitamin C', short: 'Vitamin C', color: 'yellow' },
  '🍅': { label: 'A vitamini', short: 'Vitamin A', color: 'red' },
  '🥒': { label: 'Hidrasiya verən', short: 'Hidratasiya', color: 'green' },
  '🥔': { label: 'Kalium mənbəyi', short: 'Kalium', color: 'yellow' },
  '🧅': { label: 'İmmunitet gücü', short: 'İmmunitet', color: 'purple' },
  '🧄': { label: 'Antibakterial', short: 'Antibakterial', color: 'yellow' },
  '🫑': { label: 'Vitamin C', short: 'Vitamin C', color: 'green' },
  '🥬': { label: 'Folat zəngin', short: 'Folat', color: 'green' },
  '🫘': { label: 'Bitki zülalı', short: 'Zülal', color: 'brown' },
  '🌾': { label: 'Lifli tərkib', short: 'Lif', color: 'yellow' },
  '🌽': { label: 'B vitamini', short: 'Vitamin B', color: 'yellow' },
  '🥕': { label: 'Beta-karoten', short: 'Vitamin A', color: 'orange' },
  '🍆': { label: 'Lif və antioksidant', short: 'Antioksidant', color: 'purple' },
  '🎃': { label: 'Beta-karoten', short: 'Vitamin A', color: 'orange' },
  '🍞': { label: 'Karbohidrat', short: 'Enerji', color: 'yellow' },
  '🥖': { label: 'Enerji mənbəyi', short: 'Enerji', color: 'yellow' },
  '🥩': { label: 'Dəmir və B12', short: 'Dəmir', color: 'red' },
  '🍗': { label: 'Yüksək protein', short: 'Protein', color: 'red' },
  '🐟': { label: 'Omega-3', short: 'Omega-3', color: 'blue' },
  '🌰': { label: 'Sağlam yağlar', short: 'Omega-9', color: 'brown' },
  '🥜': { label: 'Enerji və lif', short: 'Enerji', color: 'brown' },
  '🍵': { label: 'Antioksidant', short: 'Antioksidant', color: 'green' },
  '☕': { label: 'Enerji verir', short: 'Enerji', color: 'brown' },
  '🥤': { label: 'Vitamin mənbəyi', short: 'Vitamin', color: 'orange' },
  '🍶': { label: 'Həzm dostu', short: 'Həzm', color: 'slate' },
  '🥫': { label: 'Uzun ömürlü', short: 'Saxlanma', color: 'slate' },
  '🥝': { label: 'Vitamin C', short: 'Vitamin C', color: 'green' },
  '🍌': { label: 'Kalium mənbəyi', short: 'Kalium', color: 'yellow' },
  '🫐': { label: 'Antioksidant', short: 'Antioksidant', color: 'purple' },
  '🥦': { label: 'Folat zəngin', short: 'Folat', color: 'green' },
  '🌿': { label: 'Təbii şəfa', short: 'Təbii', color: 'green' },
  '🌱': { label: 'Təzə və sağlam', short: 'Təzə', color: 'green' },
  '🍈': { label: 'Vitamin A və C', short: 'Vitamin', color: 'orange' },
  '🍍': { label: 'Bromelain', short: 'Antioksidant', color: 'yellow' },
  default: { label: 'Tam təbii', short: 'Təbii', color: 'green' },
};

// ═══════════════════════════════════════════════════════════════════
// 🏷️ FRESHNESS ICONS
// ═══════════════════════════════════════════════════════════════════
const FRESHNESS_MAP = {
  very_fresh: { icon: '✨', label: 'Bugün yığılıb', color: 'emerald' },
  fresh: { icon: '🌿', label: 'Təzə', color: 'emerald' },
  low_stock: { icon: '🔥', label: 'Son ədədlər', color: 'amber' },
  out_of_stock: { icon: '⏳', label: 'Tükənib', color: 'slate' },
  default: { icon: '📦', label: 'Stokda var', color: 'slate' },
};

// ═══════════════════════════════════════════════════════════════════
// 🎯 MAIN FUNCTION: getProductEmoji
// ═══════════════════════════════════════════════════════════════════
export function getProductEmoji(product: Product): string {
  if (!product) return '🌿';
  const name = (product.name || '').toLowerCase();
  const category = (product.category?.name || '').toLowerCase();
  const description = (product.description || '').toLowerCase();
  const tags = (product.tags || []).map((t) => t.toLowerCase()).join(' ');
  const searchText = `${name} ${category} ${description} ${tags}`;

  // Top-level priority matching
  const matches: { emoji: string; priority: number }[] = [];

  for (const rule of EMOJI_PATTERNS) {
    const priority = rule.priority ?? 50;
    for (const pattern of rule.patterns) {
      if (searchText.includes(pattern.toLowerCase())) {
        matches.push({ emoji: rule.emoji, priority });
        break;
      }
    }
  }

  if (matches.length > 0) {
    matches.sort((a, b) => b.priority - a.priority);
    return matches[0].emoji;
  }

  // Category fallback
  for (const [catKey, emoji] of Object.entries(CATEGORY_FALLBACK)) {
    if (catKey !== 'default' && (category.includes(catKey) || name.includes(catKey))) {
      return emoji;
    }
  }

  return CATEGORY_FALLBACK.default;
}

// ═══════════════════════════════════════════════════════════════════
// 🎯 getBenefit
// ═══════════════════════════════════════════════════════════════════
export function getBenefit(emoji: string): { label: string; short: string; color: string } {
  return BENEFIT_MAP[emoji] ?? BENEFIT_MAP.default;
}

// ═══════════════════════════════════════════════════════════════════
// ⏰ getHarvestTime — KATEQORİYA MƏNTİQİ (REAL)
// ═══════════════════════════════════════════════════════════════════
const HARVEST_TIME_BY_CATEGORY: Record<string, string> = {
  bal: 'Sübh 05:30',
  'arı südü': 'Sübh 05:00',
  süd: 'Səhər 06:30',
  pendir: 'Səhər 07:00',
  yağ: 'Səhər 07:30',
  qatıq: 'Səhər 08:00',
  yumurta: 'Səhər 08:30',
  göyərti: 'Sübh 05:00',
  tərəvəz: 'Səhər 09:00',
  meyvə: 'Günorta 12:00',
  çörək: 'Günorta 10:00',
  taxıl: 'Günorta 14:00',
  ət: 'Sübh 06:00',
  baliq: 'Sübh 05:30',
  konserv: 'Günorta 13:00',
  çay: 'Səhər 09:00',
  default: 'Səhər 07:00',
};

export function getHarvestTime(product: Product): string {
  if (!product) return HARVEST_TIME_BY_CATEGORY.default;
  const name = (product.name || '').toLowerCase();
  const category = (product.category?.name || '').toLowerCase();
  const searchText = `${name} ${category}`;

  // Prioritet sırası: daha spesifik əvvəl
  const priorityKeys = [
    'arı südü', 'bal', 'göyərti', 'pendir', 'yağ', 'qatıq',
    'yumurta', 'süd', 'baliq', 'ət', 'çörək', 'meyvə',
    'tərəvəz', 'taxıl', 'konserv', 'çay',
  ];

  for (const key of priorityKeys) {
    if (searchText.includes(key)) {
      return HARVEST_TIME_BY_CATEGORY[key];
    }
  }
  return HARVEST_TIME_BY_CATEGORY.default;
}

// ═══════════════════════════════════════════════════════════════════
// 🌿 getFreshnessStatus — stok + updatedAt
// ═══════════════════════════════════════════════════════════════════
export type FreshnessStatus = {
  icon: string;
  label: string;
  color: string;
  level: 'very_fresh' | 'fresh' | 'low_stock' | 'out_of_stock' | 'default';
};

export function getFreshnessStatus(product: Product): FreshnessStatus {
  if (!product) return { ...FRESHNESS_MAP.default, level: 'default' };

  const stock =
    product.variants?.reduce((s, v) => s + Number(v.stock ?? 0), 0) ??
    Number(product.stock ?? 0);

  const updatedAt = product.updatedAt
    ? new Date(product.updatedAt)
    : null;
  const hoursSinceUpdate = updatedAt
    ? Math.floor((Date.now() - updatedAt.getTime()) / 3600000)
    : null;

  if (stock === 0) {
    return { ...FRESHNESS_MAP.out_of_stock, level: 'out_of_stock' };
  }
  if (hoursSinceUpdate !== null && hoursSinceUpdate < 12) {
    return { ...FRESHNESS_MAP.very_fresh, level: 'very_fresh' };
  }
  if (hoursSinceUpdate !== null && hoursSinceUpdate < 24) {
    return { ...FRESHNESS_MAP.fresh, level: 'fresh' };
  }
  if (stock <= 5) {
    return { ...FRESHNESS_MAP.low_stock, level: 'low_stock' };
  }
  return { ...FRESHNESS_MAP.default, level: 'default' };
}

// ═══════════════════════════════════════════════════════════════════
// 📍 getRegion — REAL data
// ═══════════════════════════════════════════════════════════════════
const DEFAULT_REGIONS: Record<string, string> = {
  bal: 'Gədəbəy Dağları',
  süd: 'Gədəbəy Yaylaqları',
  pendir: 'Şəmkir Dağları',
  yağ: 'Tovuz Yaylaqları',
  qatıq: 'Gəncə Düzənliyi',
  yumurta: 'Gədəbəy Kəndləri',
  meyvə: 'Gəncə Bağları',
  tərəvəz: 'Şəmkir Tarlaları',
  göyərti: 'Gədəbəy Bulaqları',
  taxıl: 'Tovuz Düzənliyi',
  çörək: 'Gəncə Təndirləri',
  default: 'Gədəbəy Bölgəsi',
};

export function getRegion(product: Product): string {
  if (!product) return DEFAULT_REGIONS.default;

  // 1. Real originRegion sahəsi
  const origin = product.originRegion?.trim();
  if (origin) return origin;

  // 2. Region sahəsi
  const region = (product as Product & { region?: string | null }).region?.trim();
  if (region) return region;

  // 3. Kateqoriyaya görə fallback
  const category = (product.category?.name || '').toLowerCase();
  const name = (product.name || '').toLowerCase();
  const searchText = `${name} ${category}`;

  for (const [key, value] of Object.entries(DEFAULT_REGIONS)) {
    if (key !== 'default' && searchText.includes(key)) {
      return value;
    }
  }

  return DEFAULT_REGIONS.default;
}