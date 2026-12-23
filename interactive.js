// Shills Professional Storefront (Zepto UI Architecture)
(function () {
  'use strict';

  const state = {
    cart: JSON.parse(localStorage.getItem('shills_cart') || '{}'),
    couponCode: localStorage.getItem('shills_coupon') || '',
    location: localStorage.getItem('shills_location') || 'Mumbai 400001, Maharashtra',
    user: JSON.parse(localStorage.getItem('shills_user') || 'null'),
    products: [],
    categories: [],
    homeContainer: null,
    spaContainer: null,
    activeSort: 'relevance'
  };

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtPrice(val) {
    const num = Number(val);
    if (!Number.isFinite(num)) return String(val || '0');
    return num.toLocaleString('en-IN');
  }

  function matchProducts(rawQuery) {
    const q = (rawQuery || '').trim().toLowerCase();
    if (!q) return state.products.slice(0, 20);

    const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    const qNorm = norm(q);
    const tokens = q.split(/\s+/).map(t => t.replace(/[^a-z0-9]/g, '')).filter(t => t.length >= 2);
    const isGelPolishQuery = q.includes('gel polish') || q === 'gelpolish';
    const accessoryWords = ['lamp', 'magnet', 'brush', 'file', 'filer', 'buffer', 'tip', 'tips', 'clip', 'clips', 'remover', 'wipe', 'wipes', 'holder', 'stand', 'arm', 'rest', 'tray', 'tweezer', 'nipper', 'pusher', 'cutter', 'drill', 'bit', 'bits', 'sticker', 'foil', 'glue', 'adhesive', 'practice', 'display', 'palette', 'swatch', 'cleaner', 'dusting', 'dusitng', 'desk'];

    const exactPrimary = [];
    const tokenPrimary = [];

    for (const p of state.products) {
      const name = String(p.name || '').toLowerCase();
      const brand = String(p.brand || '').toLowerCase();
      const section = String(p.section || '').toLowerCase();
      const varStr = (p.variants || []).map(v => `${v.label || ''} ${v.name || ''}`).join(' ').toLowerCase();
      const primary = `${name} ${brand} ${section} ${varStr}`;
      const primaryCompact = norm(primary);
      const nameCompact = norm(name);

      // For "gel polish" queries, exclude hardware/accessories/tools so only polishes & sets show
      if (isGelPolishQuery) {
        const isAccessory = accessoryWords.some(w => new RegExp(`\\b${w}\\b`, 'i').test(name));
        const looksLikePolish = /polish|cat\s*eye|gel\s*paint|spider\s*gel|liner\s*gel|builder\s*gel|poly\s*gel|base\s*coat|top\s*coat|spg[- ]?\d+/i.test(`${name} ${varStr}`);
        if (isAccessory && !/set|kit|polish/i.test(name)) continue;
        if (isAccessory && /lamp|magnet|brush|clip|tip|file|buffer|remover|wipe|arm|rest|drill|dust/i.test(name)) continue;
        if (!looksLikePolish) continue;
        if (primary.includes('gel polish') || primary.includes('gel nail polish') || section === 'gel polish' || section === 'cat eye & glitters') {
          exactPrimary.push(p);
        }
        continue;
      }

      if (primary.includes(q) || (qNorm.length >= 3 && (primaryCompact.includes(qNorm) || nameCompact.includes(qNorm)))) {
        exactPrimary.push(p);
        continue;
      }

      if (tokens.length > 1) {
        const allInPrimary = tokens.every(t => primary.includes(t) || primaryCompact.includes(t));
        if (allInPrimary) {
          tokenPrimary.push(p);
        }
      }
    }

    // Never fall back to loose description matching for product-type queries (e.g. "lipstick")
    return [...exactPrimary, ...tokenPrimary];
  }

  function saveCart() {
    localStorage.setItem('shills_cart', JSON.stringify(state.cart));
    updateCartUI();
  }

  function getCartCount() {
    return Object.values(state.cart).reduce((sum, item) => sum + (item.quantity || 0), 0);
  }

  function getCartTotal() {
    return Object.values(state.cart).reduce((sum, item) => sum + ((item.price || 0) * (item.quantity || 0)), 0);
  }

  function showToast(msg) {
    const existing = document.querySelector('.zepto-toast');
    if (existing) existing.remove();
    const toast = document.createElement('div');
    toast.className = 'zepto-toast';
    toast.innerHTML = `<span>✓</span><span>${esc(msg)}</span>`;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 2400);
  }

  function findProductByUrl(url) {
    if (!url) return null;
    const clean = url.replace(/^https?:\/\/[^/]+/, '');
    return state.products.find(p => p.url === clean || clean.includes(p.url) || p.url.includes(clean));
  }

  // --- Variant & Color Swatch System Helpers ---
  function isColorVariant(label) {
    const l = (label || '').toLowerCase();
    if (/^(spg|spn|spc|m\d|a\d)\b|spg-\d+|spn-?\d+/i.test(l)) return true;
    const colorWords = ['black', 'white', 'pink', 'red', 'blue', 'green', 'gold', 'silver', 'rose', 'coral', 'nude', 'coffee', 'camel', 'banana', 'smokey', 'bronze', 'lavender', 'lily', 'lemon', 'berry', 'fairy', 'bud', 'lotus', 'rosy', 'plum', 'aqua', 'charcoal', 'copper', 'aloe', 'cucumber', 'shade', 'glitter', 'sparkle'];
    return colorWords.some(w => l.includes(w));
  }

  function getVariantColor(label) {
    if (!label) return '#e4e4e7';
    if (/^#|^rgb|^hsl|^linear-gradient/i.test(label)) return label;
    const l = label.toLowerCase().trim();
    const known = {
      'black': '#111111',
      'dark brown': '#3e2723',
      'brown': '#5d4037',
      'white': '#ffffff',
      'white sand': '#fdfbf7',
      'natural': '#f3d5b5',
      'clear': 'linear-gradient(135deg, rgba(255,255,255,0.9), rgba(220,225,235,0.7))',
      'clear coffee': '#795548',
      'milk white': '#fffdf5',
      'camel': '#c19a6b',
      'clear nude': '#eec0a8',
      'pink': '#f472b6',
      'warm pink': '#f43f5e',
      'pink plum': '#be185d',
      'pink-fry': '#fb7185',
      'bud': '#fb7185',
      'fairy': '#f43f5e',
      'lotus': '#e879f9',
      'pinky': '#f9a8d4',
      'rosy': '#9d174d',
      'banana': '#fef08a',
      'blue': '#2563eb',
      'green': '#16a34a',
      'gold': 'linear-gradient(135deg, #fef08a, #d97706, #b45309)',
      'gold sky': 'linear-gradient(135deg, #fef08a, #eab308, #b45309)',
      'rose gold': 'linear-gradient(135deg, #fecdd3, #fb7185, #be123c)',
      'silver': 'linear-gradient(135deg, #f8fafc, #cbd5e1, #94a3b8)',
      'smokey': '#475569',
      'bronzing': 'linear-gradient(135deg, #fde68a, #b45309, #78350f)',
      'copper': 'linear-gradient(135deg, #fed7aa, #ea580c, #9a3412)',
      'lavender': '#c084fc',
      'lily': '#f472b6',
      'lemon': '#facc15',
      'rose': '#f43f5e',
      'aloe vera': '#4ade80',
      'aqua': '#22d3ee',
      'charcoal': '#334155',
      'cucumber': '#a3e635',
      'spg-061': '#aebaae',
      'spg-062': '#9d7375',
      'spg-063': '#748773',
      'spg-064': '#b07d83',
      'spg-065': '#645362',
      'spg-066': '#3e283b',
      'spg-121': '#f8fafc',
      'spg-122': '#e08a74',
      'spg-123': '#f5d0b5',
      'spg-124': '#e8beac',
      'spg-125': '#e2b49a',
      'spg-126': '#fecdd3',
      'spg-133': '#f3e5c8',
      'spg-134': '#ecd2b4',
      'spg-135': '#e5c1a1',
      'spg-136': '#d9a78b',
      'spg-217': 'linear-gradient(135deg, #f8fafc, #cbd5e1, #94a3b8)',
      'spg-218': 'linear-gradient(135deg, #fecdd3, #fb7185, #be123c)',
      'spg-219': 'linear-gradient(135deg, #fbcfe8, #c084fc, #60a5fa)',
      'spg-220': 'linear-gradient(135deg, #fed7aa, #f43f5e, #7c3aed)',
      'spg-226': 'linear-gradient(135deg, #f8fafc, #cbd5e1, #94a3b8)',
      'spg-227': 'linear-gradient(135deg, #e2e8f0, #94a3b8, #64748b)',
      'spg-229': 'linear-gradient(135deg, #f1f5f9, #cbd5e1, #94a3b8)',
      'spg-230': 'linear-gradient(135deg, #ffffff, #e2e8f0, #cbd5e1)',
      'spg-237': 'linear-gradient(135deg, #fef08a, #eab308, #ca8a04)',
      'spg-238': 'linear-gradient(135deg, #fde68a, #f59e0b, #d97706)',
      'spg-241': '#bd484f',
      'spg-242': '#a5383f',
      'spg-251': 'linear-gradient(135deg, #fde68a, #f5b873, #fffbeb)',
      'spg-252': '#d0d5d9',
      'spg-260': 'linear-gradient(135deg, #fbcfe8, #c084fc, #60a5fa)',
      'spg-261': 'linear-gradient(135deg, #fed7aa, #f43f5e, #7c3aed)',
      'spg-267': 'linear-gradient(135deg, #34d399, #059669, #064e3b)',
      'spg-268': 'linear-gradient(135deg, #fecdd3, #fb7185, #be123c)'
    };
    if (known[l]) return known[l];

    const spgMatch = l.match(/spg-?(\d+)/i);
    if (spgMatch) {
      const num = parseInt(spgMatch[1], 10);
      if (num >= 60 && num <= 75) {
        const reds = ['#b91c1c', '#dc2626', '#991b1b', '#7f1d1d', '#be123c', '#e11d48', '#881337', '#9f1239'];
        return reds[(num - 60) % reds.length];
      }
      if (num >= 120 && num <= 132) {
        const nudes = ['#fbcfe8', '#f472b6', '#fda4af', '#fb7185', '#f5d0b5', '#e8beac', '#e2b49a', '#fecdd3'];
        return nudes[(num - 120) % nudes.length];
      }
      if (num >= 133 && num <= 216) {
        const vibrants = ['#6b21a8', '#7c3aed', '#9333ea', '#4f46e5', '#1d4ed8', '#0284c7', '#0f766e', '#047857', '#b45309', '#c2410c', '#be185d', '#831843'];
        return vibrants[(num - 133) % vibrants.length];
      }
      if (num >= 217 && num <= 240) {
        const glitters = [
          'linear-gradient(135deg, #fde68a, #f59e0b, #ec4899)',
          'linear-gradient(135deg, #fbcfe8, #c084fc, #60a5fa)',
          'linear-gradient(135deg, #fed7aa, #f43f5e, #7c3aed)',
          'linear-gradient(135deg, #e2e8f0, #94a3b8, #cbd5e1)',
          'linear-gradient(135deg, #fef08a, #ca8a04, #ea580c)'
        ];
        return glitters[(num - 217) % glitters.length];
      }
      const hues = [345, 350, 0, 10, 25, 330, 315, 280, 260, 220, 170, 140, 45];
      const hue = hues[num % hues.length];
      const sat = 70 + (num % 25);
      const light = 38 + (num % 24);
      return `hsl(${hue}, ${sat}%, ${light}%)`;
    }

    const spnMatch = l.match(/spn-?(\d+)/i);
    if (spnMatch) {
      const num = parseInt(spnMatch[1], 10);
      const spnPalette = ['#e11d48', '#be185d', '#9333ea', '#6366f1', '#0284c7', '#0d9488', '#ea580c', '#eab308', '#ec4899', '#f43f5e'];
      return spnPalette[num % spnPalette.length];
    }

    let hash = 0;
    for (let i = 0; i < l.length; i++) hash = (hash << 5) - hash + l.charCodeAt(i);
    const hue = Math.abs(hash) % 360;
    return `hsl(${hue}, 65%, 45%)`;
  }

  function getShadeName(label) {
    const l = (label || '').trim();
    const descriptors = {
      'spg-061': 'Sage Olive Green',
      'spg-062': 'Dusty Rose Mauve',
      'spg-063': 'Eucalyptus Green',
      'spg-064': 'Warm Berry Rose',
      'spg-065': 'Smoky Mauve Plum',
      'spg-066': 'Velvet Blackberry',
      'spg-121': 'Crystal Clear Glass',
      'spg-122': 'Coral Nude Jelly',
      'spg-123': 'Soft Cashmere',
      'spg-124': 'Silk Peony',
      'spg-125': 'Warm Nude Veil',
      'spg-126': 'Sweet Almond Rose',
      'spg-133': 'Deep Wine Plum',
      'spg-134': 'Black Cherry Crimson',
      'spg-135': 'Midnight Violet',
      'spg-136': 'Berry Sangria',
      'spg-217': 'Champagne Shimmer Glitter',
      'spg-218': 'Rose Gold Shimmer',
      'spg-219': 'Diamond Holographic',
      'spg-220': 'Cosmic Starlight',
      'spg-226': 'Sparkling Silver',
      'spg-227': 'Chrome Platinum',
      'spg-229': 'Metallic Foil Silver',
      'spg-230': 'Pure Platinum Effect',
      'spg-237': 'Shiny Diamond Shimmer',
      'spg-238': 'Sparkling Crystal Diamond',
      'spg-241': 'Crimson Berry',
      'spg-242': 'Ruby Red',
      'spg-251': 'Snowflake Shimmer',
      'spg-252': 'Frosted Ice White',
      'spg-260': 'Laser Holographic Rose',
      'spg-261': 'Laser Holographic Mauve',
      'spg-267': 'Fireworks Rose Glitter',
      'spg-268': 'Fireworks Wine Shimmer',
      'bud': 'Soft Coral Peach',
      'fairy': 'Ethereal Rose Blush',
      'lotus': 'Lotus Bloom Pink',
      'pinky': 'Sweet Candy Pink',
      'rosy': 'Vintage Rose Plum',
      'banana': 'Translucent Banana Glow',
      'warm pink': 'Soft Rose Radiance',
      'white': 'Pure HD Translucent'
    };
    const key = l.toLowerCase();
    if (descriptors[key]) return descriptors[key];
    if (/^spg/i.test(l)) return `Shade ${l.toUpperCase()}`;
    if (/^spn/i.test(l)) return `Design ${l.toUpperCase()}`;
    return l;
  }

  function addToCart(prod, delta, selectedVariant) {
    if (!prod) return;
    const variant = selectedVariant || prod._activeVariant || (prod.variants && prod.variants[0]) || null;
    const hasMultipleVariants = prod.variants && prod.variants.length > 1;
    const varKey = (hasMultipleVariants && variant) ? `__${variant.label}` : '';
    const id = (prod.url || prod.id || prod.name) + varKey;
    const cur = state.cart[id] ? state.cart[id].quantity : 0;
    const next = cur + delta;
    if (next <= 0) {
      delete state.cart[id];
    } else {
      const vPrice = variant && variant.price ? Number(variant.price) : (Number(prod.price) || 199);
      const vMrp = variant && variant.mrp ? Number(variant.mrp) : (Number(prod.mrp) || vPrice);
      state.cart[id] = {
        id: id,
        prodUrl: prod.url || '',
        url: prod.url || id,
        name: prod.name,
        variantLabel: (hasMultipleVariants && variant) ? `${variant.label} • ${getShadeName(variant.label)}` : '',
        brand: prod.brand || 'Shills Professional',
        price: vPrice,
        mrp: vMrp,
        weight: (variant && variant.label) ? variant.label : (prod.weight || '1 Unit'),
        image: (variant && variant.image) ? variant.image : (prod.image || ''),
        quantity: next
      };
    }
    saveCart();
  }

  async function loadCatalog() {
    try {
      const res = await fetch('/catalog.json');
      if (res.ok) {
        const data = await res.json();
        state.products = data.products || [];
        state.categories = data.categories || [];
      }
    } catch (e) {}
  }

  function ensureContainers() {
    state.homeContainer = document.getElementById('shills-home-root');
    const shell = document.querySelector('.min-h-screen');
    const footer = document.querySelector('footer');
    let spa = document.getElementById('zepto-spa-view');
    if (!spa && shell && footer) {
      spa = document.createElement('div');
      spa.id = 'zepto-spa-view';
      spa.style.display = 'none';
      shell.insertBefore(spa, footer);
    }
    state.spaContainer = spa;
  }

  function setActiveMenuTab(label) {
    const cleanLabel = (label || '').replace(/[▾▼]/g, '').trim().toLowerCase();
    document.querySelectorAll('.__8pvtm').forEach(btn => {
      const txt = btn.textContent.replace(/[▾▼]/g, '').trim().toLowerCase();
      const span = btn.querySelector('.c2zll');
      const bar = btn.querySelector('.mh28o');
      if (cleanLabel && txt === cleanLabel) {
        btn.classList.add('zp-tab-active');
        if (span) span.style.color = '#111111';
        if (bar) { bar.style.opacity = '1'; bar.style.backgroundColor = '#111111'; }
      } else {
        btn.classList.remove('zp-tab-active');
        if (span) span.style.color = '#64748b';
        if (bar) { bar.style.opacity = '0'; }
      }
    });
  }

  function renderCtaControl(prod, fullWidth) {
    const inCart = state.cart[prod.url];
    const qty = inCart ? inCart.quantity : 0;
    if (qty > 0) {
      return `
        <div class="qty-stepper" ${fullWidth ? 'style="flex: 1; justify-content: center; gap: 28px; padding: 0.8rem; font-size: 1.05rem;"' : ''} data-stepper-url="${esc(prod.url)}">
          <button type="button" class="zp-qty-dec" data-url="${esc(prod.url)}" ${fullWidth ? 'style="font-size: 1.4rem;"' : ''}>−</button>
          <span>${fullWidth ? `${qty} in Cart` : qty}</span>
          <button type="button" class="zp-qty-inc" data-url="${esc(prod.url)}" ${fullWidth ? 'style="font-size: 1.4rem;"' : ''}>+</button>
        </div>
      `;
    }
    return `
      <button type="button" class="zp-add-btn" data-add-url="${esc(prod.url)}" ${fullWidth ? 'style="flex: 1; background: #111111; color: white; padding: 0.95rem 1.6rem; font-size: 0.92rem; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; border-radius: 9999px; border: none; cursor: pointer;"' : ''}>
        ${fullWidth ? `Add to Bag • ₹${prod.price}` : 'ADD'}
      </button>
    `;
  }

  function syncInlineCartButtons(prodUrl) {
    const prod = findProductByUrl(prodUrl);
    if (!prod) return;
    document.querySelectorAll('.zp-cta-slot').forEach(slot => {
      if (slot.dataset.slotUrl === prodUrl) {
        const isFull = slot.dataset.full === '1';
        slot.innerHTML = renderCtaControl(prod, isFull);
      }
    });
  }

  function renderProductCard(p) {
    const discount = p.mrp > p.price ? Math.round(((p.mrp - p.price) / p.mrp) * 100) : 0;
    const hasVars = p.variants && p.variants.length > 1;
    const hasColorVars = hasVars && p.variants.some(v => isColorVariant(v.label));
    return `
      <div class="zp-card" data-prod-url="${esc(p.url)}">
        <div>
          <div class="zp-card-img-wrap">
            ${discount > 0 ? `<span class="zp-discount-badge">${discount}% OFF</span>` : ''}
            <img class="zp-card-main-img" src="${esc(p.image)}" alt="${esc(p.name)}" loading="lazy" />
          </div>
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 4px; margin-bottom: 5px;">
            <div class="shills-pro-badge" style="margin-bottom: 0;">★ SALON PRO</div>
            ${hasVars ? (hasColorVars 
              ? `<span class="shills-card-variant-badge">🎨 ${p.variants.length} Shades</span>` 
              : `<span class="shills-card-variant-badge">${p.variants.length} Options</span>`
            ) : ''}
          </div>
          <h4 style="margin: 0 0 4px 0; font-size: 0.82rem; font-weight: 500; color: #18181b; line-height: 1.4; height: 36px; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; letter-spacing: -0.01em;">${esc(p.name)}</h4>
          ${hasColorVars ? `
            <div class="shills-card-swatches-preview">
              <div class="shills-card-dots-row">
                ${p.variants.slice(0, 5).map((v, i) => `<span class="shills-card-swatch-dot ${i === 0 ? 'active' : ''}" data-card-swatch-idx="${i}" data-swatch-label="${esc(v.label)}" data-swatch-img="${esc(v.image || p.image)}" data-swatch-price="${v.price || p.price}" style="background: ${getVariantColor(v.label)}" title="${esc(v.label)} • ${esc(getShadeName(v.label))}"></span>`).join('')}
                ${p.variants.length > 5 ? `<span class="shills-card-more-dots">+${p.variants.length - 5}</span>` : ''}
              </div>
              <span class="zp-card-var-label" style="font-size: 0.7rem; color: #71717a;">${esc(p.weight || '15ml')}</span>
            </div>
          ` : `
            <p class="zp-card-var-label" style="margin: 0 0 8px 0; font-size: 0.72rem; color: #71717a; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${esc(p.weight)}</p>
          `}
        </div>
        <div style="display: flex; align-items: center; justify-content: space-between; margin-top: auto; padding-top: 6px;">
          <div>
            <span class="zp-card-price-val" style="font-weight: 700; font-size: 0.92rem; color: #111111; letter-spacing: -0.01em;">₹${p.price}</span>
            ${p.mrp > p.price ? `<span style="font-size: 0.72rem; color: #a1a1aa; text-decoration: line-through; margin-left: 4px;">₹${p.mrp}</span>` : ''}
          </div>
          <div class="zp-cta-slot" data-slot-url="${esc(p.url)}" data-full="0" style="display: contents;">
            ${renderCtaControl(p, false)}
          </div>
        </div>
      </div>
    `;
  }

  // --- Shills Professional Homepage (Zepto Layout + Rich Sections) ---
  function renderHomePage() {
    if (!state.homeContainer) return;
    document.title = 'Shills Professional - Salon Quality Nail Care, Gel Polish, Beauty & Makeup';

    const banners = [
      {
        img: 'https://shillsprofessional.com/cdn/shop/files/Chrismas_Banner.jpg?v=1797535144&width=2400',
        mobImg: 'https://shillsprofessional.com/cdn/shop/files/Chrismas_Banner_Mob_View.jpg?v=1797535144&width=1000',
        title: 'Secret Santa Sale - Free Mystery Gift Above ₹1,999',
        sub: '18th–26th December 2026 • Shop Above ₹1,999/- & receive a FREE Mystery gift!',
        cta: 'Shop Secret Santa Sale',
        url: '/cn/best-selling'
      },
      {
        img: 'https://shillsprofessional.com/cdn/shop/files/Shills_Web_Banner_-_2.png?v=1790592914&width=2400',
        mobImg: 'https://shillsprofessional.com/cdn/shop/files/Shills_Mobile_Banner_Sep_28_2026_03_00_53_PM.png?v=1790592914&width=1000',
        title: 'Advanced De-Tan Radiance Pack',
        sub: '15 min Ritual for a visibly brighter, more even-toned face',
        cta: 'Shop Skincare',
        url: '/cn/skin-care'
      }
    ];

    const bannerHtml = `
      <div class="shills-banner-slider" id="homeBannerSlider">
        <div class="shills-slide-track" id="homeSlideTrack">
          ${banners.map(b => `
            <div class="shills-slide-item" data-spa-nav="${esc(b.url)}">
              <picture>
                ${b.mobImg ? `<source media="(max-width: 768px)" srcset="${esc(b.mobImg)}" />` : ''}
                <img src="${esc(b.img)}" alt="${esc(b.title)}" />
              </picture>
            </div>
          `).join('')}
        </div>
        <button type="button" class="shills-slider-btn shills-slider-prev" id="sliderPrev">‹</button>
        <button type="button" class="shills-slider-btn shills-slider-next" id="sliderNext">›</button>
        <div class="shills-slider-dots" id="sliderDots">
          ${banners.map((_, i) => `<div class="shills-dot ${i === 0 ? 'active' : ''}" data-slide="${i}"></div>`).join('')}
        </div>
      </div>
    `;

    const trustBarHtml = `
      <div class="shills-trust-bar">
        <div class="shills-trust-item">
          <div class="shills-trust-icon">💅</div>
          <div>
            <h4 style="margin: 0; font-size: 0.85rem; font-weight: 600; color: #111111;">Salon-Grade Range</h4>
            <p style="margin: 2px 0 0 0; font-size: 0.76rem; color: #71717a;">Gel polishes, lamps &amp; nail care</p>
          </div>
        </div>
        <div class="shills-trust-item">
          <div class="shills-trust-icon">📦</div>
          <div>
            <h4 style="margin: 0; font-size: 0.85rem; font-weight: 600; color: #111111;">Free Shipping ₹999+</h4>
            <p style="margin: 2px 0 0 0; font-size: 0.76rem; color: #71717a;">Use code FIRST5 for 5% OFF</p>
          </div>
        </div>
        <div class="shills-trust-item">
          <div class="shills-trust-icon">🎁</div>
          <div>
            <h4 style="margin: 0; font-size: 0.85rem; font-weight: 600; color: #111111;">Secret Santa Gift</h4>
            <p style="margin: 2px 0 0 0; font-size: 0.76rem; color: #71717a;">Free mystery gift above ₹1,999</p>
          </div>
        </div>
        <div class="shills-trust-item">
          <div class="shills-trust-icon">✨</div>
          <div>
            <h4 style="margin: 0; font-size: 0.85rem; font-weight: 600; color: #111111;">Concept Redesign</h4>
            <p style="margin: 2px 0 0 0; font-size: 0.76rem; color: #71717a;">Unofficial UX demo by Amit Vishwakarma</p>
          </div>
        </div>
      </div>
    `;

    const getCatGroup = (url) => {
      if (['/cn/skin-care', '/cn/face'].includes(url)) return 'skin';
      if (['/cn/make-up', '/cn/hair'].includes(url)) return 'beauty';
      if (url === '/cn/best-selling') return 'bestsellers';
      return 'nails';
    };

    const catGridHtml = `
      <section class="shills-cat-section">
        <div class="shills-cat-header">
          <div class="shills-cat-title-wrap">
            <h2>Shop by Category</h2>
          </div>
          <div class="shills-cat-controls">
            <div class="shills-cat-tabs" role="tablist" aria-label="Filter categories by department">
              <button type="button" class="shills-cat-tab active" data-cat-filter="all" role="tab" aria-selected="true">All</button>
              <button type="button" class="shills-cat-tab" data-cat-filter="nails" role="tab" aria-selected="false">Nails</button>
              <button type="button" class="shills-cat-tab" data-cat-filter="skin" role="tab" aria-selected="false">Skin &amp; Face</button>
              <button type="button" class="shills-cat-tab" data-cat-filter="beauty" role="tab" aria-selected="false">Makeup &amp; Hair</button>
            </div>
            <span class="shills-cat-divider" aria-hidden="true"></span>
            <a href="/cn/all-products" data-spa-nav="/cn/all-products" class="shills-cat-view-all">
              View all
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <line x1="5" y1="12" x2="19" y2="12"></line>
                <polyline points="12 5 19 12 12 19"></polyline>
              </svg>
            </a>
          </div>
        </div>
        <div class="shills-cat-grid" id="homeCatGrid">
          ${state.categories.map(c => `
            <div class="shills-cat-tile" data-cat-group="${getCatGroup(c.url)}" data-spa-nav="${esc(c.url)}">
              <div class="shills-cat-img">
                <img src="${esc(c.image)}" alt="${esc(c.name)}" loading="lazy" />
              </div>
              <div class="shills-cat-info">
                <span class="shills-cat-name">${esc(c.name)}</span>
                <span class="shills-cat-sub">Explore ›</span>
              </div>
            </div>
          `).join('')}
        </div>
      </section>
    `;

    // Curated Shoppable Reels / Watch & Buy Section
    const reels = [
      {
        id: "reel-1",
        title: "UV/LED 9D Silk Cat Eye Soak Off Gel Polish...",
        fullTitle: "UV/LED 9D Silk Cat Eye Soak Off Gel Polish Magnetic Gel Nail Polish With Silky Velvet Shimmer",
        price: "569",
        mrp: "749",
        handle: "silk-9d-cat-eye-gel-polish-7-5ml",
        url: "/pn/silk-9d-cat-eye-gel-polish-7-5ml",
        videoUrl: "https://cdn.shopify.com/videos/c/o/v/15620164b1f34c4e9a16e70f7e8c1ec8.mp4",
        poster: "https://cdn.shopify.com/s/files/1/0696/6476/8172/files/preview_images/15620164b1f34c4e9a16e70f7e8c1ec8.thumbnail.0000000000.jpg?v=1792058889",
        productImg: "https://cdn.shopify.com/s/files/1/0696/6476/8172/files/preview_images/15620164b1f34c4e9a16e70f7e8c1ec8.thumbnail.0000000000.jpg?v=1792058889"
      },
      {
        id: "reel-2",
        title: "Cat Eye Gel Polish Kit",
        fullTitle: "Cat Eye Gel Polish Kit - Professional 9D Magnetic Nail Art Set",
        price: "4,499",
        mrp: "5,999",
        handle: "cat-eye-gel-polish-kit",
        url: "/pn/cat-eye-gel-polish-kit",
        videoUrl: "https://cdn.shopify.com/videos/c/o/v/190be95f8b55417ea0aa79af136773da.mp4",
        poster: "https://cdn.shopify.com/s/files/1/0696/6476/8172/files/preview_images/190be95f8b55417ea0aa79af136773da.thumbnail.0000000000.jpg?v=1772784326",
        productImg: "https://cdn.shopify.com/s/files/1/0696/6476/8172/files/preview_images/190be95f8b55417ea0aa79af136773da.thumbnail.0000000000.jpg?v=1772784326"
      },
      {
        id: "reel-3",
        title: "Non Transfer Lip Gloss",
        fullTitle: "Non Transfer Lip Gloss - Waterproof All Day Velvet Matte",
        price: "404",
        mrp: "449",
        handle: "non-transfer-lip-gloss",
        url: "/pn/non-transfer-lip-gloss",
        videoUrl: "https://cdn.shopify.com/videos/c/o/v/30026a04b6474cc781f75be294e7fcb2.mp4",
        poster: "https://cdn.shopify.com/s/files/1/0696/6476/8172/files/preview_images/30026a04b6474cc781f75be294e7fcb2.thumbnail.0000000000.jpg?v=1766399668",
        productImg: "https://cdn.shopify.com/s/files/1/0696/6476/8172/files/preview_images/30026a04b6474cc781f75be294e7fcb2.thumbnail.0000000000.jpg?v=1766399668"
      },
      {
        id: "reel-4",
        title: "UV/LED 9D Silk Cat Eye Soak Off Gel Polish...",
        fullTitle: "UV/LED 9D Silk Cat Eye Soak Off Gel Polish Magnetic Gel Nail Polish With Silky Velvet Shimmer",
        price: "569",
        mrp: "749",
        handle: "silk-9d-cat-eye-gel-polish-7-5ml",
        url: "/pn/silk-9d-cat-eye-gel-polish-7-5ml",
        videoUrl: "https://cdn.shopify.com/videos/c/o/v/2f36aa7e14ec483fa9a40350aba885f6.mp4",
        poster: "https://cdn.shopify.com/s/files/1/0696/6476/8172/files/preview_images/2f36aa7e14ec483fa9a40350aba885f6.thumbnail.0000000000.jpg?v=1792059494",
        productImg: "https://cdn.shopify.com/s/files/1/0696/6476/8172/files/preview_images/15620164b1f34c4e9a16e70f7e8c1ec8.thumbnail.0000000000.jpg?v=1792058889"
      },
      {
        id: "reel-5",
        title: "Cat Eye Gel Polish Kit",
        fullTitle: "Cat Eye Gel Polish Kit - Professional 9D Magnetic Nail Art Set",
        price: "4,499",
        mrp: "5,999",
        handle: "cat-eye-gel-polish-kit",
        url: "/pn/cat-eye-gel-polish-kit",
        videoUrl: "https://cdn.shopify.com/videos/c/o/v/a5407ca85eb540f691f47f13e93277ec.mp4",
        poster: "https://cdn.shopify.com/s/files/1/0696/6476/8172/files/preview_images/a5407ca85eb540f691f47f13e93277ec.thumbnail.0000000000.jpg?v=1772790886",
        productImg: "https://cdn.shopify.com/s/files/1/0696/6476/8172/files/preview_images/190be95f8b55417ea0aa79af136773da.thumbnail.0000000000.jpg?v=1772784326"
      },
      {
        id: "reel-6",
        title: "Non Transfer Lip Gloss",
        fullTitle: "Non Transfer Lip Gloss - Waterproof All Day Velvet Matte",
        price: "404",
        mrp: "449",
        handle: "non-transfer-lip-gloss",
        url: "/pn/non-transfer-lip-gloss",
        videoUrl: "https://cdn.shopify.com/videos/c/o/v/30026a04b6474cc781f75be294e7fcb2.mp4",
        poster: "https://cdn.shopify.com/s/files/1/0696/6476/8172/files/preview_images/30026a04b6474cc781f75be294e7fcb2.thumbnail.0000000000.jpg?v=1766399668",
        productImg: "https://cdn.shopify.com/s/files/1/0696/6476/8172/files/preview_images/30026a04b6474cc781f75be294e7fcb2.thumbnail.0000000000.jpg?v=1766399668"
      },
      {
        id: "reel-7",
        title: "12 In 1 Nail Therapy",
        fullTitle: "12 In 1 Nail Therapy Multi-Benefit Nail Treatment",
        price: "474",
        mrp: "499",
        handle: "12-in-1-nail-therapy",
        url: "/pn/12-in-1-nail-therapy",
        videoUrl: "https://cdn.shopify.com/videos/c/o/v/c86fd16d11d54d7a822149620c2772c3.mp4",
        poster: "https://cdn.shopify.com/s/files/1/0696/6476/8172/files/preview_images/c86fd16d11d54d7a822149620c2772c3.thumbnail.0000000000.jpg?v=1792058895",
        productImg: "https://cdn.shopify.com/s/files/1/0696/6476/8172/files/preview_images/c86fd16d11d54d7a822149620c2772c3.thumbnail.0000000000.jpg?v=1792058895"
      },
      {
        id: "reel-8",
        title: "Solid Tip Bond Gel",
        fullTitle: "Solid Tip Bond Gel for Seamless Long-Wear Extensions",
        price: "499",
        mrp: "699",
        handle: "shills-solid-tip-bond-spn-21045",
        url: "/pn/shills-solid-tip-bond-spn-21045",
        videoUrl: "https://cdn.shopify.com/videos/c/o/v/5998ef6e948b4be8bd31981824d66aee.mp4",
        poster: "https://cdn.shopify.com/s/files/1/0696/6476/8172/files/preview_images/5998ef6e948b4be8bd31981824d66aee.thumbnail.0000000000.jpg?v=1792566907",
        productImg: "https://cdn.shopify.com/s/files/1/0696/6476/8172/files/preview_images/5998ef6e948b4be8bd31981824d66aee.thumbnail.0000000000.jpg?v=1792566907"
      }
    ];

    const reelsSectionHtml = `
      <section class="shills-reels-section">
        <div class="shills-reels-header">
          <div>
            <span style="color: #3c006b; font-weight: 600; font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.08em;">Trending On Social</span>
            <h2 style="font-size: 1.25rem; font-weight: 600; color: #111111; margin: 0.25rem 0 0 0; letter-spacing: -0.015em;">Watch &amp; Buy Salon Looks</h2>
          </div>
          <span style="font-size: 0.8rem; color: #71717a; font-weight: 400;">Hover or click reel to play with sound</span>
        </div>
        <div class="shills-reels-slider-wrapper">
          <button type="button" class="shills-reels-nav-btn shills-reels-prev" id="reelsPrev" aria-label="Previous Reels">‹</button>
          <div class="shills-reels-track" id="reelsTrack">
            ${reels.map(r => `
              <div class="shills-reel-card" data-reel-id="${esc(r.id)}" data-video-url="${esc(r.videoUrl)}" data-prod-url="${esc(r.url)}">
                <div class="shills-reel-watermark">SHILLS</div>
                <video class="shills-reel-video" src="${esc(r.videoUrl)}" poster="${esc(r.poster)}" loop muted playsinline preload="metadata"></video>
                <div class="shills-reel-play-indicator">▶</div>
                <div class="shills-reel-product-pill" data-spa-nav="${esc(r.url)}">
                  <img src="${esc(r.productImg)}" alt="${esc(r.title)}" class="shills-reel-prod-thumb" />
                  <div class="shills-reel-prod-details">
                    <span class="shills-reel-prod-title" title="${esc(r.fullTitle)}">${esc(r.title)}</span>
                    <span class="shills-reel-prod-price">₹ ${esc(r.price)}</span>
                  </div>
                </div>
              </div>
            `).join('')}
          </div>
          <button type="button" class="shills-reels-nav-btn shills-reels-next" id="reelsNext" aria-label="Next Reels">›</button>
        </div>
      </section>
    `;

    // Featured Product Carousels
    const topSections = ['Gel Polish', 'Nail Art', 'UV/LED Nail Lamps', 'Nail Extensions'];
    const bottomSections = ['Skincare', 'Makeup'];

    const renderSec = (secName) => {
      const allSecItems = state.products.filter(p => p.section === secName);
      const items = allSecItems.slice(0, 6);
      if (items.length === 0) return '';
      const catObj = state.categories.find(c => c.name === secName);
      const secUrl = catObj ? catObj.url : `/cn/${secName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
      const isGel = secName === 'Gel Polish';
      return `
        <section class="shills-prod-section">
          <div class="shills-cat-header shills-prod-header">
            <div class="shills-cat-title-wrap">
              <h2>${esc(secName)}</h2>
            </div>
            <div class="shills-cat-controls">
              ${isGel ? `
                <div class="shills-cat-tabs" id="homeGelTabs" role="tablist" aria-label="Filter gel polish finishes">
                  <button type="button" class="shills-cat-tab shills-home-tab active" data-gel-tab="all" role="tab" aria-selected="true">All Shades</button>
                  <button type="button" class="shills-cat-tab shills-home-tab" data-gel-tab="solid" role="tab" aria-selected="false">Solid Colors</button>
                  <button type="button" class="shills-cat-tab shills-home-tab" data-gel-tab="glitter" role="tab" aria-selected="false">Glitter &amp; Sparkle</button>
                  <button type="button" class="shills-cat-tab shills-home-tab" data-gel-tab="cat eye" role="tab" aria-selected="false">Cat Eye</button>
                  <button type="button" class="shills-cat-tab shills-home-tab" data-gel-tab="jelly" role="tab" aria-selected="false">Jelly &amp; Glass</button>
                  <button type="button" class="shills-cat-tab shills-home-tab" data-gel-tab="platinum" role="tab" aria-selected="false">Platinum</button>
                </div>
                <span class="shills-cat-divider" aria-hidden="true"></span>
              ` : ''}
              <a href="${esc(secUrl)}" data-spa-nav="${esc(secUrl)}" class="shills-cat-view-all">
                View all (${allSecItems.length})
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <line x1="5" y1="12" x2="19" y2="12"></line>
                  <polyline points="12 5 19 12 12 19"></polyline>
                </svg>
              </a>
            </div>
          </div>
          <div class="zp-prod-grid" ${isGel ? 'id="homeGelGrid"' : ''}>
            ${items.map(renderProductCard).join('')}
          </div>
        </section>
      `;
    };

    const topSectionsHtml = topSections.map(renderSec).join('');
    const bottomSectionsHtml = bottomSections.map(renderSec).join('');

    // Refined Beauty Promotional Banner
    const refinedBeautyBannerHtml = `
      <div class="shills-promo-banner-card" data-spa-nav="/cn/makeup">
        <img src="/assets/banners/refined-beauty.jpg" alt="Refined Beauty Timeless Elegance - Shills Professional" loading="lazy" />
      </div>
    `;

    // Video Section
    const videoSectionHtml = `
      <section class="shills-video-section">
        <div class="shills-video-box">
          <video 
            src="https://cdn.shopify.com/videos/c/o/v/190be95f8b55417ea0aa79af136773da.mp4" 
            poster="https://cdn.shopify.com/s/files/1/0696/6476/8172/files/preview_images/190be95f8b55417ea0aa79af136773da.thumbnail.0000000000.jpg?v=1772784326"
            controls 
            playsinline 
            preload="metadata">
          </video>
        </div>
        <div>
          <span style="background: #fdf4ff; color: #701a75; font-size: 0.7rem; font-weight: 600; padding: 3px 9px; border-radius: 9999px; text-transform: uppercase; letter-spacing: 0.08em; border: 1px solid #f5d0fe;">Studio Masterclasses</span>
          <h2 style="font-size: 1.35rem; font-weight: 600; color: #111111; margin: 0.5rem 0 0.75rem 0; line-height: 1.35; letter-spacing: -0.015em;">How to Create 9D Cat Eye &amp; Builder Gel Extensions</h2>
          <p style="font-size: 0.84rem; color: #52525b; line-height: 1.6; margin-bottom: 1.25rem;">Watch top Indian nail educators and salon technicians demonstrate step-by-step techniques using Shills UV/LED Gel Polishes, magnetic wands, and poly gels.</p>
          <div style="display: flex; flex-wrap: wrap; gap: 10px;">
            <button type="button" data-spa-nav="/cn/cat-eye-kit" style="background: #111111; color: white; border: none; padding: 0.65rem 1.25rem; border-radius: 9999px; font-size: 0.8rem; font-weight: 600; cursor: pointer; letter-spacing: 0.02em;">Shop Featured Kit →</button>
            <a href="https://www.youtube.com/@ShillsProfessional.Official" target="_blank" rel="noopener" style="background: #f4f4f5; color: #18181b; padding: 0.65rem 1.2rem; border-radius: 9999px; font-size: 0.8rem; font-weight: 600; text-decoration: none; display: inline-flex; align-items: center; gap: 6px;">Watch on YouTube ↗</a>
          </div>
        </div>
      </section>
    `;

    // Customer Reviews & Testimonials
    const reviews = [
      {
        name: 'Pooja Sharma',
        role: 'Salon Owner, Mumbai',
        stars: 5,
        title: 'Best Gel Polish in India!',
        text: 'The pigmentation and consistency of Shills Gel Polish is unmatched. It lasts a full 3 weeks without chipping or peeling. My clients love the finish!'
      },
      {
        name: 'Ananya Verma',
        role: 'Certified Nail Artist, Delhi',
        stars: 5,
        title: 'Game changer for Cat Eye art',
        text: 'The 9D Cat Eye kit and magnetic wand are top-tier. Creates sharp light lines within 5 seconds under the Shills UV lamp.'
      },
      {
        name: 'Sneha Patel',
        role: 'Studio Educator, Bengaluru',
        stars: 5,
        title: 'High-speed delivery is a lifesaver',
        text: 'Running out of top coat or monomer during a busy wedding season booking used to be a nightmare. Now I get it delivered immediately.'
      },
      {
        name: 'Ritu Kapoor',
        role: 'Professional Makeup Artist',
        stars: 5,
        title: 'Thermal heat protectant & makeup',
        text: 'Shills skincare and hair prep sprays hold up beautifully under heavy bridal studio lighting. 100% recommended for every beauty kit.'
      }
    ];

    const reviewsHtml = `
      <section style="margin-bottom: 2.75rem;">
        <div style="text-align: center; max-width: 620px; margin: 0 auto 1.75rem auto;">
          <span style="color: #701a75; font-weight: 600; font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.08em;">Illustrative Testimonials (Concept Demo)</span>
          <h2 style="font-size: 1.35rem; font-weight: 600; color: #111111; margin: 0.35rem 0 0.5rem 0; letter-spacing: -0.015em;">Sample Artist Feedback</h2>
          <p style="font-size: 0.82rem; color: #71717a; margin: 0;">Illustrative UI cards demonstrating social proof layout for salon professionals.</p>
        </div>
        <div class="shills-reviews-grid">
          ${reviews.map(r => `
            <div class="shills-review-card">
              <div>
                <div style="color: #f59e0b; font-size: 0.95rem; margin-bottom: 6px;">${'★'.repeat(r.stars)}</div>
                <h4 style="font-size: 0.88rem; font-weight: 600; color: #111111; margin: 0 0 6px 0;">"${esc(r.title)}"</h4>
                <p style="font-size: 0.82rem; color: #52525b; line-height: 1.5; margin: 0 0 1rem 0;">${esc(r.text)}</p>
              </div>
              <div style="border-top: 1px solid #f3f4f6; padding-top: 0.75rem; display: flex; align-items: center; gap: 8px;">
                <div style="width: 32px; height: 32px; border-radius: 50%; background: #fdf4ff; color: #701a75; display: flex; align-items: center; justify-content: center; font-weight: 600; font-size: 0.8rem;">${r.name[0]}</div>
                <div>
                  <div style="font-size: 0.8rem; font-weight: 600; color: #111111;">${esc(r.name)}</div>
                  <div style="font-size: 0.72rem; color: #71717a;">${esc(r.role)}</div>
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      </section>
    `;

    // FAQ Section
    const faqs = [
      {
        q: 'What offers are currently active in this concept storefront?',
        a: 'Use code FIRST5 in the cart drawer for 5% OFF your order, enjoy free shipping on orders above ₹999, and unlock a complimentary Secret Santa Mystery Gift on orders above ₹1,999 (18th–26th Dec).'
      },
      {
        q: 'How long do UV/LED Gel Polishes need to be cured?',
        a: 'Under a 48W or higher UV/LED Nail Lamp, base coats typically cure in 30 seconds, color gel coats in 60 seconds, and no-wipe top coats in 60 seconds.'
      },
      {
        q: 'Is this the official Shills Professional website?',
        a: 'No — this is an unofficial UX/UI concept redesign built by Amit Vishwakarma for portfolio and demonstration purposes. Checkout and order placement are simulated.'
      },
      {
        q: 'What is the shipping & return policy?',
        a: 'Orders above ₹999 qualify for free express shipping in this demo. Full placeholder policy details are available in the footer under Policies (Concept).'
      }
    ];

    const faqSectionHtml = `
      <section class="shills-faq-section">
        <div style="margin-bottom: 1.25rem;">
          <span style="color: #7c3aed; font-weight: 700; font-size: 0.8rem; text-transform: uppercase; letter-spacing: 0.05em;">Got Questions?</span>
          <h2 style="font-size: 1.5rem; font-weight: 900; color: #111827; margin: 0.35rem 0 0 0;">Frequently Asked Questions</h2>
        </div>
        <div>
          ${faqs.map((f, i) => `
            <details class="shills-faq-item" ${i === 0 ? 'open' : ''}>
              <summary>${esc(f.q)} <span>▾</span></summary>
              <p>${esc(f.a)}</p>
            </details>
          `).join('')}
        </div>
      </section>
    `;

    state.homeContainer.innerHTML = `
      <div style="padding: 0;">
        ${bannerHtml}
        ${trustBarHtml}
        ${catGridHtml}
        ${reelsSectionHtml}
        ${topSectionsHtml}
        ${refinedBeautyBannerHtml}
        ${bottomSectionsHtml}
        ${videoSectionHtml}
        ${reviewsHtml}
        ${faqSectionHtml}
      </div>
    `;

    // Initialize Banner Carousel, Reels Slider & Category Tabs
    initBannerSlider(banners.length);
    initReelsSlider(reels);
    document.querySelectorAll('.shills-cat-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        const filter = tab.dataset.catFilter;
        document.querySelectorAll('.shills-cat-tab').forEach(t => {
          const active = t === tab;
          t.classList.toggle('active', active);
          t.setAttribute('aria-selected', String(active));
        });
        document.querySelectorAll('#homeCatGrid .shills-cat-tile').forEach(tile => {
          const match = filter === 'all' || tile.dataset.catGroup === filter;
          tile.classList.toggle('is-hidden', !match);
        });
      });
    });
  }

  function initBannerSlider(totalSlides) {
    let currentSlide = 0;
    const track = document.getElementById('homeSlideTrack');
    const dots = document.querySelectorAll('.shills-dot');
    const prev = document.getElementById('sliderPrev');
    const next = document.getElementById('sliderNext');
    if (!track) return;

    function goToSlide(idx) {
      currentSlide = (idx + totalSlides) % totalSlides;
      track.style.transform = `translateX(-${currentSlide * 100}%)`;
      dots.forEach((d, i) => d.classList.toggle('active', i === currentSlide));
    }

    if (prev) prev.addEventListener('click', () => goToSlide(currentSlide - 1));
    if (next) next.addEventListener('click', () => goToSlide(currentSlide + 1));
    dots.forEach(d => {
      d.addEventListener('click', () => goToSlide(Number(d.dataset.slide)));
    });

    // Auto-advance banner every 4.5 seconds
    clearInterval(track._autoTimer);
    track._autoTimer = setInterval(() => {
      goToSlide(currentSlide + 1);
    }, 4500);
  }

  function initReelsSlider(reels) {
    const track = document.getElementById('reelsTrack');
    const prev = document.getElementById('reelsPrev');
    const next = document.getElementById('reelsNext');
    if (!track) return;

    if (prev) {
      prev.addEventListener('click', (e) => {
        e.stopPropagation();
        track.scrollBy({ left: -460, behavior: 'smooth' });
      });
    }
    if (next) {
      next.addEventListener('click', (e) => {
        e.stopPropagation();
        track.scrollBy({ left: 460, behavior: 'smooth' });
      });
    }

    const cards = track.querySelectorAll('.shills-reel-card');
    cards.forEach(card => {
      const video = card.querySelector('video');
      const pill = card.querySelector('.shills-reel-product-pill');

      // Video play on hover
      card.addEventListener('mouseenter', () => {
        if (video) {
          card.classList.add('is-playing');
          video.play().catch(() => {});
        }
      });
      card.addEventListener('mouseleave', () => {
        if (video) {
          card.classList.remove('is-playing');
          video.pause();
          video.currentTime = 0;
        }
      });

      // Product pill click
      if (pill) {
        pill.addEventListener('click', (e) => {
          e.stopPropagation();
          const url = pill.getAttribute('data-spa-nav');
          if (url) navigateTo(url);
        });
      }

      // Card click opens modal to view full reel with audio and shop button
      card.addEventListener('click', (e) => {
        if (e.target.closest('.shills-reel-product-pill')) return;
        const reelId = card.getAttribute('data-reel-id');
        const reel = reels.find(r => r.id === reelId);
        if (reel) openReelModal(reel);
      });
    });
  }

  function openReelModal(reel) {
    const existing = document.getElementById('shillsReelModal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.id = 'shillsReelModal';
    modal.className = 'zepto-modal-overlay';
    modal.innerHTML = `
      <div style="position: relative; max-width: 400px; width: 92%; background: #000; border-radius: 20px; overflow: hidden; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.5);">
        <button type="button" id="closeReelModal" style="position: absolute; top: 12px; right: 12px; z-index: 10; width: 36px; height: 36px; border-radius: 50%; background: rgba(0,0,0,0.6); color: #fff; border: none; font-size: 1.4rem; cursor: pointer; display: flex; align-items: center; justify-content: center; backdrop-filter: blur(4px);">×</button>
        <div style="aspect-ratio: 9/16; width: 100%; position: relative;">
          <video id="modalReelVideo" src="${esc(reel.videoUrl)}" autoplay loop playsinline controls style="width: 100%; height: 100%; object-fit: cover; display: block;"></video>
        </div>
        <div style="position: absolute; bottom: 0; left: 0; right: 0; padding: 14px; background: linear-gradient(to top, rgba(0,0,0,0.95), rgba(0,0,0,0.4), transparent); z-index: 5;">
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; background: rgba(255,255,255,0.96); backdrop-filter: blur(10px); padding: 8px 12px; border-radius: 12px;">
            <img src="${esc(reel.productImg)}" alt="${esc(reel.title)}" style="width: 42px; height: 42px; border-radius: 8px; object-fit: cover; flex-shrink: 0;" />
            <div style="flex: 1; min-width: 0;">
              <div style="font-size: 0.8rem; font-weight: 700; color: #111827; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${esc(reel.title)}</div>
              <div style="font-size: 0.88rem; font-weight: 800; color: #3c006b; margin-top: 1px;">₹ ${esc(reel.price)}</div>
            </div>
            <button type="button" id="reelBuyNowBtn" style="background: #3c006b; color: #fff; border: none; padding: 7px 12px; border-radius: 8px; font-weight: 700; font-size: 0.78rem; cursor: pointer; white-space: nowrap;">Shop Now →</button>
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    const closeBtn = document.getElementById('closeReelModal');
    const video = document.getElementById('modalReelVideo');
    const buyBtn = document.getElementById('reelBuyNowBtn');

    function closeModal() {
      if (video) video.pause();
      modal.remove();
    }

    if (closeBtn) closeBtn.addEventListener('click', closeModal);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeModal();
    });

    if (buyBtn) {
      buyBtn.addEventListener('click', () => {
        closeModal();
        navigateTo(reel.url);
      });
    }
  }


  // --- Shills Professional Mega Menu Data & Interactions ---
  const megaMenuData = {
    'gel-polish': {
      title: 'Gel Polish Systems',
      categoryUrl: '/cn/gel-polish',
      columns: [
        {
          heading: 'By Finish & Effect',
          links: [
            { text: '9D Silk Cat Eye Gel Polish', url: '/pn/silk-9d-cat-eye-gel-polish-7-5ml', badge: 'HOT' },
            { text: '120+ Solid Gel Color Shades', url: '/cn/gel-polish', badge: '120+' },
            { text: 'Laser Glitter & Shimmer', url: '/cn/cat-eye-kit' },
            { text: 'Jelly & Transparent Glass Gel', url: '/cn/gel-polish' },
            { text: 'Platinum & Metallic Foil Gel', url: '/cn/gel-polish' },
            { text: 'Red Wine & Deep Autumn Collection', url: '/cn/gel-polish' }
          ]
        },
        {
          heading: 'Top & Base Systems',
          links: [
            { text: 'Diamond No-Wipe Top Coat', url: '/cn/top-coat', badge: 'POPULAR' },
            { text: 'Russian Glass Base Coat', url: '/cn/top-coat' },
            { text: 'Rubber Base Gel for Soft Nails', url: '/cn/top-coat' },
            { text: 'Velvet Matte Top Coat', url: '/cn/top-coat' },
            { text: '3D Water Drop Emboss Gel', url: '/pn/water-drop-top-coat' },
            { text: 'Hard Gel Peel-Off Base', url: '/cn/top-coat' }
          ]
        },
        {
          heading: 'Prep, Remover & Care',
          links: [
            { text: 'Dehydrator & Acid-Free Primer', url: '/cn/nail-prep', badge: 'PRO' },
            { text: '12-in-1 Nail Therapy Polish', url: '/pn/12-in-1-nail-therapy' },
            { text: 'Cuticle Revitalizer Oil Pens', url: '/cn/nail-prep' },
            { text: 'Fast Gel Soak-Off Remover', url: '/cn/nail-prep' },
            { text: '401 Rapid Tip Bond Glue', url: '/cn/nail-prep' }
          ]
        }
      ],
      spotlight: {
        tag: 'BESTSELLER',
        title: '9D Silk Cat Eye Gel Polish (7.5ml)',
        price: '569',
        mrp: '749',
        image: 'https://cdn.shopify.com/s/files/1/0696/6476/8172/files/357.jpg?v=1771414507',
        url: '/pn/silk-9d-cat-eye-gel-polish-7-5ml'
      },
      promo: {
        badge: 'SALON FORMULA',
        title: 'Professional Gel System',
        desc: 'Engineered for smooth self-leveling glide, rich pigment payoff, and studio-grade gloss.',
        cta: 'Shop Gel Polish →',
        url: '/cn/gel-polish'
      }
    },

    'nail-art': {
      title: 'Nail Art Studio',
      categoryUrl: '/cn/nail-art',
      columns: [
        {
          heading: '3D Art & Textures',
          links: [
            { text: '3D Water Droplet Top Coat', url: '/pn/water-drop-top-coat', badge: 'TRENDING' },
            { text: 'Embossing Texture Gels', url: '/cn/nail-art' },
            { text: 'Chrome & Holographic Pigments', url: '/cn/nail-art' },
            { text: 'Gold & Silver Metallic Foils', url: '/cn/nail-art' },
            { text: 'Spider Gel Line Art', url: '/cn/nail-art' }
          ]
        },
        {
          heading: 'Pro Brushes & Tools',
          links: [
            { text: '14-Piece Precision Brush Kit', url: '/cn/nail-brush', badge: 'PRO' },
            { text: 'Ultra-Fine Liner Art Brushes', url: '/cn/nail-brush' },
            { text: 'Ombre & Gradient Sponge Tools', url: '/cn/nail-brush' },
            { text: 'Double-Ended Dotting Tools', url: '/cn/nail-tool' },
            { text: 'Glass Color Mixing Palettes', url: '/cn/nail-tool' }
          ]
        },
        {
          heading: 'Glitters & Accessories',
          links: [
            { text: 'Laser Shimmer Powders', url: '/cn/cat-eye-kit' },
            { text: 'Crystal Rhinestones & Charms', url: '/cn/nail-art' },
            { text: 'French Manicure Guide Tapes', url: '/cn/nail-art' },
            { text: 'Magnetic Cat Eye Wands', url: '/cn/cat-eye-kit' }
          ]
        }
      ],
      spotlight: {
        tag: 'NEW LAUNCH',
        title: 'Water Drop Top Coat for 3D Art',
        price: '539',
        mrp: '699',
        image: 'https://cdn.shopify.com/s/files/1/0696/6476/8172/files/Enlarged_pastel-blue_water-drop_nail_art.png?v=1795687422',
        url: '/pn/water-drop-top-coat'
      },
      promo: {
        badge: 'PRO MASTERCLASS',
        title: 'Master Modern 3D Nail Art',
        desc: 'Elevate your salon services with embossed gel techniques and velvet magnetic reflections.',
        cta: 'Explore Nail Art →',
        url: '/cn/nail-art'
      }
    },

    'nail-tips': {
      title: 'Extensions & Full Cover Tips',
      categoryUrl: '/cn/nail-tips',
      columns: [
        {
          heading: 'Soft Gel & Press-On Tips',
          links: [
            { text: 'Full Cover Coffin & Almond Tips', url: '/cn/nail-tips', badge: 'HOT' },
            { text: 'C-Curve Square Pro Extensions', url: '/cn/nail-tips' },
            { text: 'Press On Nails Collection', url: '/cn/press-on-nails-1' },
            { text: 'Pre-Buffed Fast Application Tips', url: '/cn/nail-tips' }
          ]
        },
        {
          heading: 'Poly & Builder Systems',
          links: [
            { text: 'Poly Gel Natural Nail Overlays Kit', url: '/pn/poly-gel-kit-spn-21096', badge: 'TOP' },
            { text: 'Hard Builder Gel in a Bottle', url: '/cn/nail-extension' },
            { text: 'Acrylic Powder & Monomer Liquid', url: '/cn/nail-extension' },
            { text: 'Dual Forms Extension Moulds', url: '/cn/nail-extension' }
          ]
        },
        {
          heading: 'Adhesives & Solutions',
          links: [
            { text: 'Solid Tip Bond Gel (Spn-21045)', url: '/pn/shills-solid-tip-bond-spn-21045', badge: 'POPULAR' },
            { text: 'Anti-Stick Slip Solution 100ml', url: '/cn/nail-extension' },
            { text: 'Ultra Strong 401 Tip Glue', url: '/cn/nail-prep' }
          ]
        }
      ],
      spotlight: {
        tag: 'MASTER KIT',
        title: 'Poly Gel Extension Master Kit',
        price: '3,134',
        mrp: '3,999',
        image: 'https://cdn.shopify.com/s/files/1/0696/6476/8172/files/SPN-21096_6.jpg?v=1766482254',
        url: '/pn/poly-gel-kit-spn-21096'
      },
      promo: {
        badge: 'ZERO LIFTING',
        title: 'Seamless 4-Week Extensions',
        desc: 'Lightweight, unbreakable poly gels that cure in just 60 seconds with zero odor.',
        cta: 'Shop Extensions →',
        url: '/cn/nail-extension'
      }
    },

    'nail-lamp': {
      title: 'UV/LED Lamps & Salon Electricals',
      categoryUrl: '/cn/nail-lamp',
      columns: [
        {
          heading: 'UV/LED Curing Lamps',
          links: [
            { text: 'High-Power 48W/72W Smart Lamps', url: '/cn/nail-lamp', badge: 'PRO' },
            { text: 'Smart 2.0 T2 72W UV/LED Lamp', url: '/cn/nail-lamp', badge: 'FEATURED' },
            { text: 'Portable Cordless Flash Cure Torch', url: '/cn/nail-lamp' },
            { text: 'Low-Heat Sensor Preset Lamps', url: '/cn/nail-lamp' }
          ]
        },
        {
          heading: 'Electric Drills (E-Files)',
          links: [
            { text: '35,000 RPM Professional Drill', url: '/cn/nail-tool', badge: 'PRO' },
            { text: 'Carbide & Ceramic Drill Bits', url: '/cn/nail-tool' },
            { text: 'Sanding Bands & Mandrels', url: '/cn/nail-tool' },
            { text: 'Desktop Dust Vacuum Collector', url: '/cn/nail-tool' }
          ]
        },
        {
          heading: 'Hand Tools & Sanitization',
          links: [
            { text: 'Surgical Steel Cuticle Nippers', url: '/cn/nail-tool' },
            { text: 'Double-Ended Cuticle Pushers', url: '/cn/nail-tool' },
            { text: '100/180 Grit Salon Emery Boards', url: '/cn/nail-tool' },
            { text: 'Four-Way High Shine Buffers', url: '/cn/nail-tool' }
          ]
        }
      ],
      spotlight: {
        tag: 'FEATURED LAMP',
        title: 'Manicure Hand Rest UV Lamp SPN-2105',
        price: '1,899',
        mrp: '2,499',
        image: 'https://cdn.shopify.com/s/files/1/0696/6476/8172/files/SPN-21056.jpg?v=1766498171',
        url: '/cn/nail-lamp'
      },
      promo: {
        badge: 'DUAL UV/LED',
        title: 'Even 360° Flash Curing',
        desc: 'Engineered with dual optical wavelengths (365nm+405nm) for fast, even gel curing.',
        cta: 'View All Lamps →',
        url: '/cn/nail-lamp'
      }
    },

    'nail-tool': {
      title: 'Precision Tools & Salon Hardware',
      categoryUrl: '/cn/nail-tool',
      columns: [
        {
          heading: 'Precision Hand Tools',
          links: [
            { text: 'Cuticle Nippers & Clippers', url: '/cn/nail-tool', badge: 'PRO' },
            { text: 'Double-Ended Scrapers', url: '/cn/nail-tool' },
            { text: 'Precision Tweezers for Rhinestones', url: '/cn/nail-tool' },
            { text: 'Glass Cuticle Pushers', url: '/cn/nail-tool' }
          ]
        },
        {
          heading: 'Files & Buffers',
          links: [
            { text: '100/180 Grit Zebra Files', url: '/cn/nail-tool', badge: 'PACK' },
            { text: 'High-Shine Diamond Buffers', url: '/cn/nail-tool' },
            { text: 'Sponge Buffers for Prep', url: '/cn/nail-tool' }
          ]
        },
        {
          heading: 'Sanitation & Safety',
          links: [
            { text: 'Sterilization Trays & Jars', url: '/cn/nail-tool' },
            { text: 'Lint-Free Nail Wipes', url: '/cn/nail-tool' },
            { text: 'Pump Dispenser Bottles', url: '/cn/nail-tool' }
          ]
        }
      ],
      spotlight: {
        tag: 'SALON GRADE',
        title: 'Stainless Steel Cuticle Nipper Pro',
        price: '449',
        mrp: '599',
        image: 'https://cdn.shopify.com/s/files/1/0696/6476/8172/files/357.jpg?v=1771414507',
        url: '/cn/nail-tool'
      },
      promo: {
        badge: 'PRO HARDWARE',
        title: 'Surgical Grade Stainless Steel',
        desc: 'Autoclave-safe instruments engineered for high durability in busy salon environments.',
        cta: 'Shop Tools →',
        url: '/cn/nail-tool'
      }
    },

    'skin-care': {
      title: 'Skincare & Pro Facial Care',
      categoryUrl: '/cn/skin-care',
      columns: [
        {
          heading: 'Salon 6-Step Facial Kits',
          links: [
            { text: 'Retinol Skin Renewal Facial Kit', url: '/pn/retinol-facial-kit', badge: 'BESTSELLER' },
            { text: 'Vitamin C Brightening Facial Kit', url: '/pn/vitamin-c-facial-kit', badge: 'GLOW' },
            { text: 'Bridal Radiance Multi-Step Facial', url: '/cn/skin-care' },
            { text: 'Charcoal Deep Pore Detox Kit', url: '/cn/skin-care' }
          ]
        },
        {
          heading: 'Hydration & Facial Prep',
          links: [
            { text: 'H2O Hyaluronic Acid Hydrating Gel', url: '/pn/h2o-hyaluronic-acid-hydrating-gel' },
            { text: 'Vitamin C Face Sheet Mask 25g', url: '/pn/vitamin-c-face-sheet-mask' },
            { text: 'Cucumber Skin Toner 150ml', url: '/pn/cucumber-skin-toner-sest' },
            { text: 'Face Wash 100ml', url: '/pn/face-wash-100ml' }
          ]
        },
        {
          heading: 'Masks & Treatments',
          links: [
            { text: 'Snail Mucin Collagen Sheet Masks', url: '/cn/skin-care' },
            { text: 'Peel-Off Gold Firming Mask', url: '/cn/skin-care' },
            { text: 'Deep Hydration Under Eye Patches', url: '/cn/skin-care' }
          ]
        }
      ],
      spotlight: {
        tag: 'TOP RATED',
        title: 'Vitamin C Brightening Facial Kit',
        price: '1,079',
        mrp: '1,399',
        image: 'https://cdn.shopify.com/s/files/1/0696/6476/8172/files/1_fa5a3cf5-3cc3-4cf8-9cae-67349e9bb0c9.jpg?v=1795069704',
        url: '/pn/vitamin-c-facial-kit'
      },
      promo: {
        badge: 'STUDIO GLOW',
        title: 'Complete Studio Routine',
        desc: 'Active botanicals and clinical actives for radiant, glass skin results.',
        cta: 'Shop Skincare →',
        url: '/cn/skin-care'
      }
    },

    'make-up': {
      title: 'Makeup',
      categoryUrl: '/cn/make-up',
      columns: [
        {
          heading: 'Face & Cheeks',
          links: [
            { text: 'Velvet Liquid Blusher', url: '/cn/face', badge: 'POPULAR' },
            { text: 'Perfecting Loose Powder', url: '/cn/face' },
            { text: 'Complete Coverage Concealer', url: '/cn/face' },
            { text: 'Makeup Setting & Fixer Sprays', url: '/cn/make-up' }
          ]
        },
        {
          heading: 'Lips & Gloss',
          links: [
            { text: 'Non-Transfer Waterproof Lip Gloss', url: '/pn/non-transfer-lip-gloss', badge: 'VIRAL' },
            { text: 'Hydrating Lip Care', url: '/cn/make-up' }
          ]
        },
        {
          heading: 'Eye Artistry & Lashes',
          links: [
            { text: 'Aqua Resist Waterproof Kajal', url: '/cn/make-up' },
            { text: 'Eyeshadow & Shimmer Palettes', url: '/cn/make-up' },
            { text: 'Lash & Luxury Glue & Cleanser', url: '/cn/make-up' },
            { text: 'Makeup Brushes & Blenders', url: '/cn/make-up' }
          ]
        }
      ],
      spotlight: {
        tag: 'FAN FAVORITE',
        title: 'Non-Transfer Lip Gloss',
        price: '404',
        mrp: '449',
        image: 'https://cdn.shopify.com/s/files/1/0696/6476/8172/files/1_8f60779d-24ae-4bc5-9a41-87133278dd33.jpg?v=1766489125',
        url: '/pn/non-transfer-lip-gloss'
      },
      promo: {
        badge: 'REFINED BEAUTY',
        title: 'Timeless Elegance Collection',
        desc: 'Weightless high-pigment formulas engineered for studio photography and everyday glam.',
        cta: 'Shop Makeup →',
        url: '/cn/make-up'
      }
    },

    'hair': {
      title: 'Hair Care & Studio Styling',
      categoryUrl: '/cn/hair',
      columns: [
        {
          heading: 'Salon Treatments',
          links: [
            { text: 'Keratin Deep Repair Hair Mask', url: '/cn/hair', badge: 'POPULAR' },
            { text: 'Hair Care & Styling Essentials', url: '/cn/hair' },
            { text: 'Intensive Scalp Tonic', url: '/cn/hair' }
          ]
        },
        {
          heading: 'Styling & Protection',
          links: [
            { text: 'Thermal Heat Protectant Spray', url: '/cn/hair', badge: 'STAR' },
            { text: 'Extra Strong Hold Hair Lacquer', url: '/cn/hair' },
            { text: 'Volumizing Blowout Mousse', url: '/cn/hair' }
          ]
        },
        {
          heading: 'Pro Accessories',
          links: [
            { text: 'Sectioning Carbon Clips', url: '/cn/hair' },
            { text: 'Ceramic Round Blowout Brushes', url: '/cn/hair' }
          ]
        }
      ],
      spotlight: {
        tag: 'SALON ESSENTIAL',
        title: 'Hair Fibre Powder with Pump',
        price: '499',
        mrp: '699',
        image: 'https://cdn.shopify.com/s/files/1/0696/6476/8172/files/Hair_Fiber_With_Pump_Black_1.jpg?v=1774593056',
        url: '/cn/hair'
      },
      promo: {
        badge: 'HEAT DEFENSE',
        title: 'Protection Up to 450°F',
        desc: 'Shield hair from thermal styling damage while adding brilliant mirror gloss.',
        cta: 'Shop Hair Care →',
        url: '/cn/hair'
      }
    },

    'best-selling': {
      title: 'Curated Best Sellers & Offers',
      categoryUrl: '/cn/best-selling',
      columns: [
        {
          heading: 'Top Rated Essentials',
          links: [
            { text: '9D Silk Cat Eye Gel Polish', url: '/pn/silk-9d-cat-eye-gel-polish-7-5ml', badge: '★ 4.9' },
            { text: 'Poly Gel Nail Extension Kit', url: '/pn/poly-gel-kit-spn-21096', badge: '★ 4.9' },
            { text: 'Solid Tip Bond Gel 15ml', url: '/pn/shills-solid-tip-bond-spn-21045' },
            { text: '12-in-1 Nail Therapy', url: '/pn/12-in-1-nail-therapy' }
          ]
        },
        {
          heading: 'Promotions & Combos',
          links: [
            { text: 'Secret Santa Gift (Orders ₹1,999+)', url: '/cn/best-selling', badge: 'GIFT' },
            { text: '5% Off First Order (Code: FIRST5)', url: '/cn/best-selling', badge: 'FIRST5' },
            { text: 'Free Shipping on Orders ₹999+', url: '/cn/best-selling' }
          ]
        },
        {
          heading: 'Concept Storefront',
          links: [
            { text: 'All 308 Products', url: '/cn/all-products' },
            { text: 'FAQ & Offer Terms', url: '/pages/faq' },
            { text: 'About This Concept', url: '/pages/about' }
          ]
        }
      ],
      spotlight: {
        tag: '#1 BESTSELLER',
        title: 'Cat Eye Gel Polish Kit',
        price: '4,499',
        mrp: '5,999',
        image: 'https://cdn.shopify.com/s/files/1/0696/6476/8172/files/preview_images/190be95f8b55417ea0aa79af136773da.thumbnail.0000000000.jpg?v=1772784326',
        url: '/pn/cat-eye-gel-polish-kit'
      },
      promo: {
        badge: 'VIP BUNDLE',
        title: 'Mega Beauty Discounts',
        desc: 'Save more when you bundle professional UV lamps, top coats and gel polishes.',
        cta: 'View All Deals →',
        url: '/cn/best-selling'
      }
    }
  };

  function initMegaMenu() {
    const root = document.getElementById('shillsMegaMenuRoot');
    if (!root) return;

    let activeMenuId = null;
    let closeTimer = null;
    let openTimer = null;

    function getMegaLinkDot(text) {
      const t = (text || '').toLowerCase();
      if (t.includes('cat eye') || t.includes('9d')) return 'linear-gradient(135deg, #c084fc, #6366f1, #e2e8f0)';
      if (t.includes('glitter') || t.includes('shimmer') || t.includes('sparkle')) return 'linear-gradient(135deg, #fde68a, #f472b6, #a855f7)';
      if (t.includes('red') || t.includes('wine') || t.includes('lip')) return '#9f1239';
      if (t.includes('platinum') || t.includes('silver') || t.includes('chrome')) return 'linear-gradient(135deg, #f8fafc, #94a3b8)';
      if (t.includes('gold') || t.includes('diamond')) return 'linear-gradient(135deg, #fef08a, #d97706)';
      if (t.includes('jelly') || t.includes('glass') || t.includes('clear')) return 'linear-gradient(135deg, #fbcfe8, #ffffff)';
      if (t.includes('matte') || t.includes('black')) return '#27272a';
      if (t.includes('rose') || t.includes('pink') || t.includes('blush')) return '#f43f5e';
      if (t.includes('base') || t.includes('primer') || t.includes('nude')) return '#e8beac';
      if (t.includes('oil') || t.includes('serum') || t.includes('aloe') || t.includes('skin')) return '#10b981';
      if (t.includes('lamp') || t.includes('uv')) return '#7c3aed';
      return '#a855f7';
    }

    function renderMegaMenu(id) {
      const data = megaMenuData[id];
      if (!data) {
        closeMegaMenu();
        return;
      }

      const catObj = state.categories.find(c => c.url === data.categoryUrl || c.handle === id);
      const catName = catObj ? catObj.name : (data.title || id);
      const catProducts = state.products.filter(p =>
        p.section.toLowerCase() === catName.toLowerCase() ||
        p.section.toLowerCase() === (data.title || '').toLowerCase()
      );
      const liveSpotProd = (data.spotlight && findProductByUrl(data.spotlight.url)) || catProducts[0] || null;
      const spot = liveSpotProd ? {
        tag: (data.spotlight && data.spotlight.tag) || 'FEATURED',
        title: liveSpotProd.name,
        price: liveSpotProd.price,
        mrp: liveSpotProd.mrp > liveSpotProd.price ? liveSpotProd.mrp : null,
        image: liveSpotProd.image,
        url: liveSpotProd.url
      } : data.spotlight;

      const trendingItems = (catProducts.length ? catProducts : state.products)
        .filter(p => !spot || p.url !== spot.url)
        .slice(0, 3);

      root.innerHTML = `
        <div class="shills-mega-menu-panel">
          <div class="shills-mega-grid">
            ${data.columns.map(col => `
              <div class="shills-mega-col">
                <div class="shills-mega-heading">${esc(col.heading)}</div>
                <ul class="shills-mega-list">
                  ${col.links.map(link => `
                    <li>
                      <a href="${esc(link.url)}" data-spa-nav="${esc(link.url)}" class="shills-mega-link">
                        <span class="shills-mega-link-dot" style="background: ${getMegaLinkDot(link.text)};"></span>
                        <span class="shills-mega-link-text">${esc(link.text)}</span>
                        ${link.badge ? `<span class="shills-mega-tag ${link.badge.toLowerCase().includes('sale') || link.badge.includes('%') ? 'sale' : (link.badge.toLowerCase().includes('hot') ? 'hot' : '')}">${esc(link.badge)}</span>` : ''}
                      </a>
                    </li>
                  `).join('')}
                </ul>
              </div>
            `).join('')}

            ${spot ? `
              <div class="shills-mega-spotlight-card" data-spa-nav="${esc(spot.url)}" style="grid-row: span 2;">
                <div>
                  <div class="shills-spotlight-badge">★ ${esc(spot.tag)}</div>
                  <div class="shills-spotlight-img-wrap">
                    <img src="${esc(spot.image)}" alt="${esc(spot.title)}" loading="lazy" />
                  </div>
                  <div class="shills-spotlight-title" title="${esc(spot.title)}">${esc(spot.title)}</div>
                </div>
                <div class="shills-spotlight-footer">
                  <div>
                    <span class="shills-spotlight-price">₹${esc(spot.price)}</span>
                    ${spot.mrp ? `<span class="shills-spotlight-mrp">₹${esc(spot.mrp)}</span>` : ''}
                  </div>
                  <button type="button" class="shills-spotlight-btn">Shop Now</button>
                </div>
              </div>
            ` : ''}

            ${data.promo ? `
              <div class="shills-mega-promo-card" data-spa-nav="${esc(data.promo.url)}" style="grid-row: span 2;">
                <div>
                  <span class="shills-mega-promo-badge">${esc(data.promo.badge)}</span>
                  <div class="shills-mega-promo-title">${esc(data.promo.title)}</div>
                  <div class="shills-mega-promo-desc">${esc(data.promo.desc)}</div>
                </div>
                <button type="button" class="shills-mega-promo-btn">${esc(data.promo.cta)}</button>
              </div>
            ` : ''}

            ${trendingItems.length ? `
              <div class="shills-mega-trending-strip">
                ${trendingItems.map(tp => `
                  <div class="shills-mega-mini-card" data-spa-nav="${esc(tp.url)}">
                    <img src="${esc(tp.image)}" alt="${esc(tp.name)}" loading="lazy" />
                    <div style="flex:1; min-width:0;">
                      <div style="font-size: 0.75rem; font-weight: 600; color: #111111; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${esc(tp.name)}</div>
                      <div style="font-size: 0.7rem; color: #71717a; margin-top: 2px;">
                        <strong style="color:#111111;">₹${tp.price}</strong>
                        ${tp.variants && tp.variants.length > 1 ? ` • ${tp.variants.length} Shades` : ''}
                      </div>
                    </div>
                  </div>
                `).join('')}
              </div>
            ` : ''}
          </div>

          <div class="shills-mega-bottom-bar">
            <div class="shills-mega-trust-badges">
              <span class="shills-mega-trust-tag">Concept Storefront</span>
              <span class="shills-mega-dot">•</span>
              <span class="shills-mega-trust-tag">Free Shipping ₹999+</span>
              <span class="shills-mega-dot">•</span>
              <span class="shills-mega-trust-tag">Code: FIRST5</span>
            </div>
            <a href="${esc(data.categoryUrl)}" data-spa-nav="${esc(data.categoryUrl)}" class="shills-mega-view-all-btn">
              View All ${esc(catName)} (${catProducts.length}) →
            </a>
          </div>
        </div>
      `;

      root.classList.add('is-open');
    }

    function openMegaMenu(id) {
      clearTimeout(closeTimer);
      clearTimeout(openTimer);
      activeMenuId = id;

      document.querySelectorAll('.__8pvtm').forEach(b => {
        b.classList.toggle('has-mega-open', b.getAttribute('data-mega-id') === id);
      });

      renderMegaMenu(id);
    }

    function closeMegaMenu() {
      clearTimeout(closeTimer);
      clearTimeout(openTimer);
      activeMenuId = null;
      root.classList.remove('is-open');
      document.querySelectorAll('.__8pvtm').forEach(b => {
        b.classList.remove('has-mega-open');
      });
    }

    function queueClose() {
      clearTimeout(closeTimer);
      closeTimer = setTimeout(() => {
        closeMegaMenu();
      }, 160);
    }

    // Attach hover listeners to tab buttons
    document.querySelectorAll('.__8pvtm[data-mega-id]').forEach(btn => {
      const megaId = btn.getAttribute('data-mega-id');

      btn.addEventListener('mouseenter', () => {
        clearTimeout(closeTimer);
        if (activeMenuId && activeMenuId !== megaId) {
          openMegaMenu(megaId);
        } else {
          openTimer = setTimeout(() => {
            openMegaMenu(megaId);
          }, 80);
        }
      });

      btn.addEventListener('mouseleave', () => {
        clearTimeout(openTimer);
        queueClose();
      });

      // Clicking tab navigates to category & closes mega menu
      btn.addEventListener('click', () => {
        closeMegaMenu();
      });
    });

    // Keep mega menu open while hovering root panel
    root.addEventListener('mouseenter', () => {
      clearTimeout(closeTimer);
    });

    root.addEventListener('mouseleave', () => {
      queueClose();
    });

    window.closeMegaMenu = closeMegaMenu;

    // Immediate dismissal and navigation when clicking any interactive link/card inside the mega menu
    root.addEventListener('click', (e) => {
      const clickTarget = e.target.closest('[data-spa-nav], a[href], button');
      if (clickTarget) {
        closeMegaMenu();
        const url = clickTarget.getAttribute('data-spa-nav') || clickTarget.getAttribute('href');
        if (url && !url.startsWith('http') && !url.startsWith('#')) {
          e.preventDefault();
          navigateTo(url);
        }
      }
    });

    // Close on any outside click
    document.addEventListener('click', (e) => {
      if (!e.target.closest('#shillsMegaMenuRoot') && !e.target.closest('.__8pvtm')) {
        closeMegaMenu();
      }
    });

    // Close on escape key
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeMegaMenu();
    });
  }


  function showHomeView() {
    if (state.spaContainer) {
      state.spaContainer.style.display = 'none';
      state.spaContainer.innerHTML = '';
    }
    if (state.homeContainer) {
      state.homeContainer.style.display = '';
      renderHomePage();
    }
    setActiveMenuTab('All');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function showSpaView(html) {
    if (state.homeContainer) state.homeContainer.style.display = 'none';
    if (state.spaContainer) {
      state.spaContainer.style.display = 'block';
      state.spaContainer.innerHTML = html;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // --- Full Single Product Page (PDP) ---
  function renderProductPage(prod) {
    if (!prod) return showHomeView();
    document.title = `${prod.name} - Buy Online at ₹${prod.price} | Shills Professional`;
    const discount = prod.mrp > prod.price ? Math.round(((prod.mrp - prod.price) / prod.mrp) * 100) : 0;
    const savings = Math.max(0, prod.mrp - prod.price);
    const imgs = (prod.images && prod.images.length > 0) ? prod.images : [prod.image];

    const variants = (prod.variants && prod.variants.length > 0)
      ? prod.variants
      : [{ label: prod.weight || '1 Unit', price: prod.price, mrp: prod.mrp }];

    const hasVars = variants.length > 1;
    const hasColorVars = variants.some(v => isColorVariant(v.label));
    prod._activeVariant = variants[0];

    let similar = state.products.filter(p => p.url !== prod.url && p.section === prod.section);
    if (similar.length < 5) {
      similar = similar.concat(state.products.filter(p => p.url !== prod.url && p.section !== prod.section)).slice(0, 10);
    } else {
      similar = similar.slice(0, 10);
    }

    const catObj = state.categories.find(c => c.name === prod.section);
    const catUrl = catObj ? catObj.url : `/cn/${prod.section.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

    const html = `
      <nav class="zp-breadcrumb">
        <a href="/" data-spa-nav="/">Home</a>
        <span>›</span>
        <a href="${esc(catUrl)}" data-spa-nav="${esc(catUrl)}">${esc(prod.section)}</a>
        <span>›</span>
        <span style="color: #111111; font-weight: 500; font-size: 0.74rem;">${esc(prod.name)}</span>
      </nav>

      <div class="zp-pdp-grid">
        <div class="zp-pdp-gallery">
          <div class="zp-pdp-img-box">
            ${discount > 0 ? `<span class="zp-discount-badge" style="top: 14px; left: 14px; font-size: 11px; padding: 3px 8px;">${discount}% OFF</span>` : ''}
            <button type="button" id="pdpShareBtn" title="Copy Product Link" style="position: absolute; top: 14px; right: 14px; background: #ffffff; border: 1px solid #e5e7eb; border-radius: 9999px; width: 34px; height: 34px; display: flex; align-items: center; justify-content: center; cursor: pointer; box-shadow: 0 2px 6px rgba(0,0,0,0.04);">🔗</button>
            <img id="pdpMainImg" src="${esc(imgs[0])}" alt="${esc(prod.name)}" />
          </div>

          <div class="zp-pdp-thumbs">
            ${imgs.map((src, i) => `
              <button type="button" class="zp-pdp-thumb ${i === 0 ? 'active' : ''}" data-thumb-src="${esc(src)}">
                <img src="${esc(src)}" alt="View ${i + 1}" />
              </button>
            `).join('')}
          </div>

          <div style="display: grid; grid-template-columns: repeat(2, 1fr); gap: 0.75rem; margin-top: 1rem;">
            <div style="background: #faf8fc; border: 1px solid #ece9f2; border-radius: 0.5rem; padding: 0.65rem; text-align: center; font-size: 0.74rem; color: #374151; font-weight: 500;">✓ Concept Product Preview</div>
            <div style="background: #faf8fc; border: 1px solid #ece9f2; border-radius: 0.5rem; padding: 0.65rem; text-align: center; font-size: 0.74rem; color: #374151; font-weight: 500;">↺ Salon Catalog Showcase</div>
          </div>
        </div>

        <div>
          <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px;">
            <a href="${esc(catUrl)}" data-spa-nav="${esc(catUrl)}" style="display: inline-block; font-size: 0.72rem; font-weight: 600; color: #701a75; text-transform: uppercase; letter-spacing: 0.08em; text-decoration: none;">${esc(prod.brand)} ›</a>
            <span class="shills-pro-badge" style="margin: 0; font-size: 8.5px; padding: 3px 8px;">★ CONCEPT SHOWCASE</span>
          </div>

          <h1 style="font-size: 1.35rem; font-weight: 600; color: #111111; margin: 0 0 10px 0; line-height: 1.38; letter-spacing: -0.015em;">${esc(prod.name)}</h1>

          <div style="display: flex; align-items: center; gap: 10px; margin-bottom: 1rem;">
            <span style="background: #ecfdf5; color: #059669; font-weight: 600; font-size: 0.8rem; padding: 3px 9px; border-radius: 6px;">★ ${prod.rating}</span>
            <span style="font-size: 0.8rem; color: #71717a;">(${Number(prod.reviews).toLocaleString()} sample ratings • illustrative)</span>
          </div>

          <div class="shills-pdp-variants-wrapper">
            <div class="shills-variant-header">
              <div class="shills-variant-type-label">
                ${hasColorVars ? 'SHADE / COLOR' : 'OPTION / VARIANT'}:
                <span id="pdpActiveVariantName" class="shills-active-variant-chip">${esc(variants[0].label)}${hasColorVars ? ` • ${getShadeName(variants[0].label)}` : ''}</span>
              </div>
              ${hasVars ? `<span class="shills-variant-count">(${variants.length} available)</span>` : ''}
            </div>

            ${hasColorVars ? `
              <div class="shills-swatches-grid">
                ${variants.map((v, idx) => `
                  <button type="button" class="shills-swatch-btn ${idx === 0 ? 'active' : ''}" data-v-idx="${idx}" title="${esc(v.label)} - ${getShadeName(v.label)}">
                    <span class="shills-swatch-color" style="background: ${getVariantColor(v.label)}"></span>
                  </button>
                `).join('')}
              </div>
            ` : ''}

            <div class="zp-variant-row" style="margin-top: ${hasColorVars ? '10px' : '0'};">
              ${variants.map((v, idx) => `
                <button type="button" class="zp-variant-pill ${idx === 0 ? 'active' : ''}" data-v-idx="${idx}" data-v-price="${v.price}" data-v-mrp="${v.mrp}">
                  ${hasColorVars ? `<span class="zp-pill-swatch-dot" style="background: ${getVariantColor(v.label)};"></span>` : ''}
                  <div>
                    <div style="font-size: 0.78rem; font-weight: 600; color: #111111;">${esc(v.label)}</div>
                    <div style="font-size: 0.72rem; color: #52525b; margin-top: 1px;">
                      <strong>₹${v.price}</strong>
                      ${v.mrp > v.price ? `<span style="text-decoration: line-through; color: #a1a1aa; margin-left: 3px;">₹${v.mrp}</span>` : ''}
                    </div>
                  </div>
                </button>
              `).join('')}
            </div>
          </div>

          <div style="border-top: 1px solid #f3f4f6; border-bottom: 1px solid #f3f4f6; padding: 0.9rem 0; margin-bottom: 1.25rem;">
            <div style="display: flex; align-items: baseline; gap: 10px;">
              <span id="pdpPriceDisplay" style="font-size: 1.55rem; font-weight: 700; color: #111111; letter-spacing: -0.01em;">₹${variants[0].price}</span>
              <span id="pdpMrpDisplay" style="font-size: 0.9rem; color: #a1a1aa; text-decoration: line-through; ${variants[0].mrp > variants[0].price ? '' : 'display:none;'}">MRP ₹${variants[0].mrp}</span>
              <span id="pdpSavingsDisplay" style="background: #dcfce7; color: #15803d; font-weight: 600; font-size: 0.76rem; padding: 2px 8px; border-radius: 4px; ${variants[0].mrp > variants[0].price ? '' : 'display:none;'}">
                Save ₹${Math.max(0, variants[0].mrp - variants[0].price)} (${variants[0].mrp > variants[0].price ? Math.round(((variants[0].mrp - variants[0].price) / variants[0].mrp) * 100) : 0}% OFF)
              </span>
            </div>
            <p style="margin: 4px 0 0 0; font-size: 0.72rem; color: #71717a;">(Inclusive of all taxes)</p>
          </div>

          <div style="display: flex; gap: 12px; margin-bottom: 1.25rem;">
            <div class="zp-cta-slot" data-slot-url="${esc(prod.url)}" data-full="1" style="flex: 1; display: flex;">
              ${renderCtaControl(prod, true)}
            </div>
            <button type="button" id="pdpOpenCartBtn" style="background: #f5f0ff; color: #3c006b; border: 1px solid #ddd6fe; padding: 0.8rem 1.2rem; border-radius: 9999px; font-size: 0.8rem; font-weight: 600; cursor: pointer;">
              View Cart
            </button>
          </div>

          <div class="zp-offers-box">
            <div style="font-size: 0.78rem; font-weight: 600; color: #4c1d95; margin-bottom: 4px; letter-spacing: 0.01em;">🏷️ Active Offers (Concept Storefront)</div>
            <div style="font-size: 0.76rem; color: #5b21b6;">• Use code <strong>FIRST5</strong> in cart for 5% instant discount</div>
            <div style="font-size: 0.76rem; color: #5b21b6; margin-top: 2px;">• Free express shipping above ₹999 • Secret Santa Gift above ₹1,999</div>
          </div>

          <div style="background: #faf9fc; border: 1px solid #ece9f2; border-radius: 0.75rem; padding: 1rem; margin-bottom: 1rem;">
            <h3 style="margin: 0 0 0.65rem 0; font-size: 0.85rem; font-weight: 600; color: #111111;">Concept Storefront Highlights</h3>
            <div style="display: flex; flex-direction: column; gap: 0.55rem; font-size: 0.8rem; color: #52525b;">
              <div><strong>💅 Salon-Grade Catalog:</strong> Curated UV/LED gel polishes, lamps, extensions &amp; beauty essentials.</div>
              <div><strong>📦 Express Shipping:</strong> Complimentary shipping on orders above ₹999.</div>
              <div><strong>ℹ️ Demo Notice:</strong> Unofficial concept redesign — no real orders or payments are processed.</div>
            </div>
          </div>

          <details class="zp-accordion" open>
            <summary>Product Information <span>▾</span></summary>
            <p style="margin: 0.65rem 0 0.75rem 0; font-size: 0.82rem; color: #52525b; line-height: 1.55;">${esc(prod.desc)}</p>
            <div style="display: grid; grid-template-columns: 140px 1fr; gap: 6px 12px; font-size: 0.8rem; padding-top: 0.5rem;">
              <span style="color: #71717a;">Brand</span><span style="font-weight: 600; color: #111111;">${esc(prod.brand)}</span>
              <span style="color: #71717a;">Option</span><span id="pdpInfoOption" style="font-weight: 600; color: #111111;">${esc(variants[0].label)}</span>
              <span style="color: #71717a;">Category</span><span style="font-weight: 600; color: #111111;">${esc(prod.section)}</span>
            </div>
          </details>
        </div>
      </div>

      <div class="zp-pdp-mobile-bar">
        <div>
          <div id="pdpMobilePrice" style="font-size: 1rem; font-weight: 700; color: #111111;">₹${variants[0].price}</div>
          <div id="pdpMobileVariant" style="font-size: 0.72rem; color: #71717a;">${esc(variants[0].label)}</div>
        </div>
        <div class="zp-cta-slot" data-slot-url="${esc(prod.url)}" data-full="1" style="flex: 1; display: flex; max-width: 220px;">
          ${renderCtaControl(prod, true)}
        </div>
      </div>

      <section style="margin-top: 2.5rem;">
        <h2 style="font-size: 1.25rem; font-weight: 600; color: #111111; margin: 0 0 1rem 0; letter-spacing: -0.015em;">Similar Products</h2>
        <div class="zp-prod-grid">
          ${similar.map(renderProductCard).join('')}
        </div>
      </section>
    `;

    showSpaView(html);

    const viewCartBtn = document.getElementById('pdpOpenCartBtn');
    if (viewCartBtn) viewCartBtn.addEventListener('click', openCartDrawer);

    const shareBtn = document.getElementById('pdpShareBtn');
    if (shareBtn) {
      shareBtn.addEventListener('click', () => {
        if (navigator.clipboard) navigator.clipboard.writeText(window.location.href).catch(() => {});
        showToast('Product link copied!');
      });
    }

    const mainImg = document.getElementById('pdpMainImg');
    document.querySelectorAll('.zp-pdp-thumb').forEach(th => {
      th.addEventListener('click', () => {
        document.querySelectorAll('.zp-pdp-thumb').forEach(t => t.classList.remove('active'));
        th.classList.add('active');
        if (mainImg && th.dataset.thumbSrc) mainImg.src = th.dataset.thumbSrc;
      });
    });

    function selectVariant(idx) {
      const v = variants[idx];
      if (!v) return;
      prod._activeVariant = v;

      document.querySelectorAll('.shills-swatch-btn').forEach(b => {
        b.classList.toggle('active', parseInt(b.dataset.vIdx, 10) === idx);
      });
      document.querySelectorAll('.zp-variant-pill').forEach(p => {
        p.classList.toggle('active', parseInt(p.dataset.vIdx, 10) === idx);
      });

      const chip = document.getElementById('pdpActiveVariantName');
      if (chip) {
        chip.textContent = `${v.label}${hasColorVars ? ` • ${getShadeName(v.label)}` : ''}`;
      }

      const vp = document.getElementById('pdpPriceDisplay');
      const vm = document.getElementById('pdpMrpDisplay');
      const vs = document.getElementById('pdpSavingsDisplay');
      if (vp) vp.textContent = `₹${v.price}`;
      if (vm) {
        if (Number(v.mrp) > Number(v.price)) {
          vm.style.display = '';
          vm.textContent = `MRP ₹${v.mrp}`;
        } else {
          vm.style.display = 'none';
        }
      }
      if (vs) {
        if (Number(v.mrp) > Number(v.price)) {
          const sav = Number(v.mrp) - Number(v.price);
          const pct = Math.round((sav / Number(v.mrp)) * 100);
          vs.style.display = '';
          vs.textContent = `Save ₹${sav} (${pct}% OFF)`;
        } else {
          vs.style.display = 'none';
        }
      }

      const mobP = document.getElementById('pdpMobilePrice');
      const mobV = document.getElementById('pdpMobileVariant');
      if (mobP) mobP.textContent = `₹${v.price}`;
      if (mobV) mobV.textContent = v.label;
      const infoOpt = document.getElementById('pdpInfoOption');
      if (infoOpt) infoOpt.textContent = v.label;

      const ctaBtn = document.querySelector(`.zp-cta-slot[data-slot-url="${prod.url}"] .zp-add-btn`);
      if (ctaBtn) {
        ctaBtn.innerHTML = `Add to Bag • ₹${v.price}`;
      }

      // Switch main product image to matching variant image
      if (mainImg) {
        let targetImg = v.image;
        if (!targetImg && prod.images) {
          const digits = (v.label.match(/\d+/) || [])[0];
          if (digits) {
            targetImg = prod.images.find(im => im.includes(digits) || im.includes(v.label.toLowerCase()));
          }
        }
        if (targetImg && mainImg.src !== targetImg) {
          mainImg.style.opacity = '0.5';
          mainImg.src = targetImg;
          setTimeout(() => { mainImg.style.opacity = '1'; }, 100);
          document.querySelectorAll('.zp-pdp-thumb').forEach(th => {
            const thSrc = th.dataset.thumbSrc;
            th.classList.toggle('active', thSrc === targetImg || (targetImg && targetImg.includes(thSrc)));
          });
        }
      }
    }

    document.querySelectorAll('.shills-swatch-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        selectVariant(parseInt(btn.dataset.vIdx, 10));
      });
    });

    document.querySelectorAll('.zp-variant-pill').forEach(pill => {
      pill.addEventListener('click', () => {
        selectVariant(parseInt(pill.dataset.vIdx, 10));
      });
    });
  }

  // --- Full Category / Listing Page (PLP) ---
  function renderCategoryPage(catHandle, activePath) {
    const isAllProducts = catHandle === 'all-products';
    const catObj = state.categories.find(c => c.handle === catHandle || c.url === activePath);
    if (!isAllProducts && !catObj) {
      return render404Page(activePath || `/cn/${catHandle}`);
    }
    const title = isAllProducts ? 'All Products' : catObj.name;
    document.title = `${title} | Shills Professional`;

    if (state._lastCatHandle !== catHandle) {
      state._lastCatHandle = catHandle;
      state.plpPriceFilter = 'all';
      state.plpTypeFilter = 'all';
    }

    let baseMatched = isAllProducts ? [...state.products] : state.products.filter(p => p.section.toLowerCase() === title.toLowerCase());
    if (!isAllProducts && baseMatched.length === 0) {
      const terms = catHandle.split('-').filter(t => t.length > 2);
      baseMatched = state.products.filter(p => terms.some(t => `${p.name} ${p.section} ${p.desc}`.toLowerCase().includes(t)));
    }

    let matched = baseMatched.filter(p => {
      if (state.plpPriceFilter === 'under-399' && p.price > 399) return false;
      if (state.plpPriceFilter === '400-799' && (p.price < 400 || p.price > 799)) return false;
      if (state.plpPriceFilter === '800-plus' && p.price < 800) return false;
      if (state.plpTypeFilter === 'multi-shade' && !(p.variants && p.variants.length > 1)) return false;
      if (state.plpTypeFilter === 'cat-eye' && !`${p.name} ${p.desc}`.toLowerCase().includes('cat eye')) return false;
      if (state.plpTypeFilter === 'glitter' && !`${p.name} ${p.desc}`.toLowerCase().includes('glitter')) return false;
      return true;
    });

    if (state.activeSort === 'price-asc') matched.sort((a, b) => a.price - b.price);
    else if (state.activeSort === 'price-desc') matched.sort((a, b) => b.price - a.price);
    else if (state.activeSort === 'rating') matched.sort((a, b) => (b.rating || 0) - (a.rating || 0));

    const hasMulti = baseMatched.some(p => p.variants && p.variants.length > 1);
    const hasCatEye = baseMatched.some(p => `${p.name} ${p.desc}`.toLowerCase().includes('cat eye'));
    const hasGlitter = baseMatched.some(p => `${p.name} ${p.desc}`.toLowerCase().includes('glitter'));

    const html = `
      <nav class="zp-breadcrumb">
        <a href="/" data-spa-nav="/">Home</a>
        <span>›</span>
        <span style="color: #111111; font-weight: 500; font-size: 0.74rem;">${esc(title)}</span>
      </nav>

      <div class="zp-plp-layout">
        <aside class="zp-plp-sidebar">
          <div style="padding: 0.5rem 0.75rem; font-size: 0.72rem; font-weight: 600; color: #71717a; text-transform: uppercase; letter-spacing: 0.08em;">Categories</div>
          ${state.categories.map(item => {
            const isAct = item.name.toLowerCase() === title.toLowerCase();
            return `<div class="zp-sidebar-item ${isAct ? 'active' : ''}" data-spa-nav="${esc(item.url)}">${esc(item.name)}</div>`;
          }).join('')}
        </aside>

        <div>
          <div style="display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 0.75rem; background: #ffffff; padding: 1rem 1.25rem; border-radius: 0.75rem; border: 1px solid #ece9f2;">
            <div>
              <h1 style="margin: 0; font-size: 1.25rem; font-weight: 600; color: #111111; letter-spacing: -0.015em;">${esc(title)}</h1>
              <p style="margin: 2px 0 0 0; font-size: 0.8rem; color: #71717a;">Showing ${matched.length} of ${baseMatched.length} Shills Professional products</p>
            </div>
            <select id="zpSortSelect" style="padding: 0.45rem 0.75rem; border: 1px solid #e4e4e7; border-radius: 0.5rem; font-size: 0.8rem; font-weight: 500; color: #18181b; background: #ffffff; cursor: pointer;">
              <option value="relevance" ${state.activeSort === 'relevance' ? 'selected' : ''}>Sort: Relevance</option>
              <option value="price-asc" ${state.activeSort === 'price-asc' ? 'selected' : ''}>Price: Low to High</option>
              <option value="price-desc" ${state.activeSort === 'price-desc' ? 'selected' : ''}>Price: High to Low</option>
              <option value="rating" ${state.activeSort === 'rating' ? 'selected' : ''}>Top Rated</option>
            </select>
          </div>

          <div class="shills-filter-bar">
            <button type="button" class="shills-filter-pill ${state.plpPriceFilter === 'all' && state.plpTypeFilter === 'all' ? 'active' : ''}" data-filter-reset="1">All (${baseMatched.length})</button>
            <button type="button" class="shills-filter-pill ${state.plpPriceFilter === 'under-399' ? 'active' : ''}" data-price-filter="under-399">Under ₹399</button>
            <button type="button" class="shills-filter-pill ${state.plpPriceFilter === '400-799' ? 'active' : ''}" data-price-filter="400-799">₹400 – ₹799</button>
            <button type="button" class="shills-filter-pill ${state.plpPriceFilter === '800-plus' ? 'active' : ''}" data-price-filter="800-plus">₹800+</button>
            ${hasMulti ? `<button type="button" class="shills-filter-pill ${state.plpTypeFilter === 'multi-shade' ? 'active' : ''}" data-type-filter="multi-shade">🎨 Multi-Shade</button>` : ''}
            ${hasCatEye ? `<button type="button" class="shills-filter-pill ${state.plpTypeFilter === 'cat-eye' ? 'active' : ''}" data-type-filter="cat-eye">✨ Cat Eye</button>` : ''}
            ${hasGlitter ? `<button type="button" class="shills-filter-pill ${state.plpTypeFilter === 'glitter' ? 'active' : ''}" data-type-filter="glitter">💎 Glitter</button>` : ''}
          </div>

          ${matched.length === 0 ? `
            <div style="background: #ffffff; border: 1px solid #ece9f2; border-radius: 14px; padding: 2.5rem 1.5rem; text-align: center;">
              <p style="font-size: 0.95rem; font-weight: 600; color: #111111; margin: 0 0 8px 0;">No products match these filters</p>
              <button type="button" class="shills-filter-pill active" data-filter-reset="1">Clear Filters</button>
            </div>
          ` : `
            <div class="zp-prod-grid">
              ${matched.map(renderProductCard).join('')}
            </div>
          `}
        </div>
      </div>
    `;

    const prevY = window.scrollY;
    showSpaView(html);
    if (state._preservePlpScroll) {
      state._preservePlpScroll = false;
      window.scrollTo(0, prevY);
    }
    setActiveMenuTab(title);

    const sortEl = document.getElementById('zpSortSelect');
    if (sortEl) {
      sortEl.addEventListener('change', (e) => {
        state.activeSort = e.target.value;
        state._preservePlpScroll = true;
        renderCategoryPage(catHandle, activePath);
      });
    }

    document.querySelectorAll('[data-price-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        const val = btn.dataset.priceFilter;
        state.plpPriceFilter = (state.plpPriceFilter === val) ? 'all' : val;
        renderCategoryPage(catHandle, activePath);
      });
    });

    document.querySelectorAll('[data-type-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        const val = btn.dataset.typeFilter;
        state.plpTypeFilter = (state.plpTypeFilter === val) ? 'all' : val;
        renderCategoryPage(catHandle, activePath);
      });
    });

    document.querySelectorAll('[data-filter-reset]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.plpPriceFilter = 'all';
        state.plpTypeFilter = 'all';
        renderCategoryPage(catHandle, activePath);
      });
    });
  }

  // --- Full Search Page ---
  function renderSearchPage(initialQuery) {
    document.title = 'Search Shills Professional Products';
    const q = (initialQuery || '').trim();
    const matched = matchProducts(q);

    const html = `
      <div style="background: #ffffff; border: 1px solid #ece9f2; border-radius: 0.75rem; padding: 1.25rem; margin-bottom: 1.5rem;">
        <div style="display: flex; align-items: center; gap: 10px; border: 2px solid #7c3aed; border-radius: 0.65rem; padding: 0.65rem 1rem;">
          <span style="font-size: 1.15rem;">🔍</span>
          <input id="zpPageSearchInput" type="text" value="${esc(q)}" placeholder="Search for gel polish, cat eye, nail lamp, primer, skincare..." style="flex: 1; border: none; outline: none; font-size: 1rem; color: #111827;" />
          ${q ? `<button type="button" id="zpClearSearch" style="background: none; border: none; color: #6b7280; cursor: pointer; font-size: 1.1rem;">✕</button>` : ''}
        </div>
        <div style="display: flex; flex-wrap: wrap; gap: 8px; margin-top: 0.85rem; align-items: center;">
          <span style="font-size: 0.75rem; font-weight: 700; color: #6b7280;">TRENDING:</span>
          ${['Gel Polish', 'Cat Eye', 'Nail Lamp', 'Nail Tips', 'Brush', 'Top Coat', 'Vitamin C', 'Lip Gloss'].map(tag => `
            <button type="button" class="zp-search-chip" data-q="${tag}" style="background: #f3f4f6; border: none; padding: 4px 12px; border-radius: 9999px; font-size: 0.8rem; font-weight: 600; color: #374151; cursor: pointer;">${tag}</button>
          `).join('')}
        </div>
      </div>

      <h2 style="font-size: 1.1rem; font-weight: 700; color: #111827; margin: 0 0 1rem 0;">
        ${q ? `Search results for "${esc(q)}" (${matched.length})` : 'Popular Shills Professional Products'}
      </h2>

      ${matched.length === 0 ? `
        <div style="text-align: center; padding: 3rem; background: #ffffff; border-radius: 0.75rem; border: 1px solid #ece9f2;">
          <p style="font-size: 1.1rem; font-weight: 600; color: #374151;">No products matched "${esc(q)}"</p>
          <p style="color: #6b7280; font-size: 0.9rem;">Try searching for Gel Polish, Cat Eye, Lamp, Tips, or Vitamin C.</p>
        </div>
      ` : `
        <div class="zp-prod-grid">
          ${matched.map(renderProductCard).join('')}
        </div>
      `}
    `;

    showSpaView(html);
    const hdrInp = document.getElementById('headerSearchInput');
    if (hdrInp && hdrInp.value !== q) hdrInp.value = q;
    const inp = document.getElementById('zpPageSearchInput');
    if (inp) {
      inp.focus();
      inp.setSelectionRange(inp.value.length, inp.value.length);
      inp.addEventListener('input', (e) => {
        const val = e.target.value;
        clearTimeout(inp._timer);
        inp._timer = setTimeout(() => renderSearchPage(val), 180);
      });
    }
    const clr = document.getElementById('zpClearSearch');
    if (clr) clr.addEventListener('click', () => navigateTo('/search'));
    document.querySelectorAll('.zp-search-chip').forEach(btn => {
      btn.addEventListener('click', () => navigateTo(`/search?query=${encodeURIComponent(btn.dataset.q)}`));
    });
  }

  function navigateTo(url, push = true) {
    if (typeof window.closeMegaMenu === 'function') {
      window.closeMegaMenu();
    }
    const clean = (url || '/').replace(/^https?:\/\/[^/]+/, '') || '/';
    if (push && window.location.pathname + window.location.search !== clean) {
      history.pushState(null, '', clean);
    }
    handleRoute();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function render404Page(badPath) {
    document.title = '404 Page Not Found | Shills Professional Concept';
    setActiveMenuTab('');
    const html = `
      <div style="max-width: 680px; margin: 3rem auto; text-align: center; background: #ffffff; border: 1px solid #ece9f2; border-radius: 16px; padding: 3rem 2rem;">
        <div style="font-size: 0.72rem; font-weight: 700; letter-spacing: 0.14em; color: #701a75; text-transform: uppercase; margin-bottom: 8px;">404 • Page Not Found</div>
        <h1 style="font-size: 1.65rem; font-weight: 700; color: #111111; margin: 0 0 10px 0;">We couldn't find "${esc(badPath)}"</h1>
        <p style="font-size: 0.88rem; color: #52525b; margin: 0 0 1.75rem 0; line-height: 1.55;">The product, category, or page you requested does not exist in this concept storefront.</p>
        <div style="display: flex; flex-wrap: wrap; justify-content: center; gap: 10px; margin-bottom: 1.75rem;">
          <button type="button" data-spa-nav="/" style="background: #111111; color: #ffffff; border: none; border-radius: 9999px; padding: 10px 22px; font-size: 0.82rem; font-weight: 600; cursor: pointer;">Back to Home</button>
          <button type="button" data-spa-nav="/cn/all-products" style="background: #faf8fc; color: #111111; border: 1px solid #e4e4e7; border-radius: 9999px; padding: 10px 22px; font-size: 0.82rem; font-weight: 600; cursor: pointer;">Browse All Products</button>
          <button type="button" data-spa-nav="/search" style="background: #faf8fc; color: #111111; border: 1px solid #e4e4e7; border-radius: 9999px; padding: 10px 22px; font-size: 0.82rem; font-weight: 600; cursor: pointer;">Search Catalog</button>
        </div>
        <div style="border-top: 1px solid #f4f4f5; padding-top: 1.25rem;">
          <div style="font-size: 0.74rem; font-weight: 600; color: #71717a; text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 10px;">Popular Categories</div>
          <div style="display: flex; flex-wrap: wrap; justify-content: center; gap: 8px;">
            <button type="button" class="shills-filter-pill" data-spa-nav="/cn/gel-polish">Gel Polish</button>
            <button type="button" class="shills-filter-pill" data-spa-nav="/cn/cat-eye-kit">Cat Eye &amp; Glitters</button>
            <button type="button" class="shills-filter-pill" data-spa-nav="/cn/nail-lamp">UV/LED Nail Lamps</button>
            <button type="button" class="shills-filter-pill" data-spa-nav="/cn/skin-care">Skincare</button>
          </div>
        </div>
      </div>
    `;
    showSpaView(html);
  }

  function renderInfoPage(slug) {
    setActiveMenuTab('');
    const pages = {
      'shipping': {
        title: 'Shipping Policy (Concept Placeholder)',
        body: 'In this concept storefront demo, orders above ₹999 qualify for complimentary express shipping across India, while orders below ₹999 carry a flat ₹79 demo shipping fee. No real shipments are dispatched from this site.'
      },
      'returns': {
        title: 'Return & Refund Policy (Concept Placeholder)',
        body: 'This is a concept placeholder page. In a live store, unopened and unused cosmetic items are typically eligible for return or replacement within the brand’s official return window.'
      },
      'warranty': {
        title: 'Appliance Warranty Info (Concept Placeholder)',
        body: 'This is a concept placeholder page for UV/LED nail lamps and electric drills. Please refer to the official brand site (shillsprofessional.com) for authoritative warranty terms.'
      },
      'privacy': {
        title: 'Privacy Policy (Concept Placeholder)',
        body: 'This concept storefront stores your demo cart and wishlist locally in your browser (localStorage) only. No personal data, phone numbers, or payment credentials are transmitted to any backend server.'
      },
      'terms': {
        title: 'Terms of Service (Concept Placeholder)',
        body: 'This website is an unofficial UI/UX concept redesign created by Amit Vishwakarma and is not affiliated with, endorsed by, or operated by Shills Professional.'
      },
      'about': {
        title: 'About This Concept Redesign',
        body: 'Built by Amit Vishwakarma as an e-commerce UX/UI concept redesign showcasing category navigation, shade swatch previews, faceted filtering, predictive search, and responsive mobile checkout flows.'
      },
      'faq': {
        title: 'FAQ & Active Demo Offer Terms',
        body: 'Active concept storefront offers: Use code FIRST5 in the cart drawer for 5% OFF, get Free Express Shipping on orders above ₹999, and unlock a complimentary Secret Santa Mystery Gift on orders above ₹1,999 (18–26 Dec).'
      },
      'track-order': {
        title: 'Track Order (Concept Demo)',
        body: 'Order tracking is simulated in this static concept storefront because no real orders are placed or fulfilled.'
      },
      'contact': {
        title: 'Contact (Reference Only)',
        body: 'This concept demo does not provide live customer support. Official brand reference contact listed on shillsprofessional.com: customercare@shillsprofessional.com | +91 99677 64352 (Mon–Fri, 10 AM – 7 PM).'
      }
    };
    const info = pages[slug];
    if (!info) return render404Page(window.location.pathname);
    document.title = `${info.title} | Shills Professional Concept`;
    const html = `
      <nav class="zp-breadcrumb">
        <a href="/" data-spa-nav="/">Home</a>
        <span>›</span>
        <span style="color: #111111; font-weight: 500; font-size: 0.74rem;">${esc(info.title)}</span>
      </nav>
      <div style="max-width: 780px; margin: 1.5rem auto 3rem auto; background: #ffffff; border: 1px solid #ece9f2; border-radius: 16px; padding: 2.25rem;">
        <span style="display: inline-block; font-size: 0.7rem; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: #701a75; background: #fdf4ff; border: 1px solid #f5d0fe; padding: 4px 10px; border-radius: 9999px; margin-bottom: 12px;">Unofficial Concept Storefront</span>
        <h1 style="font-size: 1.5rem; font-weight: 700; color: #111111; margin: 0 0 1rem 0;">${esc(info.title)}</h1>
        <p style="font-size: 0.92rem; color: #3f3f46; line-height: 1.7; margin: 0 0 1.75rem 0;">${esc(info.body)}</p>
        <button type="button" data-spa-nav="/" style="background: #111111; color: #ffffff; border: none; border-radius: 9999px; padding: 10px 22px; font-size: 0.82rem; font-weight: 600; cursor: pointer;">← Back to Storefront</button>
      </div>
    `;
    showSpaView(html);
  }

  function handleRoute() {
    if (typeof window.closeMegaMenu === 'function') {
      window.closeMegaMenu();
    }
    const root = document.getElementById('shillsMegaMenuRoot');
    if (root) root.classList.remove('is-open');
    document.querySelectorAll('.__8pvtm').forEach(b => b.classList.remove('has-mega-open'));
    const path = window.location.pathname;
    const params = new URLSearchParams(window.location.search);

    if (path === '/' || path === '') {
      showHomeView();
      return;
    }
    if (path.startsWith('/search')) {
      setActiveMenuTab('');
      renderSearchPage(params.get('query') || '');
      return;
    }
    if (path.startsWith('/policies/') || path.startsWith('/pages/')) {
      const slug = path.split('/').filter(Boolean)[1] || '';
      renderInfoPage(slug);
      return;
    }
    if (path.includes('/pn/')) {
      setActiveMenuTab('');
      const prod = findProductByUrl(path);
      if (!prod) {
        render404Page(path);
        return;
      }
      renderProductPage(prod);
      return;
    }
    if (path.startsWith('/cn/')) {
      const parts = path.split('/').filter(Boolean);
      const handle = parts[1] || '';
      renderCategoryPage(handle, path);
      return;
    }
    render404Page(path);
  }

  // --- Cart Drawer ---
  function openCartDrawer() {
    const existing = document.getElementById('zeptoCartOverlay');
    if (existing) existing.remove();

    const drawerOverlay = document.createElement('div');
    drawerOverlay.className = 'zepto-drawer-overlay';
    drawerOverlay.id = 'zeptoCartOverlay';

    const count = getCartCount();
    const total = getCartTotal();
    const items = Object.values(state.cart);
    const couponApplied = (state.couponCode || '').toUpperCase() === 'FIRST5';
    const discountAmt = couponApplied ? Math.round(total * 0.05) : 0;
    const afterDiscount = Math.max(0, total - discountAmt);
    const shippingFee = total >= 999 || total === 0 ? 0 : 79;
    const finalTotal = afterDiscount + shippingFee;
    const shipRemain = Math.max(0, 999 - total);
    const shipPct = Math.min(100, Math.round((total / 999) * 100));
    const giftUnlocked = total >= 1999;

    drawerOverlay.innerHTML = `
      <div class="zepto-drawer">
        <div style="padding: 1.15rem 1.25rem; border-bottom: 1px solid #e5e7eb; display: flex; align-items: center; justify-content: space-between;">
          <div>
            <h2 style="font-size: 1.1rem; font-weight: 600; color: #111111; margin: 0; letter-spacing: -0.01em;">Your Cart</h2>
            <p style="font-size: 0.78rem; color: #71717a; margin: 2px 0 0 0;">${count} ${count === 1 ? 'item' : 'items'} • Concept Storefront</p>
          </div>
          <button type="button" id="closeCartBtn" style="background: none; border: none; font-size: 1.3rem; cursor: pointer; color: #71717a; padding: 4px;">✕</button>
        </div>

        ${items.length > 0 ? `
          <div style="padding: 0.75rem 1.25rem; background: #faf8fc; border-bottom: 1px solid #ece9f2;">
            <div style="font-size: 0.76rem; font-weight: 600; color: ${shipRemain === 0 ? '#059669' : '#3c006b'}; margin-bottom: 6px;">
              ${shipRemain === 0 ? '✓ FREE Express Shipping unlocked!' : `Add ₹${shipRemain} more for FREE Express Shipping (₹999+)`}
            </div>
            <div style="width: 100%; height: 6px; background: #e9e4f2; border-radius: 9999px; overflow: hidden;">
              <div style="width: ${shipPct}%; height: 100%; background: ${shipRemain === 0 ? '#10b981' : '#701a75'}; transition: width 0.25s;"></div>
            </div>
            <div style="font-size: 0.72rem; color: #52525b; margin-top: 6px;">
              ${giftUnlocked ? '🎁 Secret Santa Mystery Gift unlocked (Order ₹1,999+)!' : `Add ₹${1999 - total} more for a FREE Secret Santa Mystery Gift`}
            </div>
          </div>
        ` : ''}

        <div style="flex: 1; overflow-y: auto; padding: 1.25rem;">
          ${items.length === 0 ? `
            <div style="text-align: center; padding: 3rem 1rem;">
              <div style="font-size: 2.5rem; margin-bottom: 1rem;">💅</div>
              <h3 style="font-size: 1rem; font-weight: 600; color: #18181b;">Your cart is empty</h3>
              <p style="color: #71717a; font-size: 0.82rem; margin-top: 0.5rem;">Add salon-grade gel polishes, nail art &amp; beauty essentials!</p>
              <button type="button" id="cartShopNow" style="margin-top: 1.5rem; background: #111111; color: white; border: none; padding: 0.6rem 1.4rem; border-radius: 9999px; font-weight: 600; font-size: 0.8rem; cursor: pointer;">Shop Now</button>
            </div>
          ` : `
            <div style="display: flex; flex-direction: column; gap: 1rem;">
              ${items.map(it => `
                <div style="display: flex; align-items: center; gap: 0.75rem; padding-bottom: 1rem; border-bottom: 1px solid #f3f4f6;">
                  <img src="${esc(it.image)}" alt="${esc(it.name)}" style="width: 52px; height: 52px; object-fit: contain; border-radius: 0.375rem; border: 1px solid #e5e7eb; background: #f9fafb;" />
                  <div style="flex: 1; min-width: 0;">
                    <h4 style="font-size: 0.82rem; font-weight: 500; color: #18181b; margin: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; line-height: 1.35;">${esc(it.name)}</h4>
                    ${it.variantLabel ? `<div class="cart-item-variant">Variant: ${esc(it.variantLabel)}</div>` : `<p style="font-size: 0.72rem; color: #71717a; margin: 2px 0 0 0;">${esc(it.weight || '')}</p>`}
                    <p style="font-size: 0.82rem; color: #111111; margin: 3px 0 0 0; font-weight: 700;">₹${it.price * it.quantity} <span style="font-weight:400; font-size:0.72rem; color:#71717a;">(₹${it.price} × ${it.quantity})</span></p>
                  </div>
                  <div style="display: flex; flex-direction: column; align-items: flex-end; gap: 4px;">
                    <button type="button" class="cart-remove-item" data-id="${esc(it.id)}" title="Remove item" style="background:none; border:none; font-size:0.75rem; color:#a1a1aa; cursor:pointer; padding:0;">✕ Remove</button>
                    <div class="qty-stepper">
                      <button type="button" class="cart-minus" data-id="${esc(it.id)}">−</button>
                      <span>${it.quantity}</span>
                      <button type="button" class="cart-plus" data-id="${esc(it.id)}">+</button>
                    </div>
                  </div>
                </div>
              `).join('')}
              ${giftUnlocked ? `
                <div style="display: flex; align-items: center; gap: 0.75rem; padding: 0.65rem 0.75rem; background: #fdf4ff; border: 1px dashed #d8b4fe; border-radius: 0.5rem;">
                  <span style="font-size: 1.35rem;">🎁</span>
                  <div style="flex:1;">
                    <div style="font-size: 0.8rem; font-weight: 600; color: #581c87;">Secret Santa Mystery Gift</div>
                    <div style="font-size: 0.7rem; color: #7e22ce;">Unlocked for orders above ₹1,999</div>
                  </div>
                  <span style="font-size: 0.78rem; font-weight: 700; color: #059669;">FREE</span>
                </div>
              ` : ''}
            </div>

            <div style="margin-top: 1.25rem; display: flex; gap: 8px;">
              <input id="cartCouponInput" type="text" placeholder="Promo code (try FIRST5)" value="${esc(state.couponCode || '')}" style="flex:1; padding: 8px 12px; border: 1px solid #d4d4d8; border-radius: 8px; font-size: 0.8rem; text-transform: uppercase;" />
              <button type="button" id="applyCouponBtn" style="background: #111111; color: #ffffff; border: none; border-radius: 8px; padding: 8px 14px; font-size: 0.78rem; font-weight: 600; cursor: pointer;">${couponApplied ? 'Applied ✓' : 'Apply'}</button>
            </div>

            <div style="margin-top: 1rem; background: #f9fafb; padding: 1rem; border-radius: 0.5rem; border: 1px solid #e5e7eb;">
              <h4 style="font-size: 0.82rem; font-weight: 600; color: #111111; margin: 0 0 0.75rem 0; letter-spacing: 0.02em;">Bill Details</h4>
              <div style="display: flex; justify-content: space-between; font-size: 0.8rem; color: #52525b; margin-bottom: 0.35rem;">
                <span>Subtotal</span>
                <span>₹${total}</span>
              </div>
              ${couponApplied ? `
                <div style="display: flex; justify-content: space-between; font-size: 0.8rem; color: #059669; margin-bottom: 0.35rem;">
                  <span>Coupon (FIRST5 • 5% OFF)</span>
                  <span>−₹${discountAmt}</span>
                </div>
              ` : ''}
              <div style="display: flex; justify-content: space-between; font-size: 0.8rem; color: #52525b; margin-bottom: 0.35rem;">
                <span>Express Shipping</span>
                <span style="color: ${shippingFee === 0 ? '#059669' : '#111111'}; font-weight: 600;">${shippingFee === 0 ? 'FREE' : `₹${shippingFee}`}</span>
              </div>
              <div style="border-top: 1px dashed #e4e4e7; padding-top: 0.5rem; display: flex; justify-content: space-between; font-weight: 700; font-size: 0.95rem; color: #111111;">
                <span>To Pay</span>
                <span>₹${finalTotal}</span>
              </div>
            </div>
          `}
        </div>

        ${items.length > 0 ? `
          <div style="padding: 1.25rem; border-top: 1px solid #e5e7eb; background: #ffffff;">
            <button type="button" id="checkoutBtn" style="width: 100%; background: #111111; color: white; border: none; padding: 0.8rem 1.2rem; border-radius: 9999px; font-weight: 600; font-size: 0.88rem; cursor: pointer; display: flex; justify-content: space-between; align-items: center; letter-spacing: 0.02em;">
              <span>₹${finalTotal} • Proceed to Demo Checkout</span>
              <span>→</span>
            </button>
          </div>
        ` : ''}
      </div>
    `;

    document.body.appendChild(drawerOverlay);

    drawerOverlay.addEventListener('click', (e) => {
      if (e.target === drawerOverlay || e.target.id === 'closeCartBtn' || e.target.id === 'cartShopNow') {
        drawerOverlay.remove();
      }
    });

    drawerOverlay.querySelectorAll('.cart-plus').forEach(b => {
      b.addEventListener('click', () => {
        const id = b.dataset.id;
        if (state.cart[id]) {
          state.cart[id].quantity += 1;
          saveCart();
          syncInlineCartButtons(id);
          openCartDrawer();
        }
      });
    });

    drawerOverlay.querySelectorAll('.cart-minus').forEach(b => {
      b.addEventListener('click', () => {
        const id = b.dataset.id;
        if (state.cart[id]) {
          state.cart[id].quantity -= 1;
          if (state.cart[id].quantity <= 0) delete state.cart[id];
          saveCart();
          syncInlineCartButtons(id);
          openCartDrawer();
        }
      });
    });

    drawerOverlay.querySelectorAll('.cart-remove-item').forEach(b => {
      b.addEventListener('click', () => {
        const id = b.dataset.id;
        if (state.cart[id]) {
          delete state.cart[id];
          saveCart();
          syncInlineCartButtons(id.split('__')[0]);
          openCartDrawer();
        }
      });
    });

    const applyBtn = drawerOverlay.querySelector('#applyCouponBtn');
    const couponInp = drawerOverlay.querySelector('#cartCouponInput');
    if (applyBtn && couponInp) {
      applyBtn.addEventListener('click', () => {
        const code = couponInp.value.trim().toUpperCase();
        if (code === 'FIRST5') {
          state.couponCode = 'FIRST5';
          localStorage.setItem('shills_coupon', 'FIRST5');
          showToast('FIRST5 applied — 5% OFF!');
          openCartDrawer();
        } else if (!code) {
          state.couponCode = '';
          localStorage.removeItem('shills_coupon');
          openCartDrawer();
        } else {
          showToast('Invalid code. Try FIRST5 for 5% OFF');
        }
      });
    }

    const checkoutBtn = drawerOverlay.querySelector('#checkoutBtn');
    if (checkoutBtn) {
      checkoutBtn.addEventListener('click', () => {
        drawerOverlay.remove();
        openCheckoutModal();
      });
    }
  }

  // --- Location Selector Modal ---
  function openLocationModal() {
    const existing = document.getElementById('zeptoLocationModal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.className = 'zepto-modal-overlay';
    modal.id = 'zeptoLocationModal';

    const cities = [
      'Mumbai 400001, Maharashtra',
      'Bengaluru 560001, Karnataka',
      'Delhi NCR 110001, Delhi',
      'Hyderabad 500001, Telangana',
      'Pune 411001, Maharashtra',
      'Chennai 600001, Tamil Nadu',
      'Kolkata 700001, West Bengal',
      'Ahmedabad 380001, Gujarat'
    ];

    modal.innerHTML = `
      <div class="zepto-modal-card">
        <div style="padding: 1.25rem; border-bottom: 1px solid #e5e7eb; display: flex; justify-content: space-between; align-items: center;">
          <h3 style="margin: 0; font-size: 1.1rem; font-weight: 700; color: #111827;">Select Delivery Location</h3>
          <button type="button" id="closeLocModal" style="background: none; border: none; font-size: 1.3rem; cursor: pointer; color: #6b7280;">✕</button>
        </div>
        <div style="padding: 1.25rem;">
          <div style="display: flex; gap: 8px; margin-bottom: 1rem;">
            <input id="customLocInput" type="text" placeholder="Enter Pincode or City..." value="${esc(state.location)}" style="flex: 1; padding: 0.6rem 0.75rem; border: 1px solid #d1d5db; border-radius: 0.375rem; font-size: 0.9rem;" />
            <button type="button" id="saveCustomLocBtn" style="background: #111111; color: white; border: none; padding: 0 1rem; border-radius: 0.375rem; font-weight: 600; cursor: pointer;">Save</button>
          </div>
          <div style="display: flex; flex-direction: column; gap: 0.5rem;">
            ${cities.map(c => `
              <div class="city-option" data-loc="${esc(c)}" style="padding: 0.65rem 0.75rem; border-radius: 0.375rem; border: 1px solid #e5e7eb; cursor: pointer; font-size: 0.875rem; font-weight: 500; color: #374151; display: flex; justify-content: space-between; align-items: center;">
                <span>📍 ${esc(c)}</span>
                ${state.location === c ? '<span style="color: #10b981; font-weight: 700;">✓ Active</span>' : ''}
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    modal.addEventListener('click', (e) => {
      if (e.target === modal || e.target.id === 'closeLocModal') modal.remove();
    });

    const setLoc = (loc) => {
      state.location = loc;
      localStorage.setItem('shills_location', loc);
      updateLocationUI();
      showToast(`Delivering to ${loc.split(',')[0]}`);
      modal.remove();
    };

    modal.querySelectorAll('.city-option').forEach(opt => {
      opt.addEventListener('click', () => setLoc(opt.dataset.loc));
    });

    modal.querySelector('#saveCustomLocBtn').addEventListener('click', () => {
      const val = modal.querySelector('#customLocInput').value.trim();
      if (val) setLoc(val);
    });
  }

  // --- Auth / Login Modal ---
  function openLoginModal() {
    const existing = document.getElementById('zeptoLoginModal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.className = 'zepto-modal-overlay';
    modal.id = 'zeptoLoginModal';

    modal.innerHTML = `
      <div class="zepto-modal-card" style="max-width: 400px; text-align: center;">
        <div style="padding: 1.25rem; display: flex; justify-content: flex-end;">
          <button type="button" id="closeLoginModal" style="background: none; border: none; font-size: 1.3rem; cursor: pointer; color: #6b7280;">✕</button>
        </div>
        <div style="padding: 0 1.5rem 2rem 1.5rem;">
          <div style="width: 56px; height: 56px; background: #ffe4e9; color: #3c006b; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 1.75rem; margin: 0 auto 1rem auto;">💅</div>
          <h2 style="font-size: 1.25rem; font-weight: 700; color: #111827; margin: 0 0 0.35rem 0;">Concept Sign In (Demo)</h2>
          <p style="font-size: 0.82rem; color: #6b7280; margin: 0 0 1.25rem 0;">Demo login UI only — no real OTP or account data is sent.</p>
          <div style="display: flex; border: 1px solid #d1d5db; border-radius: 0.5rem; overflow: hidden; margin-bottom: 0.75rem;">
            <span style="background: #f9fafb; padding: 0.75rem 0.85rem; font-weight: 600; font-size: 0.9rem; color: #374151; border-right: 1px solid #d1d5db;">+91</span>
            <input id="loginPhoneInput" type="tel" maxlength="10" placeholder="Enter 10-digit Phone" style="flex: 1; border: none; outline: none; padding: 0.75rem; font-size: 0.9rem;" />
          </div>
          <input id="loginEmailInput" type="email" placeholder="Or enter Email (optional)" style="width: 100%; box-sizing: border-box; border: 1px solid #d1d5db; border-radius: 0.5rem; padding: 0.72rem 0.85rem; font-size: 0.88rem; margin-bottom: 1rem;" />
          <button type="button" id="sendOtpBtn" style="width: 100%; background: #111111; color: white; border: none; padding: 0.85rem; border-radius: 0.5rem; font-weight: 700; font-size: 0.95rem; cursor: pointer;">Continue (Demo)</button>
          <p style="font-size: 0.72rem; color: #71717a; margin: 0.85rem 0 0 0; line-height: 1.45;">
            By continuing, you acknowledge this is an unofficial concept demo and agree to our <a href="/policies/terms" data-spa-nav="/policies/terms" style="color:#111111; text-decoration:underline;">Terms</a> &amp; <a href="/policies/privacy" data-spa-nav="/policies/privacy" style="color:#111111; text-decoration:underline;">Privacy Policy</a>.
          </p>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    modal.addEventListener('click', (e) => {
      if (e.target === modal || e.target.id === 'closeLoginModal') modal.remove();
    });

    modal.querySelector('#sendOtpBtn').addEventListener('click', () => {
      const phone = modal.querySelector('#loginPhoneInput').value.trim();
      if (/^\d{10}$/.test(phone)) {
        state.user = { phone, name: 'Shills Pro Member' };
        localStorage.setItem('shills_user', JSON.stringify(state.user));
        updateUserUI();
        showToast(`Logged in with +91 ${phone}`);
        modal.remove();
      } else {
        showToast('Please enter a valid 10-digit mobile number');
      }
    });
  }

  // --- Checkout Modal ---
  function openCheckoutModal() {
    const existing = document.getElementById('zeptoCheckoutModal');
    if (existing) existing.remove();

    const modal = document.createElement('div');
    modal.className = 'zepto-modal-overlay';
    modal.id = 'zeptoCheckoutModal';

    const count = getCartCount();
    const total = getCartTotal();
    const couponApplied = (state.couponCode || '').toUpperCase() === 'FIRST5';
    const discountAmt = couponApplied ? Math.round(total * 0.05) : 0;
    const shippingFee = total >= 999 || total === 0 ? 0 : 79;
    const finalTotal = Math.max(0, total - discountAmt) + shippingFee;

    modal.innerHTML = `
      <div class="zepto-modal-card" style="max-width: 520px; max-height: 90vh; overflow-y: auto;">
        <div style="padding: 1.15rem 1.25rem; border-bottom: 1px solid #e5e7eb; display: flex; justify-content: space-between; align-items: center;">
          <div>
            <h3 style="margin: 0; font-size: 1.05rem; font-weight: 700; color: #111827;">Concept Checkout (Demo Only)</h3>
            <p style="margin: 2px 0 0 0; font-size: 0.74rem; color: #701a75; font-weight: 600;">No real orders or payments are processed</p>
          </div>
          <button type="button" id="closeCheckoutModal" style="background: none; border: none; font-size: 1.3rem; cursor: pointer; color: #6b7280;">✕</button>
        </div>
        <div style="padding: 1.25rem;">
          <div style="background: #fdf4ff; border: 1px solid #f5d0fe; border-radius: 0.5rem; padding: 0.7rem 0.9rem; margin-bottom: 1rem; font-size: 0.78rem; color: #581c87;">
            <strong>Concept Demo Notice:</strong> This is an unofficial UI redesign by Amit Vishwakarma. Submitting simulates an order locally without charging any card or UPI account.
          </div>

          <p style="font-size: 0.76rem; font-weight: 700; color: #374151; margin: 0 0 0.5rem 0; text-transform: uppercase;">Shipping Details (Demo)</p>
          <div style="display: flex; flex-direction: column; gap: 8px; margin-bottom: 1rem;">
            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 8px;">
              <input id="chkName" type="text" placeholder="Full Name" style="width: 100%; box-sizing: border-box; min-width: 0; padding: 8px 10px; border: 1px solid #d1d5db; border-radius: 6px; font-size: 0.82rem;" />
              <input id="chkPhone" type="tel" placeholder="Phone Number" style="width: 100%; box-sizing: border-box; min-width: 0; padding: 8px 10px; border: 1px solid #d1d5db; border-radius: 6px; font-size: 0.82rem;" />
            </div>
            <input id="chkEmail" type="email" placeholder="Email Address" style="width: 100%; box-sizing: border-box; min-width: 0; padding: 8px 10px; border: 1px solid #d1d5db; border-radius: 6px; font-size: 0.82rem;" />
            <input id="chkAddress" type="text" placeholder="Street Address, City, State & Pincode" style="width: 100%; box-sizing: border-box; min-width: 0; padding: 8px 10px; border: 1px solid #d1d5db; border-radius: 6px; font-size: 0.82rem;" />
          </div>

          <p style="font-size: 0.76rem; font-weight: 700; color: #374151; margin: 0 0 0.5rem 0; text-transform: uppercase;">Payment Method (Simulated)</p>
          <div style="display: flex; gap: 8px; margin-bottom: 1rem;">
            <label style="flex:1; display: flex; align-items: center; gap: 6px; padding: 0.6rem; border: 1px solid #d1d5db; border-radius: 6px; cursor: pointer; font-size: 0.82rem;">
              <input type="radio" name="paymethod" value="upi" checked />
              <span>UPI (Demo)</span>
            </label>
            <label style="flex:1; display: flex; align-items: center; gap: 6px; padding: 0.6rem; border: 1px solid #d1d5db; border-radius: 6px; cursor: pointer; font-size: 0.82rem;">
              <input type="radio" name="paymethod" value="cod" />
              <span>COD (Demo)</span>
            </label>
          </div>

          <div style="background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 8px; padding: 0.85rem; margin-bottom: 1rem; font-size: 0.82rem;">
            <div style="display: flex; justify-content: space-between; margin-bottom: 4px; color: #52525b;"><span>Items (${count})</span><span>₹${total}</span></div>
            ${couponApplied ? `<div style="display: flex; justify-content: space-between; margin-bottom: 4px; color: #059669;"><span>FIRST5 Discount</span><span>−₹${discountAmt}</span></div>` : ''}
            <div style="display: flex; justify-content: space-between; margin-bottom: 6px; color: #52525b;"><span>Shipping</span><span>${shippingFee === 0 ? 'FREE' : `₹${shippingFee}`}</span></div>
            <div style="border-top: 1px dashed #d4d4d8; padding-top: 6px; display: flex; justify-content: space-between; font-size: 0.95rem; font-weight: 700; color: #111111;">
              <span>Demo Total</span>
              <span>₹${finalTotal}</span>
            </div>
          </div>

          <button type="button" id="placeOrderFinalBtn" style="width: 100%; background: #111111; color: white; border: none; padding: 0.85rem; border-radius: 9999px; font-weight: 700; font-size: 0.92rem; cursor: pointer;">
            Simulate Demo Order • ₹${finalTotal}
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(modal);

    modal.addEventListener('click', (e) => {
      if (e.target === modal || e.target.id === 'closeCheckoutModal') modal.remove();
    });

    modal.querySelector('#placeOrderFinalBtn').addEventListener('click', () => {
      modal.remove();
      state.cart = {};
      state.couponCode = '';
      localStorage.removeItem('shills_coupon');
      saveCart();

      const successModal = document.createElement('div');
      successModal.className = 'zepto-modal-overlay';
      successModal.innerHTML = `
        <div class="zepto-modal-card" style="text-align: center; padding: 2.25rem 1.5rem;">
          <div style="font-size: 3rem; margin-bottom: 0.75rem;">✓</div>
          <h2 style="font-size: 1.3rem; font-weight: 700; color: #111827; margin: 0 0 0.5rem 0;">Demo Order Simulated!</h2>
          <p style="font-size: 0.88rem; color: #4b5563; margin: 0 0 1.5rem 0;">No real payment was charged and no order was placed. Thank you for testing the Shills Professional concept redesign.</p>
          <button type="button" id="successOkBtn" style="background: #111111; color: white; border: none; padding: 0.75rem 2rem; border-radius: 9999px; font-weight: 600; cursor: pointer;">Done</button>
        </div>
      `;
      document.body.appendChild(successModal);
      successModal.querySelector('#successOkBtn').addEventListener('click', () => successModal.remove());
    });
  }

  function updateCartUI() {
    const count = getCartCount();
    const badgeWrap = document.getElementById('headerCartBadgeWrap');
    const badgeNum = document.querySelector('[data-testid="cart-items-number"]');
    const tooltip = document.getElementById('_R_1ttbsnnl3etb_');
    if (badgeNum) badgeNum.textContent = String(count);
    if (badgeWrap) badgeWrap.style.display = count > 0 ? '' : 'none';
    if (tooltip) {
      const textNode = tooltip.firstChild;
      const msg = count === 0 ? 'Your cart is empty.' : `You have ${count} ${count === 1 ? 'item' : 'items'} in your cart.`;
      if (textNode && textNode.nodeType === 3) {
        textNode.nodeValue = msg;
      } else {
        tooltip.textContent = msg;
      }
    }
  }

  function updateLocationUI() {
    const locBtn = Array.from(document.querySelectorAll('header button')).find(
      b => b.textContent.includes('Select Location') || b.classList.contains('__4y7HY')
    );
    if (locBtn) {
      const span = locBtn.querySelector('span') || locBtn.querySelector('h3') || locBtn;
      if (span) span.textContent = state.location.split(',')[0];
    }
  }

  function updateUserUI() {
    const loginBtn = Array.from(document.querySelectorAll('header button')).find(
      b => b.textContent.trim().toLowerCase() === 'login' || b.dataset.zeptoLogin === '1'
    );
    if (loginBtn) {
      loginBtn.dataset.zeptoLogin = '1';
      if (state.user) {
        loginBtn.innerHTML = `<span style="font-weight:700;font-size:13px;">👤 ${esc(state.user.phone.slice(-4))}</span>`;
      }
    }
  }

  function bindGlobalEvents() {
    document.addEventListener('click', (e) => {
      const cardSwatch = e.target.closest('.shills-card-swatch-dot[data-card-swatch-idx]');
      if (cardSwatch) {
        e.preventDefault();
        e.stopPropagation();
        const card = cardSwatch.closest('.zp-card');
        if (!card) return;
        const idx = parseInt(cardSwatch.dataset.cardSwatchIdx, 10);
        const prod = findProductByUrl(card.dataset.prodUrl);
        if (prod && prod.variants && prod.variants[idx]) {
          prod._activeVariant = prod.variants[idx];
        }
        card.querySelectorAll('.shills-card-swatch-dot').forEach(d => d.classList.remove('active'));
        cardSwatch.classList.add('active');
        const imgEl = card.querySelector('.zp-card-main-img');
        if (imgEl && cardSwatch.dataset.swatchImg) imgEl.src = cardSwatch.dataset.swatchImg;
        const lblEl = card.querySelector('.zp-card-var-label');
        if (lblEl && cardSwatch.dataset.swatchLabel) lblEl.textContent = cardSwatch.dataset.swatchLabel;
        const priceEl = card.querySelector('.zp-card-price-val');
        if (priceEl && cardSwatch.dataset.swatchPrice) priceEl.textContent = `₹${cardSwatch.dataset.swatchPrice}`;
        return;
      }

      const gelTab = e.target.closest('.shills-home-tab[data-gel-tab]');
      if (gelTab) {
        e.preventDefault();
        const tabKey = gelTab.dataset.gelTab;
        document.querySelectorAll('.shills-home-tab').forEach(t => t.classList.remove('active'));
        gelTab.classList.add('active');
        const grid = document.getElementById('homeGelGrid');
        if (grid) {
          const allGel = state.products.filter(p => p.section === 'Gel Polish');
          let filtered = allGel;
          if (tabKey === 'solid') filtered = allGel.filter(p => /soak off|color gel|pastel|neon/i.test(p.name));
          else if (tabKey !== 'all') filtered = allGel.filter(p => `${p.name} ${p.desc}`.toLowerCase().includes(tabKey));
          if (filtered.length === 0) filtered = allGel;
          grid.innerHTML = filtered.slice(0, 6).map(renderProductCard).join('');
        }
        return;
      }

      const addBtn = e.target.closest('.zp-add-btn[data-add-url]');
      if (addBtn) {
        e.preventDefault();
        e.stopPropagation();
        const url = addBtn.dataset.addUrl;
        const prod = findProductByUrl(url);
        const activeVar = prod ? prod._activeVariant : null;
        addToCart(prod, 1, activeVar);
        showToast(`Added ${prod ? prod.name.slice(0, 26) : 'item'} to cart`);
        syncInlineCartButtons(url);
        return;
      }

      const incBtn = e.target.closest('.zp-qty-inc[data-url]');
      if (incBtn) {
        e.preventDefault();
        e.stopPropagation();
        const url = incBtn.dataset.url;
        const prod = findProductByUrl(url);
        addToCart(prod, 1);
        syncInlineCartButtons(url);
        return;
      }

      const decBtn = e.target.closest('.zp-qty-dec[data-url]');
      if (decBtn) {
        e.preventDefault();
        e.stopPropagation();
        const url = decBtn.dataset.url;
        const prod = findProductByUrl(url);
        addToCart(prod, -1);
        syncInlineCartButtons(url);
        return;
      }

      const spaCard = e.target.closest('.zp-card[data-prod-url]');
      if (spaCard) {
        e.preventDefault();
        navigateTo(spaCard.dataset.prodUrl);
        return;
      }

      const spaNav = e.target.closest('[data-spa-nav]');
      if (spaNav) {
        e.preventDefault();
        navigateTo(spaNav.dataset.spaNav);
        return;
      }

      const headerBtn = e.target.closest('header button');
      if (headerBtn) {
        const txt = headerBtn.textContent.toLowerCase();
        if (txt.includes('cart')) {
          e.preventDefault();
          openCartDrawer();
        } else if (txt.includes('login') || headerBtn.dataset.zeptoLogin === '1') {
          e.preventDefault();
          openLoginModal();
        } else if (txt.includes('select location') || headerBtn.classList.contains('__4y7HY') || headerBtn.closest('.a0Ppr')) {
          e.preventDefault();
          openLocationModal();
        }
        return;
      }

      const menuTab = e.target.closest('button.__8pvtm');
      if (menuTab) {
        e.preventDefault();
        const href = menuTab.dataset.tabHref || '/';
        navigateTo(href);
        return;
      }

      const anchor = e.target.closest('a[href]');
      if (anchor) {
        const href = anchor.getAttribute('href');
        if (!href || href.startsWith('#')) return;
        if (href.startsWith('http') && !href.includes('zepto.com') && !href.includes('shillsprofessional.com')) return;
        e.preventDefault();
        navigateTo(href);
      }
    });

    window.addEventListener('popstate', handleRoute);
  }

  function initPredictiveSearch() {
    const searchSlot = document.querySelector('.TCkxs');
    if (!searchSlot) return;
    searchSlot.innerHTML = `
      <div class="shills-search-wrap" id="headerSearchWrap">
        <svg fill="none" height="16" viewBox="0 0 15 15" width="16" style="flex-shrink:0; color:#52525b;">
          <path clip-rule="evenodd" d="M2 6.5C2 4.01472 4.01472 2 6.5 2C8.98528 2 11 4.01472 11 6.5C11 8.98528 8.98528 11 6.5 11C4.01472 11 2 8.98528 2 6.5ZM6.5 1C3.46243 1 1 3.46243 1 6.5C1 9.53757 3.46243 12 6.5 12C9.53757 12 12 9.53757 12 6.5C12 3.46243 9.53757 1 6.5 1ZM11.2669 10.4068C11.0773 10.206 10.7609 10.1969 10.5601 10.3864C10.3593 10.576 10.3502 10.8924 10.5397 11.0932L13.1368 13.8442C13.3264 14.045 13.6428 14.0541 13.8436 13.8646C14.0444 13.675 14.0535 13.3585 13.864 13.1577L11.2669 10.4068Z" fill="currentColor" fill-rule="evenodd"></path>
        </svg>
        <input type="search" id="headerSearchInput" class="shills-search-input" placeholder="Search gel polish, shades, lamps..." autocomplete="off" aria-label="Search for products" />
        <div id="headerSearchDropdown" class="shills-search-dropdown"></div>
      </div>
    `;

    const input = document.getElementById('headerSearchInput');
    const dropdown = document.getElementById('headerSearchDropdown');
    if (!input || !dropdown) return;

    function renderDropdown(q) {
      const term = (q || '').trim().toLowerCase();
      if (term.length < 2) {
        dropdown.classList.remove('open');
        dropdown.innerHTML = '';
        return;
      }
      const matches = matchProducts(q).slice(0, 6);

      if (matches.length === 0) {
        dropdown.innerHTML = `<div style="padding: 14px; text-align: center; font-size: 0.8rem; color: #71717a;">No products found for "${esc(q)}"</div>`;
      } else {
        dropdown.innerHTML = matches.map(p => `
          <div class="shills-search-item" data-search-url="${esc(p.url)}">
            <img src="${esc(p.image)}" alt="${esc(p.name)}" />
            <div style="flex:1; min-width:0;">
              <div style="font-size: 0.8rem; font-weight: 600; color: #111111; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${esc(p.name)}</div>
              <div style="font-size: 0.72rem; color: #71717a;">${esc(p.section)}${p.variants && p.variants.length > 1 ? ` • ${p.variants.length} Shades` : ''}</div>
            </div>
            <div style="font-size: 0.82rem; font-weight: 700; color: #111111; flex-shrink:0;">₹${p.price}</div>
          </div>
        `).join('') + `<button type="button" class="shills-search-footer-btn" id="searchViewAllBtn">View all results for "${esc(q)}" →</button>`;
      }
      dropdown.classList.add('open');

      dropdown.querySelectorAll('.shills-search-item').forEach(el => {
        el.addEventListener('click', () => {
          dropdown.classList.remove('open');
          navigateTo(el.dataset.searchUrl);
        });
      });
      const allBtn = document.getElementById('searchViewAllBtn');
      if (allBtn) {
        allBtn.addEventListener('click', () => {
          dropdown.classList.remove('open');
          navigateTo(`/search?query=${encodeURIComponent(q.trim())}`);
        });
      }
    }

    input.addEventListener('input', () => renderDropdown(input.value));
    input.addEventListener('focus', () => { if (input.value.trim().length >= 2) renderDropdown(input.value); });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        dropdown.classList.remove('open');
        navigateTo(`/search?query=${encodeURIComponent(input.value.trim())}`);
      } else if (e.key === 'Escape') {
        dropdown.classList.remove('open');
      }
    });
    document.addEventListener('click', (e) => {
      if (!searchSlot.contains(e.target)) dropdown.classList.remove('open');
    });
  }

  window.addEventListener('DOMContentLoaded', async () => {
    ensureContainers();
    await loadCatalog();
    updateLocationUI();
    updateUserUI();
    updateCartUI();
    initPredictiveSearch();
    bindGlobalEvents();
    initMegaMenu();
    handleRoute();
  });
})();
