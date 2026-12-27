const CATEGORY_VI = {
  abstract: 'Trừu tượng',
  'history painting': 'Tranh lịch sử',
  'history-painting': 'Tranh lịch sử',
  'group portrait': 'Chân dung nhóm',
  'group-portrait': 'Chân dung nhóm',
  religious: 'Tôn giáo',
  mythological: 'Thần thoại',
  'pop art': 'Nghệ thuật đại chúng',
  'pop-art': 'Nghệ thuật đại chúng',
  'mixed media': 'Chất liệu tổng hợp',
  'mixed-media': 'Chất liệu tổng hợp',
  figure: 'Hình thể',
  portrait: 'Chân dung',
  landscape: 'Phong cảnh',
  'self-portrait': 'Chân dung tự họa',
  'genre painting': 'Tranh sinh hoạt',
  'genre-painting': 'Tranh sinh hoạt',
  realism: 'Hiện thực',
  'still life': 'Tĩnh vật',
  'still-life': 'Tĩnh vật',
  architecture: 'Kiến trúc',
  marine: 'Biển cả',
  minimalism: 'Tối giản',
};

const STYLE_VI = {
  impressionism: 'Ấn tượng',
  realism: 'Hiện thực',
  abstract: 'Trừu tượng',
  baroque: 'Baroque',
  'still life': 'Tĩnh vật',
  'still-life': 'Tĩnh vật',
  contemporary: 'Đương đại',
  expressionism: 'Biểu hiện',
  renaissance: 'Phục hưng',
  romanticism: 'Lãng mạn',
  surrealism: 'Siêu thực',
  cubism: 'Lập thể',
  minimalism: 'Tối giản',
  'post-impressionism': 'Hậu Ấn tượng',
  neoplasticism: 'Tân tạo hình',
};

const MEDIUM_VI = {
  oil: 'Sơn dầu',
  'oil on canvas': 'Sơn dầu trên vải toan',
  'oil / acrylic': 'Sơn dầu / Acrylic',
  'oil and gouache': 'Sơn dầu và màu bột Gouache',
  acrylic: 'Màu Acrylic',
  watercolor: 'Màu nước',
  watercolour: 'Màu nước',
  'household gloss': 'Sơn bóng công nghiệp',
  'tempera and pastel': 'Màu keo Tempera và phấn màu',
  tempera: 'Màu keo Tempera',
  pastel: 'Phấn màu',
  gouache: 'Màu bột Gouache',
  ink: 'Mực nho',
  charcoal: 'Than chì',
  pencil: 'Bút chì',
  'mixed media': 'Chất liệu tổng hợp',
};

const SURFACE_VI = {
  canvas: 'Vải toan',
  paper: 'Giấy',
  wood: 'Gỗ',
  'wood panel': 'Bảng gỗ',
  'oak panel': 'Bảng gỗ sồi',
  panel: 'Bảng gỗ',
  cardboard: 'Bìa cứng',
  linen: 'Vải lanh',
  'canvas mounted on a wooden shield': 'Vải toan căng trên khiên gỗ',
};

const NATIONALITY_VI = {
  russian: 'Nga',
  dutch: 'Hà Lan',
  italian: 'Ý',
  japanese: 'Nhật Bản',
  british: 'Anh',
  norwegian: 'Na Uy',
  austrian: 'Áo',
  french: 'Pháp',
  spanish: 'Tây Ban Nha',
  german: 'Đức',
  american: 'Mỹ',
  vietnamese: 'Việt Nam',
  chinese: 'Trung Quốc',
  korean: 'Hàn Quốc',
};

function keyOf(value) {
  return String(value || '').trim().toLowerCase();
}

export function normalizeLang(value) {
  const raw = String(value || '').trim().toLowerCase();
  if (raw.startsWith('vi')) return 'vi';
  return 'en';
}

export function getRequestLang(req) {
  const explicit = req?.query?.lang || req?.get?.('x-lang') || req?.get?.('accept-language');
  return normalizeLang(explicit);
}

export function translateCategoryName(name, slug, lang) {
  if (lang !== 'vi' || !name) return name;
  return CATEGORY_VI[keyOf(slug)] || CATEGORY_VI[keyOf(name)] || name;
}

export function translateStyleName(name, slug, lang) {
  if (lang !== 'vi' || !name) return name;
  return STYLE_VI[keyOf(slug)] || STYLE_VI[keyOf(name)] || name;
}

export function translateMedium(medium, lang) {
  if (lang !== 'vi' || !medium) return medium;
  return MEDIUM_VI[keyOf(medium)] || medium;
}

export function translateSurface(surface, lang) {
  if (lang !== 'vi' || !surface) return surface;
  return SURFACE_VI[keyOf(surface)] || surface;
}

export function translateNationality(nationality, lang) {
  if (lang !== 'vi' || !nationality) return nationality;
  return NATIONALITY_VI[keyOf(nationality)] || nationality;
}

/**
 * Free no-key translator (zero Gemini tokens) used ONLY once when a brand-new
 * painting or artist is created/edited, then stored in MySQL `translations`.
 */
export async function translateTextFree(text, targetLang) {
  const clean = String(text || '').trim();
  if (!clean || !['vi', 'en'].includes(targetLang)) return null;
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${targetLang}&dt=t&q=${encodeURIComponent(clean)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    const data = await res.json();
    if (!Array.isArray(data?.[0])) return null;
    const translated = data[0].map((part) => part?.[0] || '').join('').trim();
    return translated || null;
  } catch {
    return null;
  }
}

export function detectIsVietnamese(text = '') {
  return /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i.test(String(text));
}

export async function buildPaintingTranslations({ description, medium, surface }, existing = {}) {
  const base = existing && typeof existing === 'object' ? { ...existing } : {};
  const vi = { ...(base.vi || {}) };
  const en = { ...(base.en || {}) };

  if (description) {
    const isVi = detectIsVietnamese(description);
    if (isVi) {
      vi.description = description;
      en.description = (await translateTextFree(description, 'en')) || description;
    } else {
      en.description = description;
      vi.description = (await translateTextFree(description, 'vi')) || description;
    }
  }
  if (medium) {
    vi.medium = MEDIUM_VI[keyOf(medium)] || (detectIsVietnamese(medium) ? medium : await translateTextFree(medium, 'vi')) || medium;
    en.medium = detectIsVietnamese(medium) ? ((await translateTextFree(medium, 'en')) || medium) : medium;
  }
  if (surface) {
    vi.surface = SURFACE_VI[keyOf(surface)] || (detectIsVietnamese(surface) ? surface : await translateTextFree(surface, 'vi')) || surface;
    en.surface = detectIsVietnamese(surface) ? ((await translateTextFree(surface, 'en')) || surface) : surface;
  }

  return { ...base, vi, en };
}

export async function buildArtistTranslations({ bio, nationality }, existing = {}) {
  const base = existing && typeof existing === 'object' ? { ...existing } : {};
  const vi = { ...(base.vi || {}) };
  const en = { ...(base.en || {}) };

  if (bio) {
    const isVi = detectIsVietnamese(bio);
    if (isVi) {
      vi.bio = bio;
      en.bio = (await translateTextFree(bio, 'en')) || bio;
    } else {
      en.bio = bio;
      vi.bio = (await translateTextFree(bio, 'vi')) || bio;
    }
  }
  if (nationality) {
    vi.nationality = NATIONALITY_VI[keyOf(nationality)] || (detectIsVietnamese(nationality) ? nationality : await translateTextFree(nationality, 'vi')) || nationality;
    en.nationality = detectIsVietnamese(nationality) ? ((await translateTextFree(nationality, 'en')) || nationality) : nationality;
  }

  return { ...base, vi, en };
}

export function localizeCategory(category, lang) {
  if (!category) return category;
  return {
    ...category,
    name: translateCategoryName(category.name, category.slug, lang),
  };
}

export function localizeStyle(style, lang) {
  if (!style) return style;
  return {
    ...style,
    name: translateStyleName(style.name, style.slug, lang),
  };
}

export function localizeArtist(artist, lang) {
  if (!artist) return artist;
  const tr = artist.translations?.[lang];
  const next = {
    ...artist,
    // Keep artist.name untouched!
    nationality: tr?.nationality || translateNationality(artist.nationality, lang),
    bio: tr?.bio || artist.bio,
  };
  if (Array.isArray(artist.paintings)) {
    next.paintings = artist.paintings.map((p) => localizePainting(p, lang));
  }
  return next;
}

export function localizePainting(painting, lang) {
  if (!painting) return painting;
  const tr = painting.translations?.[lang];
  return {
    ...painting,
    // Keep painting.title untouched!
    description: tr?.description || painting.description,
    medium: tr?.medium || translateMedium(painting.medium, lang),
    surface: tr?.surface || translateSurface(painting.surface, lang),
    category: painting.category ? localizeCategory(painting.category, lang) : painting.category,
    style: painting.style ? localizeStyle(painting.style, lang) : painting.style,
    artist: painting.artist ? localizeArtist(painting.artist, lang) : painting.artist,
  };
}
