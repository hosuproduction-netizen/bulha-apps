/* =========================================================
   플러그인 페이지 스크립트 (EditBox 에딧박스)
   1) 카드 정보 정리  2) 카테고리 탭  3) 마우스 올리면 영상 재생
   4) 상품 상세 화면 정리 (/plugins/detail.html)
   ========================================================= */
(function () {
  // 카드에 보여줄 항목 (카페24 '상품 정보 표시 설정'의 항목 이름 기준, 띄어쓰기는 무시)
  var PRICE_TITLES = ['할인판매가', '판매가'];
  // 제작자: 카페24 '제조사'를 제작자로 써요. 기본값 '자체제작'은 회사 이름으로 보여줘요
  var MAKER_NAMES = { '자체제작': '블하티비', '하이픽셀플러스': '블하티비' };
  var DEFAULT_MAKER = '블하티비'; // 제조사를 못 찾으면 이 이름으로 보여줘요

  // 카테고리 탭: 상품 요약설명에 이 단어가 들어 있으면 그 카테고리로 봐요
  // 예) 요약설명을 "플러그인 · macOS" 처럼 쓰면 '플러그인' 탭에 나와요
  // 새 디자인: 카드 아래 줄의 다빈치 리졸브 버전 표시
  function renderEdition(el, text) {
    el.innerHTML = '';
    text = String(text || '').trim();
    el.classList.toggle('is-empty', !text);
    if (!text) return;
    var badge = document.createElement('span');
    badge.className = 'pp-edition ' + (/studio|스튜디오/i.test(text) && !/무료/.test(text) ? 'is-studio' : 'is-free');
    badge.textContent = text;
    el.appendChild(badge);
  }

  var APP_NAMES = { resolve: 'DaVinci Resolve' };
  // 플러그인 페이지 주소: 지금 주소에서 /plugins 까지를 찾아 붙여요.
  // (/plugins 처럼 끝에 / 가 없는 주소나 미리보기 /skin-skin5/plugins/ 에서도 같은 폴더로 가도록)
  function pluginsPath(file) {
    var m = location.pathname.match(/^(.*?\/plugins)(\/|$)/);
    return (m ? m[1] : '/plugins') + '/' + file;
  }
  function isV2() { return !!document.querySelector('.plugin-page.pp-v2'); }

  var FILTERS = {
    plugin: ['플러그인'],
    app: ['앱'],
    template: ['템플릿', '매크로', 'drfx'],
    device: ['장비']
  };

  function textOf(el) { return el ? el.textContent.replace(/\s+/g, ' ').trim() : ''; }

  // '알림·소리·슬랙'처럼 붙어 있는 가운뎃점은 점 뒤에서 줄이 바뀌게 해요 (줄 맨 앞에 '·'가 오지 않게)
  var SOFT_DOT = /(\S)·(?=\S)/g;
  function softDots(text) { return String(text || '').replace(SOFT_DOT, '$1\u2060·\u200B'); } // 점 앞은 붙이고(U+2060) 점 뒤에서 끊어요(U+200B)
  function softDotsIn(root) {
    if (!root || !document.createTreeWalker) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null, false);
    var node, list = [];
    while ((node = walker.nextNode())) {
      var tag = node.parentNode && node.parentNode.nodeName;
      if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEXTAREA') continue;
      if (node.nodeValue.indexOf('·') !== -1) list.push(node);
    }
    list.forEach(function (n) { n.nodeValue = softDots(n.nodeValue); });
  }

  // 영상 파일 위치. 카페24 FTP는 mp4를 받지 않아서 깃허브(bulha-apps/media)에 두고 깃허브 Pages로 불러와요.
  // (올린 뒤 10분 안에 반영돼요) 저장소를 옮기면 이 한 줄만 바꾸면 돼요.
  var MEDIA_BASE = 'https://hosuproduction-netizen.github.io/bulha-apps/media';
  var OLD_MEDIA_BASE = /^https?:\/\/cdn\.jsdelivr\.net\/gh\/hosuproduction-netizen\/bulha-apps@[^/]+\/media/i;
  // 예전에 써 둔 '/web/upload/preview/…mp4', '/web/upload/plugin/…mp4' 주소도 자동으로 바꿔 불러요
  // 영상을 바꿔 올려도 예전 파일이 브라우저에 남아 보이지 않게, media/version.txt 의 값을 주소 끝에 붙여요
  // (영상을 올릴 때 version.txt 도 함께 바꾸면 바로 새 파일을 불러와요)
  var MEDIA_VER = '';
  function withVer(url) {
    if (!MEDIA_VER || url.indexOf(MEDIA_BASE) !== 0 || /[?&]v=/.test(url)) return url;
    return url + (url.indexOf('?') < 0 ? '?' : '&') + 'v=' + encodeURIComponent(MEDIA_VER);
  }
  function loadMediaVersion(done) {
    var finished = false;
    function finish() { if (!finished) { finished = true; done(); } }
    try {
      var x = new XMLHttpRequest();
      x.open('GET', MEDIA_BASE + '/version.txt?t=' + Date.now(), true);
      x.timeout = 1500;
      x.onload = function () { if (x.status >= 200 && x.status < 300) MEDIA_VER = String(x.responseText || '').trim().slice(0, 40); finish(); };
      x.onerror = x.ontimeout = finish;
      x.send();
    } catch (e) { finish(); }
    setTimeout(finish, 1800);
  }
  function mediaUrl(path) {
    path = String(path || '');
    // 카페24가 상세설명 안의 주소를 '//ecimg.cafe24img.com/…/web/upload/…' 로 바꿔 놓아도 알아봐요
    if (path.indexOf(MEDIA_BASE) === 0) return withVer(path);
    if (OLD_MEDIA_BASE.test(path)) return withVer(path.replace(OLD_MEDIA_BASE, MEDIA_BASE)); // 예전 jsDelivr 주소
    var m = path.match(/\/web\/upload(\/(?:preview|plugin)\/[^?#]+\.mp4)(?:[?#].*)?$/i);
    return m ? withVer(MEDIA_BASE + m[1]) : path;
  }
  // 카페24 대표 이미지가 비어 있을 때 나오는 카메라 아이콘
  var NO_IMAGE = /img_product_|noimage|no_image/i;
  function isNoImage(src) { return !src || NO_IMAGE.test(src); }
  // 영상과 같은 이름의 .jpg(대표 장면)가 있으면 불러와서 done(주소)을 불러요
  function loadPoster(mp4Url, done) {
    var url = String(mp4Url || '').replace(/\.mp4(\?.*)?$/i, '.jpg$1');
    if (!/\.jpg(\?.*)?$/i.test(url)) return;
    var im = new Image();
    im.onload = function () { done(url); };
    im.src = url;
  }
  function fixMediaIn(root) {
    Array.prototype.forEach.call((root || document).querySelectorAll('video[src], source[src]'), function (el) {
      var src = el.getAttribute('src'), next = mediaUrl(src);
      if (next !== src) {
        el.setAttribute('src', next);
        var v = el.tagName === 'SOURCE' ? el.parentNode : el;
        if (v && v.load) { v.load(); if (v.autoplay && v.play) { var p = v.play(); if (p && p.catch) p.catch(function () {}); } }
      }
    });
  }

  // 카페24는 '상품 간략설명'을 상세 화면의 <meta name="description"> 에도 넣어요.
  // 정보 표에 간략설명 줄이 안 나올 때(상품 정보 표시 설정이 꺼져 있을 때) 여기서 읽어요.
  // 쇼핑몰 기본 설명(간략설명이 빈 상품)은 건너뛰어요.
  var SHOP_META_HINT = /국내 공식 수입총판사|Blackmagicdesign \|/;
  function metaLead(doc) {
    var m = doc && doc.querySelector('meta[name="description"]');
    var text = m ? (m.getAttribute('content') || '').trim() : '';
    if (!text || SHOP_META_HINT.test(text)) return '';
    return text;
  }

  function formatWon(n) { return Number(n).toLocaleString('ko-KR') + '원'; }

  function tidySpec(card) {
    var items = card.querySelectorAll('.pp-spec > li');
    var info = { summary: '', lead: '', price: '', maker: '' };
    Array.prototype.forEach.call(items, function (li) {
      var titleEl = li.querySelector('.title');
      var title = textOf(titleEl).replace(/[:\s]/g, '');
      var value = textOf(li).replace(textOf(titleEl), '').replace(/^[:\s]+/, '').trim();
      if (!info.summary && /요약/.test(title)) info.summary = value;
      else if (!info.lead && /간략/.test(title)) info.lead = value;
      else if (!info.price && PRICE_TITLES.indexOf(title) !== -1) info.price = value;
      else if (!info.maker && title === '제조사') info.maker = value;
      li.classList.add('pp-hide');
    });
    if (!info.price) {
      var raw = (card.getAttribute('data-pp-raw-price') || '').replace(/[^0-9.]/g, '');
      if (raw !== '' && !isNaN(Number(raw))) info.price = Number(raw) === 0 ? '무료' : formatWon(raw);
    }
    applyCardInfo(card, info);

    // 카페24가 카드에 요약설명이나 한 줄 소개를 안 내보낸 경우(상품 정보 표시 설정에 항목이 없을 때):
    // 그 상품의 상세 화면에서 읽어 와 채워요
    if (!info.summary || !info.lead) fillFromDetail(card, info);
  }

  function applyCardInfo(card, info) {
    var summary = info.summary || '', price = info.price || '', maker = info.maker || '', lead = info.lead || '';
    // 요약설명 끝의 '· 무료'(가격 표시용)만 떼어 내요. '리졸브 무료 버전 지원'의 '무료'는 그대로 둬요
    var FREE_TOKEN = /(^|\s*[·|,]\s*)무료\s*(?=[·|,]|$)/g;
    if (FREE_TOKEN.test(summary)) {
      if (!price) price = '무료';
      summary = summary.replace(FREE_TOKEN, '').replace(/^\s*·\s*|\s*·\s*$/g, '').trim();
    }
    if (/^0\s*원$/.test(price)) price = '무료';
    maker = MAKER_NAMES[maker] || maker || DEFAULT_MAKER;

    var body = card.querySelector('.pp-body');
    var name = card.querySelector('.pp-name');
    if (!body || !name) return;
    var makerEl = body.querySelector('.pp-maker');
    if (maker && !makerEl) {
      makerEl = document.createElement('p');
      makerEl.className = 'pp-maker';
      name.parentNode.insertBefore(makerEl, name.nextSibling);
    }
    if (makerEl) makerEl.textContent = maker;
    // 한 줄 소개 (카페24 '상품 간략설명')
    var leadEl = body.querySelector('.pp-line');
    if (lead && !leadEl) {
      leadEl = document.createElement('p');
      leadEl.className = 'pp-line';
      var after = makerEl || name;
      after.parentNode.insertBefore(leadEl, after.nextSibling);
    }
    if (leadEl) leadEl.textContent = softDots(lead);
    var meta = body.querySelector('.pp-meta');
    if (!meta) {
      meta = document.createElement('div');
      meta.className = 'pp-meta';
      meta.innerHTML = '<span class="pp-tags"></span><span class="pp-cost"></span>';
      body.appendChild(meta);
    }
    var tagsText = summary;
    if (isV2()) {
      // 새 디자인: '플러그인 · macOS · Windows' → 위쪽에 유형(플러그인), 아래쪽에 운영체제만
      var parts = summary.split(/\s*·\s*/).filter(Boolean);
      var kind = '';
      if (parts.length && /^(플러그인|앱|템플릿|매크로|프리셋|파워그레이드|LUT|장비)/.test(parts[0])) kind = parts.shift();
      // 아래 줄에는 다빈치 리졸브 버전만 보여 줘요 (운영체제는 상세 페이지에서)
      tagsText = parts.filter(function (t) { return /스튜디오|studio|무료\s*버전/i.test(t); }).join(' · ');
      var kindEl = body.querySelector('.pp-kind');
      if (!kindEl) {
        kindEl = document.createElement('p');
        kindEl.className = 'pp-kind';
        name.parentNode.insertBefore(kindEl, name);
      }
      kindEl.innerHTML = '';
      if (kind) { var k = document.createElement('span'); k.textContent = kind; kindEl.appendChild(k); }
      if (maker) { var m = document.createElement('span'); m.className = 'pp-kind__maker'; m.textContent = maker; kindEl.appendChild(m); }
    }
    var tagsEl = card.querySelector('.pp-tags');
    if (isV2()) {
      renderEdition(tagsEl, tagsText);
      var thumb = card.querySelector('.pp-thumb');
      if (thumb) {
        // 이미지 오른쪽 아래: 쓰는 프로그램 로고 (지금은 다빈치 리졸브만, 나중에 프리미어 등을 여기에 더해요)
        var app = /프리미어|premiere/i.test(summary + ' ' + textOf(name)) ? '' : 'resolve';
        var appEl = thumb.querySelector('.pp-app');
        if (app && !appEl) {
          appEl = document.createElement('img');
          appEl.className = 'pp-app pp-app--' + app;
          appEl.src = withVer(MEDIA_BASE + '/icons/' + app + '.png');
          appEl.alt = APP_NAMES[app] || '';
          appEl.title = APP_NAMES[app] || '';
          appEl.width = 32; appEl.height = 32;
          thumb.appendChild(appEl);
        }
        if (tagsEl.parentNode !== thumb) thumb.appendChild(tagsEl);
      }
      // 아래 줄 왼쪽: 만든 사람 (나중에 판매자 페이지로 연결)
      var by = meta.querySelector('.pp-by');
      if (!by) { by = document.createElement('span'); by.className = 'pp-by'; meta.insertBefore(by, meta.firstChild); }
      by.innerHTML = '';
      if (maker) {
        var av = document.createElement('i'); av.setAttribute('aria-hidden', 'true'); av.textContent = maker.charAt(0);
        by.appendChild(av); by.appendChild(document.createTextNode(maker));
      }
      card.setAttribute('data-pp-search', [textOf(name), summary, lead, maker].join(' ').toLowerCase());
    }
    else tagsEl.textContent = tagsText;
    var cost = meta.querySelector('.pp-cost');
    cost.textContent = price;
    cost.classList.toggle('is-free', price === '무료');
    card.setAttribute('data-pp-summary', summary);
    card.setAttribute('data-pp-price', price);
    card.setAttribute('data-pp-maker', maker);
    if (isV2()) creators.linkCard(card);
  }

  var CACHE_KEY = 'pp-card-info-v3';
  function readCache() { try { return JSON.parse(sessionStorage.getItem(CACHE_KEY) || '{}'); } catch (e) { return {}; } }
  function writeCache(c) { try { sessionStorage.setItem(CACHE_KEY, JSON.stringify(c)); } catch (e) {} }

  function fillFromDetail(card, known) {
    known = known || {};
    function merge(found) {
      return {
        summary: known.summary || found.summary || '',
        lead: known.lead || found.lead || '',
        price: known.price || found.price || '',
        maker: known.maker || found.maker || ''
      };
    }
    var link = card.querySelector('.pp-card__link');
    var href = link ? link.getAttribute('href') : '';
    var no = (href.match(/product_no=(\d+)/) || [])[1];
    if (!no) return;
    var cache = readCache();
    if (cache[no]) { applyCardInfo(card, merge(cache[no])); refreshFilter(); return; }

    var req = new XMLHttpRequest();
    req.open('GET', href, true);
    req.onload = function () {
      if (req.status < 200 || req.status >= 300) return;
      var doc = new DOMParser().parseFromString(req.responseText, 'text/html');
      var info = { summary: '', lead: '', price: '', maker: '' };
      Array.prototype.forEach.call(doc.querySelectorAll('.xans-product-detaildesign tr'), function (tr) {
        var title = textOf(tr.querySelector('th')).replace(/[:\s]/g, '');
        var value = textOf(tr.querySelector('td'));
        if (!info.summary && /요약/.test(title)) info.summary = value;
        else if (!info.lead && /간략/.test(title)) info.lead = value;
        else if (!info.price && PRICE_TITLES.indexOf(title) !== -1) info.price = value;
        else if (!info.maker && title === '제조사') info.maker = value;
      });
      if (!info.lead) info.lead = metaLead(doc);
      var pi = doc.querySelector('#ec-product-price-info');
      if (!info.price && pi) {
        var rawPrice = (pi.getAttribute('ec-data-price') || '').replace(/[^0-9.]/g, '');
        if (rawPrice !== '') info.price = Number(rawPrice) === 0 ? '무료' : formatWon(rawPrice);
      }
      var c = readCache(); c[no] = info; writeCache(c);
      applyCardInfo(card, merge(info));
      refreshFilter();
    };
    req.send();
  }

  var currentFilter = 'all', currentQuery = '', currentMaker = null, currentTheme = null;
  function cardNo(card) {
    var link = card.querySelector('.pp-card__link');
    return ((link ? link.getAttribute('href') : '').match(/product_no=(\d+)/) || [])[1] || '';
  }
  function refreshFilter() {
    if (document.querySelector('.plugin-page .pp-tabs')) applyFilter(currentFilter);
  }

  function matches(card, filter) {
    if (currentMaker && !creators.owns(currentMaker, card.getAttribute('data-pp-maker') || '')) return false;
    if (currentTheme && currentTheme.indexOf(cardNo(card)) === -1) return false;
    if (currentQuery) {
      var hay = card.getAttribute('data-pp-search') || textOf(card).toLowerCase();
      var words = currentQuery.split(/\s+/);
      for (var w = 0; w < words.length; w++) if (words[w] && hay.indexOf(words[w]) === -1) return false;
    }
    if (filter === 'all') return true;
    if (filter === 'free') {
      var price = card.getAttribute('data-pp-price') || '';
      return /무료/.test(price) || /(^|[^0-9,])0\s*원/.test(price);
    }
    var kinds = FILTERS[filter] || [];
    var summary = card.getAttribute('data-pp-summary') || '';
    for (var i = 0; i < kinds.length; i++) {
      if (summary.indexOf(kinds[i]) !== -1) return true;
    }
    return false;
  }

  function applyFilter(filter) {
    currentFilter = filter;
    var cards = document.querySelectorAll('.plugin-page .pp-card');
    var shown = 0;
    Array.prototype.forEach.call(cards, function (card) {
      var ok = matches(card, filter);
      card.classList.toggle('pp-filtered', !ok);
      if (ok) shown++;
    });
    Array.prototype.forEach.call(document.querySelectorAll('.plugin-page .pp-tab'), function (tab) {
      var on = tab.getAttribute('data-pp-filter') === filter;
      tab.classList.toggle('is-active', on);
      tab.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var empty = document.querySelector('.plugin-page .pp-empty');
    if (empty) {
      empty.hidden = shown !== 0;
      empty.textContent = currentQuery ? '찾는 상품이 없습니다. 다른 말로 찾아보세요.'
        : ((currentMaker || currentTheme) && currentFilter === 'all') ? '준비 중인 상품이 곧 올라옵니다.' : '이 분류에는 아직 상품이 없습니다.';
    }
    Array.prototype.forEach.call(document.querySelectorAll('.ck-nav [data-pp-filter]'), function (a) {
      if (a.getAttribute('data-pp-filter') === filter) a.setAttribute('aria-current', 'true');
      else a.removeAttribute('aria-current');
    });
    var count = document.querySelector('[data-ck-count]');
    if (count) count.textContent = shown ? (currentQuery ? '검색 결과 ' : '') + shown + '개' : '';
  }

  function setupVideo(card, reduceMotion) {
    var video = card.querySelector('.pp-video');
    if (!video || !video.getAttribute('data-src')) return;
    video.setAttribute('data-src', mediaUrl(video.getAttribute('data-src')));

    // 대표 이미지가 비어 있으면 영상의 대표 장면 사진으로 채워요
    var thumb = card.querySelector('.pp-thumb img');
    loadPoster(video.getAttribute('data-src'), function (url) {
      video.setAttribute('poster', url);
      if (thumb && isNoImage(thumb.getAttribute('src'))) {
        thumb.setAttribute('src', url);
        card.classList.add('has-poster');
      }
    });

    // 영상 파일이 있는지 먼저 확인하고, 있으면 재생 버튼을 보여줘요
    var probe = new XMLHttpRequest();
    probe.open('HEAD', video.getAttribute('data-src'), true);
    probe.onload = function () {
      if (probe.status >= 200 && probe.status < 300) {
        card.classList.add('has-video');
      } else if (video.parentNode) {
        video.parentNode.removeChild(video);
      }
      heroFeature.done();
    };
    probe.onerror = function () { if (video.parentNode) video.parentNode.removeChild(video); heroFeature.done(); };
    heroFeature.wait();
    probe.send();

    if (reduceMotion) return;

    function play() {
      if (!card.classList.contains('has-video') || !video.parentNode) return;
      if (!video.getAttribute('src')) video.setAttribute('src', video.getAttribute('data-src'));
      card.classList.add('is-playing');
      var p = video.play();
      if (p && p.catch) p.catch(function () { card.classList.remove('is-playing'); });
    }
    function stop() {
      card.classList.remove('is-playing');
      video.pause();
      try { video.currentTime = 0; } catch (e) {}
    }

    // 휴대폰·태블릿(마우스가 없는 화면): 화면 가운데에 가장 많이 보이는 카드 하나만 자동 재생
    if (touchAutoplay.enabled) {
      touchAutoplay.add(card, play, stop);
      probe.addEventListener('load', function () { touchAutoplay.update(); });
      return;
    }

    // PC: 마우스를 올리면 재생
    card.addEventListener('mouseenter', play);
    card.addEventListener('mouseleave', stop);
  }

  // 새 디자인: 카드 정보가 다 모이면(영상 확인이 끝나면) 첫 화면 모자이크, 무료 모음, 상황별 모음을 채워요
  // 상품 정보는 모두 '전체 상품' 카드에서 읽어 와요 (페이지에 직접 적지 않아요)
  var heroFeature = (function () {
    var pending = 0, built = false, timer = 0;
    function build() {
      if (built || !isV2()) return;
      built = true;
      var cards = Array.prototype.slice.call(document.querySelectorAll('.plugin-page .pp-grid .pp-card'));
      var infos = cards.map(cardInfo);
      buildMosaic(infos);
      buildFree(infos);
      buildCollections(infos);
      loadDownloads(cards);
      makerFeature.ready();
      themes.cardsReady();
    }
    return {
      wait: function () { pending++; if (!timer) timer = setTimeout(build, 3000); },
      done: function () { pending--; if (pending <= 0) setTimeout(build, 300); },
      show: build
    };
  })();

  function cardInfo(card) {
    var link = card.querySelector('.pp-card__link');
    var href = link ? link.getAttribute('href') : '#products';
    var no = (href.match(/product_no=(\d+)/) || [])[1] || '';
    var imgEl = card.querySelector('.pp-thumb img');
    var src = imgEl ? imgEl.getAttribute('src') : '';
    var video = card.querySelector('.pp-video');
    var hasVideo = card.classList.contains('has-video') && video;
    var vsrc = hasVideo ? video.getAttribute('data-src') : '';
    var image = '';
    if (src && !isNoImage(src)) image = src;
    else if (hasVideo) image = vsrc.replace(/\.mp4(\?.*)?$/i, '.jpg$1');
    var kindEl = card.querySelector('.pp-kind span:not(.pp-kind__maker)');
    var makerEl = card.querySelector('.pp-kind__maker');
    var edEl = card.querySelector('.pp-edition');
    return {
      card: card, no: no, href: href,
      name: textOf(card.querySelector('.pp-name')),
      kind: textOf(kindEl), maker: textOf(makerEl),
      edition: textOf(edEl), editionClass: edEl ? edEl.className : '',
      price: card.getAttribute('data-pp-price') || '',
      image: image, video: vsrc
    };
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function thumbOf(info, big) {
    var box = el('span', 'ck-thumb');
    if (big && info.video && !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) {
      var v = document.createElement('video');
      v.muted = true; v.loop = true; v.playsInline = true; v.autoplay = true;
      v.setAttribute('muted', ''); v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true');
      if (info.image) v.setAttribute('poster', bigImageUrl(info.image));
      v.src = info.video;
      box.appendChild(v);
      var p = v.play(); if (p && p.catch) p.catch(function () {});
    } else if (info.image) {
      var img = document.createElement('img');
      img.src = big ? bigImageUrl(info.image) : info.image;
      img.alt = ''; img.loading = 'lazy';
      box.appendChild(img);
    } else {
      box.classList.add('is-empty');
      box.appendChild(el('span', 'ck-thumb__ph', info.name));
    }
    return box;
  }
  function editionBadge(info) {
    if (!info.edition) return null;
    var b = el('span', info.editionClass || 'pp-edition', info.edition);
    return b;
  }

  function buildMosaic(infos) {
    var box = document.querySelector('[data-ck-mosaic]');
    if (!box) return;
    var withMedia = infos.filter(function (i) { return i.image; });
    withMedia.sort(function (a, b) { return (b.video ? 1 : 0) - (a.video ? 1 : 0); });
    var pick = withMedia.slice(0, 3);
    if (!pick.length) { box.hidden = true; return; }
    pick.forEach(function (info, n) {
      var a = el('a', 'ck-mosaic__tile ck-mosaic__tile--' + (n + 1));
      a.href = info.href;
      a.appendChild(thumbOf(info, n === 0));
      var cap = el('span', 'ck-mosaic__cap');
      cap.appendChild(el('strong', null, info.name));
      if (info.maker) cap.appendChild(el('span', null, info.maker));
      a.appendChild(cap);
      box.appendChild(a);
    });
    box.classList.add('is-ready', 'has-' + pick.length);
  }

  function buildFree(infos) {
    var sec = document.querySelector('[data-ck-free]');
    if (!sec) return;
    var list = sec.querySelector('.ck-free__list');
    var free = infos.filter(function (i) { return /무료/.test(i.price); });
    if (!free.length) return;
    free.forEach(function (info) {
      var li = el('li', 'ck-free__item');
      var a = el('a'); a.href = info.href;
      a.appendChild(thumbOf(info, false));
      if (info.kind) a.appendChild(el('span', 'ck-free__kind', info.kind));
      a.appendChild(el('strong', 'ck-free__name', info.name));
      var badge = editionBadge(info); if (badge) a.appendChild(badge);
      li.appendChild(a);
      list.appendChild(li);
    });
    sec.hidden = false;
  }

  function buildCollections(infos) {
    var byNo = {};
    infos.forEach(function (i) { if (i.no) byNo[i.no] = i; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-ck-collection]'), function (set) {
      var list = set.querySelector('.ck-set__items');
      var nos = (set.getAttribute('data-ck-collection') || '').split(/[,\s]+/).filter(Boolean);
      var count = 0;
      nos.forEach(function (no) {
        var info = byNo[no];
        if (!info || !list) return;
        var li = el('li');
        var a = el('a'); a.href = info.href;
        a.appendChild(thumbOf(info, false));
        var t = el('span', 'ck-set__text');
        t.appendChild(el('strong', null, info.name));
        t.appendChild(el('span', null, [info.kind, /무료/.test(info.price) ? '무료' : info.price].filter(Boolean).join(' · ')));
        a.appendChild(t);
        li.appendChild(a);
        list.appendChild(li);
        count++;
      });
      if (!count) set.hidden = true;
    });
    var grid = document.querySelector('.ck-sets');
    if (grid && !grid.querySelector('[data-ck-collection]:not([hidden])')) grid.hidden = true;
  }

  // 다운로드 수 (깃허브 릴리스 기록). 정한 숫자를 넘을 때만 보여 줘요
  function loadDownloads(cards) {
    var cfgEl = document.getElementById('ck-downloads');
    if (!cfgEl) return;
    var map; try { map = JSON.parse(cfgEl.textContent); } catch (e) { return; }
    var min = Number(cfgEl.getAttribute('data-min') || 50);
    var minTotal = Number(cfgEl.getAttribute('data-min-total') || 500);
    function apply(releases) {
      var counts = {}, total = 0;
      Object.keys(map).forEach(function (no) {
        var prefix = map[no] + '-v', sum = 0;
        releases.forEach(function (r) {
          if (String(r.tag_name || '').indexOf(prefix) !== 0) return;
          (r.assets || []).forEach(function (a) { sum += Number(a.download_count || 0); });
        });
        counts[no] = sum; total += sum;
      });
      cards.forEach(function (card) {
        var href = (card.querySelector('.pp-card__link') || {}).getAttribute ? card.querySelector('.pp-card__link').getAttribute('href') : '';
        var no = (href.match(/product_no=(\d+)/) || [])[1];
        if (!no || !(counts[no] >= min)) return;
        var meta = card.querySelector('.pp-meta');
        if (!meta || meta.querySelector('.pp-dl')) return;
        meta.insertBefore(el('span', 'pp-dl', '다운로드 ' + counts[no].toLocaleString('ko-KR')), meta.querySelector('.pp-cost'));
      });
      var t = document.querySelector('[data-ck-total]');
      if (t && total >= minTotal) { t.textContent = '지금까지 ' + total.toLocaleString('ko-KR') + '번 다운로드되었습니다.'; t.hidden = false; }
    }
    var KEY = 'ck-dl-v1';
    try {
      var c = JSON.parse(sessionStorage.getItem(KEY) || 'null');
      if (c && Date.now() - c.at < 3600000) { apply(c.data); return; }
    } catch (e) {}
    var x = new XMLHttpRequest();
    x.open('GET', 'https://api.github.com/repos/hosuproduction-netizen/bulha-apps/releases?per_page=100', true);
    x.onload = function () {
      if (x.status < 200 || x.status >= 300) return;
      var data; try { data = JSON.parse(x.responseText); } catch (e) { return; }
      var slim = data.map(function (r) { return { tag_name: r.tag_name, assets: (r.assets || []).map(function (a) { return { download_count: a.download_count }; }) }; });
      try { sessionStorage.setItem(KEY, JSON.stringify({ at: Date.now(), data: slim })); } catch (e) {}
      apply(slim);
    };
    x.send();
  }

  var touchAutoplay = (function () {
    var noHover = window.matchMedia && window.matchMedia('(hover: none)').matches;
    var saveData = navigator.connection && navigator.connection.saveData;
    var enabled = !!(noHover && !saveData && 'IntersectionObserver' in window);
    var items = [], current = [], timer = 0, io = null;
    function pick() {
      timer = 0;
      var best = null, bestScore = 0, bestTop = 0, mid = window.innerHeight / 2;
      items.forEach(function (it) {
        if (it.ratio < 0.6 || !it.card.classList.contains('has-video')) return;
        var r = it.card.getBoundingClientRect();
        var score = it.ratio - Math.abs((r.top + r.bottom) / 2 - mid) / (window.innerHeight * 4);
        if (score > bestScore) { bestScore = score; best = it; bestTop = r.top; }
      });
      // 가장 잘 보이는 카드와 같은 줄(2열이면 옆 칸)에 있는 카드도 함께 재생해요
      var next = [];
      if (best) items.forEach(function (it) {
        if (it.ratio < 0.6 || !it.card.classList.contains('has-video')) return;
        if (Math.abs(it.card.getBoundingClientRect().top - bestTop) < 12) next.push(it);
      });
      current.forEach(function (it) { if (next.indexOf(it) < 0) it.stop(); });
      next.forEach(function (it) { if (current.indexOf(it) < 0) it.play(); });
      current = next;
    }
    function update() { if (!timer) timer = setTimeout(pick, 150); }
    if (enabled) {
      io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          for (var i = 0; i < items.length; i++) if (items[i].card === e.target) items[i].ratio = e.isIntersecting ? e.intersectionRatio : 0;
        });
        update();
      }, { threshold: [0, 0.3, 0.6, 0.8, 1] });
      window.addEventListener('scroll', update, { passive: true });
      document.addEventListener('visibilitychange', function () {
        if (document.hidden) { current.forEach(function (it) { it.stop(); }); current = []; } else update();
      });
    }
    return {
      enabled: enabled,
      update: update,
      add: function (card, play, stop) { items.push({ card: card, play: play, stop: stop, ratio: 0 }); io.observe(card); }
    };
  })();

  // 카페24 추가 이미지는 작은 사진 주소로 나와요. 큰 사진 주소로 바꿔서 써요.
  function bigImageUrl(src) {
    return String(src || '').replace(/\/(extra|product)\/(small|tiny|medium)\//, '/$1/big/');
  }

  function setupGallery(imgArea, productNo, reduceMotion) {
    // 카페24가 내보낸 이미지들 (빈 이미지 아이콘은 빼요)
    var images = [];
    function addImage(src) {
      if (isNoImage(src)) return;
      var big = bigImageUrl(src);
      for (var i = 0; i < images.length; i++) if (images[i].big === big) return;
      images.push({ thumb: src, big: big });
    }
    var mainImg = imgArea.querySelector('.RW .prdImg img');
    if (mainImg) addImage(mainImg.getAttribute('src'));
    Array.prototype.forEach.call(imgArea.querySelectorAll('.RW .listImg li img'), function (im) { addImage(im.getAttribute('src')); });

    function build(videos) {
      var items = [];
      videos.forEach(function (src) { items.push({ type: 'video', src: src, thumb: '' }); });
      images.forEach(function (im) { items.push({ type: 'image', src: im.big, thumb: im.thumb }); });

      // 보여 줄 게 없으면 카페24 기본 화면 그대로 (빈 썸네일 줄만 숨김)
      if (!items.length) { imgArea.classList.add('pp-noimages'); return; }

      var stage = document.createElement('div');
      stage.className = 'pp-mainvideo pp-stage';
      var video = null, photo = document.createElement('img');
      photo.className = 'pp-stage__img';
      photo.alt = '';
      if (videos.length) {
        video = document.createElement('video');
        video.muted = true;
        video.loop = true;
        video.playsInline = true;
        video.setAttribute('playsinline', '');
        video.controls = true;
        if (!reduceMotion) video.autoplay = true;
        stage.appendChild(video);
      }
      stage.appendChild(photo);
      imgArea.insertBefore(stage, imgArea.firstChild);
      imgArea.classList.add('has-mainvideo');

      var strip = null, current = -1;
      function show(i) {
        var it = items[i];
        if (it.type === 'video') {
          stage.classList.remove('is-photo');
          if (video.getAttribute('src') !== it.src) {
            video.poster = it.thumb || (i === 0 && images.length ? images[0].big : '');
            video.src = it.src;
          }
          if (!reduceMotion || current !== -1) { var pr = video.play(); if (pr && pr.catch) pr.catch(function () {}); }
        } else {
          if (video) video.pause();
          photo.src = it.src;
          stage.classList.add('is-photo');
        }
        current = i;
        if (strip) Array.prototype.forEach.call(strip.children, function (b, j) {
          b.classList.toggle('is-active', j === i);
          b.setAttribute('aria-current', j === i ? 'true' : 'false');
        });
      }

      if (items.length > 1) {
        strip = document.createElement('div');
        strip.className = 'pp-thumbs';
        var vNo = 0, iNo = 0;
        items.forEach(function (it, i) {
          var b = document.createElement('button');
          b.type = 'button';
          b.className = 'pp-thumbs__item' + (it.type === 'video' ? ' pp-thumbs__item--video' : '');
          b.setAttribute('aria-label', it.type === 'video' ? '영상 ' + (++vNo) + ' 보기' : '이미지 ' + (++iNo) + ' 보기');
          var im = document.createElement('img');
          im.alt = '';
          im.loading = 'lazy';
          if (it.thumb) im.src = it.thumb;
          b.appendChild(im);
          b.addEventListener('click', function () { show(i); });
          strip.appendChild(b);
        });
        stage.parentNode.insertBefore(strip, stage.nextSibling);
      }

      // 영상마다 같은 이름의 .jpg(대표 장면)가 있으면 썸네일과 재생 전 화면에 써요
      items.forEach(function (it, i) {
        if (it.type !== 'video') return;
        loadPoster(it.src, function (url) {
          it.thumb = url;
          var t = strip && strip.children[i] && strip.children[i].querySelector('img');
          if (t) t.src = url;
          if (i === current && video) video.poster = url;
        });
      });
      show(0);
    }

    // 영상: 상품번호.mp4, 상품번호-2.mp4, 상품번호-3.mp4 … 있는 만큼 (최대 6개)
    if (!productNo) { build([]); return; }
    var videos = [];
    function probe(n) {
      var src = mediaUrl('/web/upload/preview/' + productNo + (n === 1 ? '' : '-' + n) + '.mp4');
      var x = new XMLHttpRequest();
      x.open('HEAD', src, true);
      x.onload = function () {
        if (x.status >= 200 && x.status < 300) { videos.push(src); if (n < 6) return probe(n + 1); }
        build(videos);
      };
      x.onerror = function () { build(videos); };
      x.send();
    }
    probe(1);
  }

  // '사용 방법' 단계에 영상이 없으면, 기능 영상과 같은 폴더의 steps/step번호.mp4 를 찾아 붙여요
  // (예전에 붙여 넣은 상세설명도 다시 붙여 넣지 않아도 돼요)
  function addStepVideos(root, reduceMotion) {
    var desc = root.querySelector('.pp-desc');
    if (!desc) return;
    var folder = '';
    Array.prototype.some.call(desc.querySelectorAll('video[src]'), function (v) {
      var m = (v.getAttribute('src') || '').match(/^(.*\/plugin\/[^\/]+)\/feature\d+\.mp4/i);
      if (m) { folder = m[1]; return true; }
      return false;
    });
    if (!folder) return;
    Array.prototype.forEach.call(desc.querySelectorAll('.pp-desc__steps > li'), function (li, i) {
      if (li.querySelector('.pp-desc__stepmedia')) return;
      var src = withVer(folder + '/steps/step' + (i + 1) + '.mp4');
      var x = new XMLHttpRequest();
      x.open('HEAD', src, true);
      x.onload = function () {
        if (x.status < 200 || x.status >= 300) return;
        var box = document.createElement('div');
        box.className = 'pp-desc__stepmedia';
        var v = document.createElement('video');
        v.muted = true; v.loop = true; v.playsInline = true;
        v.setAttribute('playsinline', '');
        if (!reduceMotion) v.autoplay = true;
        v.src = src;
        box.appendChild(v);
        li.appendChild(box);
        li.classList.add('has-media');
        if (!reduceMotion) { var pr = v.play(); if (pr && pr.catch) pr.catch(function () {}); }
      };
      x.send();
    });
  }

  // 판매자 모집 신청서: 채운 내용을 메일 앱으로 넘겨요 (creator.html)
  function setupCreatorForm() {
    var form = document.getElementById('pp-creator-form');
    if (!form) return;
    var msg = form.querySelector('.pp-form__msg');
    function val(name) { var el = form.elements[name]; return el ? String(el.value || '').trim() : ''; }
    function checked(name) {
      return Array.prototype.filter.call(form.querySelectorAll('input[name="' + name + '"]'), function (i) { return i.checked; })
        .map(function (i) { return i.value; });
    }
    function mark(el, bad) { var f = el && el.closest ? el.closest('.pp-field') : null; if (f) f.classList.toggle('is-error', bad); }
    function show(text, ok) { msg.textContent = text; msg.hidden = false; msg.classList.toggle('is-ok', !!ok); }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var problems = [];
      var email = val('email');
      var kinds = checked('kind');
      mark(form.elements.name, !val('name')); if (!val('name')) problems.push('이름 또는 활동명');
      var badMail = !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
      mark(form.elements.email, badMail); if (badMail) problems.push('이메일');
      mark(form.querySelector('input[name="kind"]'), !kinds.length); if (!kinds.length) problems.push('판매할 상품 종류');
      mark(form.elements.intro, !val('intro')); if (!val('intro')) problems.push('상품 소개');
      if (!form.elements.agree.checked) problems.push('개인정보 수집 동의');
      if (problems.length) { show('다음 항목을 확인해 주세요: ' + problems.join(', ')); return; }
      var region = (form.querySelector('input[name="region"]:checked') || {}).value || '국내';
      var body = [
        '[EditBox 판매 신청]',
        '',
        '이름/활동명: ' + val('name'),
        '이메일: ' + email,
        '연락처: ' + (val('phone') || '-'),
        '활동 지역: ' + region,
        '상품 종류: ' + kinds.join(', '),
        '',
        '■ 상품 소개',
        val('intro'),
        '',
        '■ 참고 링크',
        val('links') || '-',
        '',
        '개인정보 수집 동의: 예'
      ].join('\n');
      var to = form.getAttribute('data-mailto') || 'hipixelplus@naver.com';
      var subject = '[EditBox 판매 신청] ' + val('name');
      show('메일 앱을 열었습니다. 내용을 확인한 뒤 보내 주세요.', true);
      window.location.href = 'mailto:' + to + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
    });
  }

  /* ---------- 크리에이터 (판매자) ----------
     판매자 정보는 bulha-apps 저장소의 media/creators.json 한 파일에 모아요.
     새 판매자가 생기면 그 파일에 한 덩어리만 더하면 돼요 (카페24는 그대로).
     상품은 카페24 '제조사' 칸의 이름(또는 aliases)으로 판매자와 이어요. */
  var creators = (function () {
    var list = null, waiters = [];
    function norm(t) { return String(t || '').replace(/\s+/g, '').toLowerCase(); }
    function find(makerName) {
      if (!list) return null;
      var n = norm(makerName);
      for (var id in list) {
        var c = list[id], names = [c.name].concat(c.aliases || []);
        for (var i = 0; i < names.length; i++) if (norm(names[i]) === n) return { id: id, info: c };
      }
      return null;
    }
    function load() {
      var x = new XMLHttpRequest();
      x.open('GET', withVer(MEDIA_BASE + '/creators.json'), true);
      x.onload = function () {
        try { list = JSON.parse(x.responseText || '{}'); } catch (e) { list = {}; }
        if (x.status < 200 || x.status >= 300) list = {};
        delete list._설명;
        Array.prototype.forEach.call(document.querySelectorAll('.plugin-page .pp-card[data-pp-maker]'), linkCard);
        var w = waiters; waiters = []; w.forEach(function (f) { f(); });
      };
      x.onerror = function () { list = {}; var w = waiters; waiters = []; w.forEach(function (f) { f(); }); };
      x.send();
    }
    // 카드의 만든 사람을 누르면 그 크리에이터 페이지로 (카드 전체가 링크라서 클릭을 가로채요)
    function linkCard(card) {
      var by = card.querySelector('.pp-by');
      var hit = by && find(card.getAttribute('data-pp-maker'));
      if (!by || !hit) return;
      by.setAttribute('data-ck-href', pluginsPath('maker.html?id=' + encodeURIComponent(hit.id)));
      by.setAttribute('role', 'link');
      by.setAttribute('title', hit.info.name + ' 페이지 보기');
    }
    document.addEventListener('click', function (e) {
      var by = e.target.closest ? e.target.closest('.pp-by[data-ck-href]') : null;
      if (!by) return;
      e.preventDefault(); e.stopPropagation();
      location.href = by.getAttribute('data-ck-href');
    }, true);
    return {
      load: load,
      ready: function (f) { if (list) f(); else waiters.push(f); },
      get: function (id) { return list && list[id] ? list[id] : null; },
      owns: function (id, makerName) { var hit = find(makerName); return !!hit && hit.id === id; },
      linkCard: linkCard
    };
  })();

  function setupMakerPage() {
    var box = document.querySelector('[data-ck-maker]');
    if (!box) return;
    var id = (location.search.match(/[?&]id=([^&#]+)/) || [])[1] || '';
    id = decodeURIComponent(id);
    currentMaker = id || '__none__';
    var root = document.querySelector('.plugin-page');
    if (root) root.classList.add('ck-maker-wait');
    creators.ready(function () {
      if (root) root.classList.remove('ck-maker-wait');
      var c = creators.get(id);
      var page = document.querySelector('.plugin-page');
      if (!c) {
        box.querySelector('.ck-maker__name').textContent = '찾는 크리에이터가 없습니다';
        box.hidden = false;
        applyFilter(currentFilter);
        return;
      }
      if (c.color && page) page.style.setProperty('--maker', c.color);
      var cover = box.querySelector('.ck-maker__cover');
      if (c.cover) cover.style.backgroundImage = 'url("' + withVer(MEDIA_BASE + '/' + c.cover) + '")';
      var av = box.querySelector('.ck-maker__avatar');
      av.innerHTML = '';
      if (c.photo) { var im = document.createElement('img'); im.src = withVer(MEDIA_BASE + '/' + c.photo); im.alt = c.name; av.appendChild(im); }
      else av.textContent = c.name.charAt(0);
      box.querySelector('.ck-maker__name').textContent = c.name;
      var team = box.querySelector('.ck-maker__team'); if (team) team.hidden = !c.team;
      box.querySelector('.ck-maker__intro').textContent = c.intro || '';
      var links = box.querySelector('.ck-maker__links'); links.innerHTML = '';
      [['youtube', 'YouTube'], ['instagram', 'Instagram']].forEach(function (k) {
        if (!c[k[0]]) return;
        var a = document.createElement('a'); a.href = c[k[0]]; a.target = '_blank'; a.rel = 'noopener'; a.className = 'ck-maker__link is-' + k[0]; a.textContent = k[1];
        links.appendChild(a);
      });
      var title = document.querySelector('[data-ck-maker-title]'); if (title) title.textContent = c.name + ' 상품';
      document.title = c.name + ' | EditBox 에딧박스';
      box.hidden = false;
      applyFilter(currentFilter);
      makerFeature.want(c.featured || '');
    });
  }

  // 크리에이터 페이지 대표 상품: 카드 정보가 다 모이면 크게 한 번 더 보여 줘요
  var makerFeature = (function () {
    var no = null, ready = false, done = false;
    function render() {
      if (done || !ready || no === null) return;
      done = true;
      var sec = document.querySelector('[data-ck-feature]');
      if (!sec || !no) return;
      var card = null;
      Array.prototype.forEach.call(document.querySelectorAll('.plugin-page .pp-grid .pp-card'), function (c) {
        var h = (c.querySelector('.pp-card__link') || {}).getAttribute ? c.querySelector('.pp-card__link').getAttribute('href') : '';
        if ((h.match(/product_no=(\d+)/) || [])[1] === String(no)) card = c;
      });
      if (!card) return;
      var info = cardInfo(card);
      var media = sec.querySelector('.ck-feature__media');
      media.innerHTML = ''; media.href = info.href;
      media.appendChild(thumbOf(info, true));
      sec.querySelector('.ck-feature__name').textContent = info.name;
      sec.querySelector('.ck-feature__lead').textContent = textOf(card.querySelector('.pp-line'));
      var price = sec.querySelector('.ck-feature__price');
      price.textContent = info.price; price.classList.toggle('is-free', info.price === '무료');
      sec.querySelector('.ck-feature__btn').href = info.href;
      sec.hidden = false;
    }
    return {
      want: function (n) { no = n; render(); },
      ready: function () { ready = true; render(); }
    };
  })();

  /* ---------- 테마 (웨딩 · 브이로그 · 시네마틱 · 라이브 …) ----------
     테마 정보는 bulha-apps 저장소의 media/themes.json 한 파일에 모아요.
     테마마다 상품번호(products)를 적어요. 지금 진열된 상품이 하나도 없는 테마는 보이지 않아요.
     cover 는 media 폴더 안 사진 경로나 https 사진 주소예요. 비워 두면 첫 상품 이미지를 써요. */
  var themes = (function () {
    var list = null, waiters = [];
    function fire() { if (!list) return; var w = waiters; waiters = []; w.forEach(function (f) { f(); }); }
    function load() {
      var x = new XMLHttpRequest();
      x.open('GET', withVer(MEDIA_BASE + '/themes.json'), true);
      x.onload = function () {
        try { list = JSON.parse(x.responseText || '{}'); } catch (e) { list = {}; }
        if (x.status < 200 || x.status >= 300) list = {};
        delete list._설명;
        fire();
      };
      x.onerror = function () { list = {}; fire(); };
      x.send();
    }
    function cardsByNo() {
      var map = {};
      Array.prototype.forEach.call(document.querySelectorAll('.plugin-page .pp-grid .pp-card'), function (c) { map[cardNo(c)] = c; });
      return map;
    }
    function itemsOf(t, map) {
      return (t.products || []).map(String).filter(function (n) { return !!map[n]; });
    }
    // 사진 주소: Unsplash 사진은 필요한 크기로 잘라서 받아요
    function coverOf(t, w, h, items, map) {
      var c = t.cover || '';
      if (/^https?:\/\//.test(c)) {
        if (/images\.unsplash\.com/.test(c)) return c.split('?')[0] + '?w=' + w + '&h=' + h + '&fit=crop&q=80&auto=format';
        return c;
      }
      if (c) return withVer(MEDIA_BASE + '/' + c);
      for (var i = 0; i < items.length; i++) { var info = cardInfo(map[items[i]]); if (info.image) return info.image; }
      return '';
    }
    // 메인 첫 화면: 테마 상자가 오른쪽에서 왼쪽으로 흐르는 줄
    function renderFlow() {
      var box = document.querySelector('[data-ck-themes]');
      if (!box) return;
      var track = box.querySelector('.ck-flow__track'), map = cardsByNo(), html = [];
      Object.keys(list).forEach(function (id) {
        var t = list[id], items = itemsOf(t, map);
        if (!items.length) return;
        var a = document.createElement('a');
        a.className = 'ck-flow__item';
        a.href = pluginsPath('theme.html?id=' + encodeURIComponent(id));
        var cover = coverOf(t, 640, 640, items, map);
        if (cover) a.style.backgroundImage = 'url("' + cover + '")';
        a.setAttribute('draggable', 'false');
        var name = document.createElement('strong'); name.textContent = t.name;
        a.appendChild(name);
        html.push(a);
      });
      if (!html.length) { box.hidden = true; return; }
      track.innerHTML = '';
      // 끊김 없이 흐르도록 화면보다 넉넉하게 두 벌 이상 이어 붙여요
      var sets = Math.max(2, Math.ceil((innerWidth * 2) / (html.length * 316)) * 2);
      for (var k = 0; k < sets; k++) html.forEach(function (a, i) {
        var c = a.cloneNode(true);
        if (k > 0) { c.setAttribute('aria-hidden', 'true'); c.tabIndex = -1; }
        track.appendChild(c);
      });
      box.hidden = false;
      flow(box, sets);
    }
    return {
      load: load,
      cardsReady: function () {},
      ready: function (f) { waiters.push(f); fire(); },
      get: function (id) { return list && list[id] ? list[id] : null; },
      coverOf: function (t, w, h) { var map = cardsByNo(); return coverOf(t, w, h, itemsOf(t, map), map); },
      renderFlow: renderFlow
    };
  })();

  // 흐르는 줄: 저절로 오른쪽→왼쪽으로 흐르고, 마우스를 올리면 서서히 멈춰요.
  // 손가락이나 마우스로 밀면 손 가는 대로 움직이고, 놓으면 밀던 힘이 조금 남았다가 원래 속도로 돌아와요.
  function flow(box, sets) {
    var row = box.querySelector('.ck-flow__row'), track = box.querySelector('.ck-flow__track');
    var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    var base = function () { return innerWidth < 768 ? 38 : 60; };
    var x = 0, v = base(), last = 0, unit = 0, hover = false, drag = null, moved = 0;
    function measure() { unit = track.scrollWidth / sets; }
    function wrap() { if (unit) { x %= unit; if (x < 0) x += unit; } }
    function frame(t) {
      var dt = last ? Math.min((t - last) / 1000, 0.05) : 0; last = t;
      if (!drag) {
        var target = reduce || hover ? 0 : base();
        v += (target - v) * Math.min(1, dt * 2.2);
        x += v * dt;
      }
      wrap();
      track.style.transform = 'translate3d(' + (-x) + 'px,0,0)';
      requestAnimationFrame(frame);
    }
    row.addEventListener('mouseenter', function () { hover = true; });
    row.addEventListener('mouseleave', function () { hover = false; });
    row.addEventListener('pointerdown', function (e) {
      drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, lx: e.clientX, lt: performance.now(), vx: 0, horiz: e.pointerType === 'mouse' };
      moved = 0;
    });
    row.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
      if (!drag.horiz) {
        if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
        if (Math.abs(dy) > Math.abs(dx)) { drag = null; return; }
        drag.horiz = true;
      }
      if (row.setPointerCapture && !row.hasPointerCapture(e.pointerId)) row.setPointerCapture(e.pointerId);
      var now = performance.now(), step = e.clientX - drag.lx;
      x -= step;
      drag.vx = -step / Math.max((now - drag.lt) / 1000, 0.008) * 0.6 + drag.vx * 0.4;
      drag.lx = e.clientX; drag.lt = now;
      moved = Math.max(moved, Math.abs(dx));
      if (moved > 5) row.classList.add('is-drag');
    });
    function end(e) {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      if (drag.horiz && moved > 5) v = Math.max(-2500, Math.min(2500, drag.vx));
      drag = null;
      setTimeout(function () { row.classList.remove('is-drag'); }, 0);
    }
    row.addEventListener('pointerup', end);
    row.addEventListener('pointercancel', end);
    row.addEventListener('click', function (e) { if (moved > 5) { e.preventDefault(); e.stopPropagation(); } }, true);
    row.addEventListener('wheel', function (e) {
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { e.preventDefault(); x += e.deltaX; v = 0; }
    }, { passive: false });
    window.addEventListener('resize', measure);
    window.addEventListener('load', measure);
    measure();
    requestAnimationFrame(frame);
  }

  function setupThemePage() {
    var strip = document.querySelector('[data-ck-themes]');
    if (strip) themes.ready(themes.renderFlow);
    var box = document.querySelector('[data-ck-theme]');
    if (!box) return;
    var id = decodeURIComponent((location.search.match(/[?&]id=([^&#]+)/) || [])[1] || '');
    currentTheme = [];
    var root = document.querySelector('.plugin-page');
    if (root) root.classList.add('ck-maker-wait');
    themes.ready(function () {
      if (root) root.classList.remove('ck-maker-wait');
      var t = themes.get(id);
      var title = box.querySelector('.ck-themehero__name');
      if (!t) { title.textContent = '찾는 테마가 없습니다'; box.hidden = false; applyFilter(currentFilter); return; }
      currentTheme = (t.products || []).map(String);
      var cover = themes.coverOf(t, 1800, 600);
      var bg = box.querySelector('.ck-themehero__bg');
      if (cover) bg.style.backgroundImage = 'url("' + cover + '")';
      if (t.color) box.style.setProperty('--theme', t.color);
      title.textContent = t.name;
      box.querySelector('.ck-themehero__intro').textContent = t.intro || '';
      var listTitle = document.querySelector('[data-ck-theme-title]'); if (listTitle) listTitle.textContent = t.name + ' 상품';
      document.title = t.name + ' | EditBox 에딧박스';
      box.hidden = false;
      applyFilter(currentFilter);
    });
  }

  // 새 디자인 첫 화면 검색창: 이 페이지의 상품 카드를 바로 걸러 보여 줘요
  // (카페24 상품 검색은 회사 쇼핑몰 상품까지 섞여 나와서 쓰지 않아요)
  function setupSearch(reduceMotion) {
    var form = document.querySelector('[data-ck-search]');
    if (!form) return;
    var input = form.querySelector('input');
    function run(scroll) {
      currentQuery = String(input.value || '').trim().toLowerCase();
      applyFilter(currentFilter);
      if (scroll) {
        var target = document.getElementById('products');
        if (target) target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
      }
    }
    input.addEventListener('input', function () { run(false); });
    form.addEventListener('submit', function (e) { e.preventDefault(); run(true); });
    Array.prototype.forEach.call(document.querySelectorAll('[data-ck-q]'), function (b) {
      b.addEventListener('click', function () { input.value = b.getAttribute('data-ck-q'); run(true); });
    });
  }

  function setup() {
    setupCreatorForm();
    var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    Array.prototype.forEach.call(document.querySelectorAll('.plugin-page .pp-desc, .plugin-page .pp-hero'), softDotsIn);
    fixMediaIn(document.querySelector('.plugin-page') || document);
    addStepVideos(document.querySelector('.plugin-page') || document, reduceMotion);

    Array.prototype.forEach.call(document.querySelectorAll('.plugin-page .pp-card'), function (card) {
      tidySpec(card);
      // 새 디자인: 대표 이미지도 영상도 없는 상품은 이미지 자리에 상품명을 크게 써 둬요
      if (isV2()) {
        var img = card.querySelector('.pp-thumb img');
        var thumbBox = card.querySelector('.pp-thumb');
        if (thumbBox && img && isNoImage(img.getAttribute('src')) && !thumbBox.querySelector('.pp-thumb__ph')) {
          var ph = document.createElement('span');
          ph.className = 'pp-thumb__ph';
          ph.setAttribute('aria-hidden', 'true');
          ph.textContent = textOf(card.querySelector('.pp-name'));
          thumbBox.appendChild(ph);
        }
      }
      setupVideo(card, reduceMotion);
    });

    // 탭 버튼과 상단 메뉴(전체 도구 / 무료 도구)
    Array.prototype.forEach.call(document.querySelectorAll('[data-pp-filter]'), function (el) {
      el.addEventListener('click', function (e) {
        if (!document.querySelector('.plugin-page .pp-tabs')) return; // 다른 페이지에서는 그냥 이동
        var filter = el.getAttribute('data-pp-filter');
        applyFilter(filter);
        if (el.tagName === 'A') {
          e.preventDefault();
          var target = document.getElementById('products');
          if (target) target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth' });
        }
      });
    });

    // 주소가 /plugins/#free 로 들어오면 '무료' 탭을 연 상태로 시작
    if (document.querySelector('.plugin-page .pp-tabs')) {
      var hashFilter = (location.hash || '').replace('#', '');
      applyFilter(['free', 'template', 'plugin', 'app'].indexOf(hashFilter) !== -1 ? hashFilter : 'all');
      if (!document.querySelector('.plugin-page .pp-video')) heroFeature.show();
    }

    setupSearch(reduceMotion);
    if (isV2()) { creators.load(); setupMakerPage(); themes.load(); setupThemePage(); }
    setupDetail(reduceMotion);
  }

  /* ---------- 상품 상세 (/plugins/detail.html) ---------- */
  var DETAIL_KEEP_PRICE = ['할인판매가', '판매가'];
  var DETAIL_LEAD = ['상품요약정보', '상품간략설명'];

  function setupDetail(reduceMotion) {
    var page = document.querySelector('.pp-detail');
    if (!page) return;
    var productNo = (location.search.match(/[?&]product_no=(\d+)/) || [])[1] || '';

    // 1) 경로 표시에 상품 이름
    var name = textOf(page.querySelector('.headingArea h1'));
    var crumb = page.querySelector('.pp-crumb__current');
    if (crumb) crumb.textContent = name;
    if (name) document.title = name + ' | EditBox 에딧박스';

    // 2) 정보 표: 가격 한 줄만 크게, 요약설명은 제목 아래 소개글로, 나머지는 숨김
    var heading = page.querySelector('.headingArea');
    var priceShown = false;
    var leads = {};
    Array.prototype.forEach.call(page.querySelectorAll('.infoArea [class*="product_detaildesign"] tr, .infoArea .xans-product-detaildesign tr'), function (tr) {
      var title = textOf(tr.querySelector('th')).replace(/[:\s]/g, '');
      if (DETAIL_KEEP_PRICE.indexOf(title) !== -1 && !priceShown) {
        tr.classList.add('pp-price-row');
        priceShown = true;
      } else if (DETAIL_LEAD.indexOf(title) !== -1) {
        leads[title] = textOf(tr.querySelector('td'));
        tr.classList.add('pp-hide');
      } else {
        tr.classList.add('pp-hide');
      }
    });
    // 제목 아래 소개글: 한 줄 소개(간략설명)가 있으면 그걸, 없으면 요약설명을 써요
    var leadText = leads['상품간략설명'] || metaLead(document) ||
      (leads['상품요약정보'] || '').replace(/\s*[·|,]?\s*무료\s*/g, ' ').replace(/\s*·\s*$/, '').trim(); // 가격은 따로 크게 보여줘서 '무료'는 빼요
    if (leadText && heading && !page.querySelector('.pp-lead')) {
      var leadP = document.createElement('p');
      leadP.className = 'pp-lead';
      leadP.textContent = softDots(leadText);
      heading.appendChild(leadP);
    }

    // 2-0) 다빈치 리졸브 지원 버전: 상품요약정보의 '리졸브 무료 버전 지원' / 'Studio 전용'을 제목 아래에 풀어서 보여 줘요
    var summaryText = leads['상품요약정보'] || '';
    if (!summaryText && productNo) {
      try { summaryText = ((JSON.parse(sessionStorage.getItem(CACHE_KEY) || '{}')[productNo]) || {}).summary || ''; } catch (e) {}
    }
    var compatKind = /스튜디오\s*전용|studio\s*전용|studio\s*only/i.test(summaryText) ? 'studio' : (/무료\s*버전/.test(summaryText) ? 'free' : '');
    if (compatKind && heading && !page.querySelector('.pp-compat')) {
      var compat = document.createElement('div');
      compat.className = 'pp-compat is-' + compatKind;
      var add = function (cls, text) { var sp = document.createElement('span'); sp.className = cls; sp.textContent = text; compat.appendChild(sp); };
      add('pp-compat__label', '다빈치 리졸브');
      if (compatKind === 'free') {
        add('pp-compat__chip', '무료 버전');
        add('pp-compat__chip', 'Studio');
        add('pp-compat__note', '무료 버전과 Studio 모두에서 쓸 수 있습니다.');
      } else {
        add('pp-compat__chip is-studio', 'Studio 전용');
        add('pp-compat__note', '유료 버전인 DaVinci Resolve Studio에서만 쓸 수 있습니다.');
      }
      heading.appendChild(compat);
    }

    // 2-1) 정보 표에 판매가 줄이 없으면(카페24 '상품 정보 표시 설정'에서 빠진 경우) 가격을 따로 보여줘요
    if (!priceShown && heading) {
      var priceInfo = page.querySelector('#ec-product-price-info');
      var shown = priceInfo ? (priceInfo.getAttribute('ec-data-custom') || '') : '';
      if (!shown && priceInfo) {
        var n = Number((priceInfo.getAttribute('ec-data-price') || '').replace(/[^0-9.]/g, ''));
        if (!isNaN(n)) shown = n.toLocaleString('ko-KR') + '원';
      }
      if (shown) {
        var solo = document.createElement('p');
        solo.className = 'pp-price-solo';
        solo.textContent = shown;
        heading.parentNode.insertBefore(solo, heading.nextSibling);
      }
    }

    // 3) 큰 화면 + 아래 썸네일 줄
    //    영상(/web/upload/preview/상품번호.mp4 → media 폴더)이 있으면 맨 앞에 두고,
    //    카페24 대표 이미지·추가 이미지를 차례로 붙여요. 썸네일을 누르면 큰 화면이 바뀌어요.
    var imgArea = page.querySelector('.imgArea');
    if (imgArea) setupGallery(imgArea, productNo, reduceMotion);

    // 4) '다른 상품'에서 지금 보는 상품은 빼고, 3개까지만
    var related = page.querySelectorAll('.pp-related .pp-card');
    var count = 0;
    Array.prototype.forEach.call(related, function (card) {
      var same = productNo && card.id === 'anchorBoxId_' + productNo;
      if (same || count >= 3) { card.style.display = 'none'; return; }
      count++;
    });
    var section = page.querySelector('.pp-related');
    if (section && count === 0) section.style.display = 'none';

    // 5) 무료 상품: 결제 버튼 대신 다운로드 버튼
    //    상세설명 안에 <a class="pp-download-link" href="다운로드 주소">다운로드</a> 를 넣어 두면 그 주소를 써요
    setupFreeDownload(page);

    // 6) 후기·문의가 비어 있으면 표 대신 짧은 안내
    Array.prototype.forEach.call(page.querySelectorAll('#prdReview, #prdQnA'), function (box) {
      var rows = box.querySelectorAll('.ec-base-table tbody tr');
      var table = box.querySelector('.ec-base-table');
      if (table && rows.length === 0) {
        var p = document.createElement('p');
        p.className = 'pp-none';
        p.textContent = box.id === 'prdReview' ? '아직 후기가 없습니다. 첫 후기를 남겨 주세요.' : '궁금한 점은 문의하기로 남겨 주세요.';
        table.parentNode.replaceChild(p, table);
        var paging = box.querySelector('.ec-base-paginate');
        if (paging) paging.style.display = 'none';
      }
    });
  }

  function isFreePrice(text) {
    return /무료/.test(text) || /(^|[^0-9,])0\s*원/.test(text);
  }

  // 앱 배포 정보: 블하티비 앱 저장소의 update.json (앱 업데이트 알림이 읽는 것과 같은 파일)
  var UPDATE_JSON = 'https://raw.githubusercontent.com/hosuproduction-netizen/bulha-apps/main/update.json';
  var RELEASES_PAGE = 'https://github.com/hosuproduction-netizen/bulha-apps/releases';

  function isFileUrl(url) {
    return /\/releases\/(latest\/)?download\//.test(url) || /\.(dmg|pkg|zip|drfx|setting|exe)(\?|$)/i.test(url);
  }

  function pointButton(btn, url) {
    btn.href = url;
    // 파일을 바로 받는 주소는 같은 창에서, 다른 페이지는 새 창으로
    if (!isFileUrl(url) && /^https?:\/\//.test(url) && url.indexOf(location.host) === -1) {
      btn.target = '_blank';
    } else {
      btn.removeAttribute('target');
    }
  }

  function findDownloadLinks(page) {
    // 1) class 가 남아 있으면 그걸로, 2) 편집기가 class/data 를 지웠으면 주소로 찾아요
    var found = [];
    Array.prototype.forEach.call(page.querySelectorAll('.productDetail a'), function (a) {
      var href = a.getAttribute('href') || '';
      if (a.classList.contains('pp-download-link') || /bulha-apps\/releases/.test(href)) found.push(a);
    });
    return found;
  }

  function productIsFree(page, priceText) {
    if (isFreePrice(priceText)) return true;
    var info = page.querySelector('#ec-product-price-info');
    var raw = info ? (info.getAttribute('ec-data-price') || '') : '';
    return raw !== '' && Number(raw.replace(/[^0-9.]/g, '')) === 0;
  }

  function ppLog(msg) {
    if (/ppdebug/.test(location.search) && window.console) console.log('[EditBox] ' + msg);
  }

  // 방문자 기기: 'mac' | 'windows' | 'mobile' | ''
  function visitorOS() {
    var ua = navigator.userAgent || '';
    if (/iPhone|iPad|iPod|Android/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'mobile';
    if (/Windows/i.test(ua)) return 'windows';
    if (/Macintosh|Mac OS X/i.test(ua)) return 'mac';
    return '';
  }

  // 링크 글자나 ID로 어떤 운영체제용인지 알아내요
  function linkOS(text, appId) {
    var s = (text + ' ' + appId).toLowerCase();
    if (/windows|윈도우|\.win(\b|$)|win용/.test(s)) return 'windows';
    if (/mac|맥|\.mac(\b|$)/.test(s)) return 'mac';
    return '';
  }

  function setupFreeDownload(page) {
    var links = findDownloadLinks(page);
    var priceRow = page.querySelector('.pp-price-row');
    var priceSolo = page.querySelector('.pp-price-solo');
    var priceText = priceRow ? textOf(priceRow.querySelector('td')) : textOf(priceSolo);
    ppLog('다운로드 링크 ' + links.length + '개');
    ppLog('가격 글자: "' + priceText + '" / 무료 판단: ' + productIsFree(page, priceText));
    if (!links.length || !productIsFree(page, priceText)) return;

    // 상세설명 링크 쓰는 법 (한 줄 = 버튼 하나)
    //  앱:   <a href="https://github.com/hosuproduction-netizen/bulha-apps/releases#번들ID">Mac용 다운로드</a>
    //        <a href="https://github.com/hosuproduction-netizen/bulha-apps/releases#윈도우용ID">Windows용 다운로드</a>
    //        → update.json 의 그 항목 downloadUrl(최신 설치 파일)로 연결돼요
    //  그 밖의 파일: <a class="pp-download-link" href="다운로드 주소">무료로 다운로드</a>
    var items = [];
    links.forEach(function (el) {
      var href = el.getAttribute('href') || '';
      var appId = el.getAttribute('data-app') || '';
      var hash = href.match(/bulha-apps\/releases\/?#(.+)$/);
      if (!appId && hash) appId = decodeURIComponent(hash[1]);
      if (hash) href = RELEASES_PAGE;
      if (href === '#' || href === '#none') href = '';
      if (!appId && !href) return;
      var text = textOf(el);
      el.style.display = 'none'; // 상세설명 안의 링크는 숨기고 버튼으로만 보여줘요
      var os = linkOS(text, appId);
      if (!text || text === '다운로드') {
        text = os === 'mac' ? 'Mac용 다운로드' : os === 'windows' ? 'Windows용 다운로드' : '무료로 다운로드';
      }
      items.push({ label: text, appId: appId, href: href || RELEASES_PAGE, os: os, buttons: [], metas: [] });
      ppLog('버튼: ' + text + ' / ' + (appId || href) + ' / ' + (os || '공통'));
    });
    if (!items.length) return;

    // 방문자 기기에 맞는 버튼을 맨 앞에
    var mine = visitorOS();
    if (mine === 'mac' || mine === 'windows') {
      items.sort(function (x, y) { return (y.os === mine) - (x.os === mine); });
    }

    page.classList.add('is-free');
    if (items.length > 1) page.classList.add('has-multi-download');
    if (priceRow) {
      var td = priceRow.querySelector('td');
      if (td) td.textContent = '무료';
    }
    if (priceSolo) priceSolo.textContent = '무료';

    function makeButton(item, primary, inBar) {
      var btn = document.createElement('a');
      btn.className = 'pp-download' + (primary ? '' : ' pp-download--sub') + (inBar ? ' pp-download--bar' : ' pp-download--main');
      // 하단 바에 버튼이 두 개일 때만 'Mac' / 'Windows' 로 줄여서 보여줘요
      btn.textContent = inBar && item.os && items.length > 1 ? (item.os === 'mac' ? 'Mac' : 'Windows') : item.label;
      btn.setAttribute('rel', 'noopener');
      pointButton(btn, item.href);
      item.buttons.push(btn);
      return btn;
    }

    var action = page.querySelector('.productAction');
    if (action) {
      var box = document.createElement('div');
      box.className = 'pp-downloads';
      items.forEach(function (item, i) {
        // 맥·윈도우 둘 다 있으면 휴대폰에서는 둘 다 같은 크기로
        var primary = i === 0 || mine === 'mobile' || mine === '';
        box.appendChild(makeButton(item, primary, false));
        var meta = document.createElement('p');
        meta.className = 'pp-download-meta';
        meta.hidden = true;
        item.metas.push(meta);
        box.appendChild(meta);
      });
      if (mine === 'mobile' && items.length > 1) {
        var note = document.createElement('p');
        note.className = 'pp-download-note';
        note.textContent = '컴퓨터에서 설치하는 프로그램입니다. 컴퓨터로 이 페이지를 열어 받아 주세요.';
        box.appendChild(note);
      }
      action.insertBefore(box, action.firstChild);
    }
    // 무료 상품은 하단 고정 바를 쓰지 않아요 (휴대폰에선 설치할 수 없고, 위쪽 버튼이면 충분해서)

    var assure = page.querySelector('.pp-assure');
    if (assure) assure.innerHTML = '<li>무료 배포</li><li>회원가입 없이 바로 받기</li>';

    var needJson = items.some(function (item) { return item.appId; });
    if (!needJson) return;

    // update.json 에서 최신 파일 주소와 버전을 가져와요 (못 가져오면 위의 주소를 그대로 써요)
    var req = new XMLHttpRequest();
    req.open('GET', UPDATE_JSON + '?t=' + Math.floor(Date.now() / 60000), true);
    req.onload = function () {
      if (req.status < 200 || req.status >= 300) return;
      var apps;
      try { apps = JSON.parse(req.responseText).apps || {}; } catch (e) { return; }
      items.forEach(function (item) {
        var info = item.appId ? apps[item.appId] : null;
        if (!info) { ppLog('update.json 에 없음: ' + item.appId); return; }
        // 운영체제별 주소: 앱마다 칸 이름이 달라서 둘 다 봐요 (macos/darwin, windows/win32)
        var dl = info.downloads || {};
        var url = item.os === 'windows'
          ? (dl.windows || dl.win32 || '')
          : (dl.macos || dl.darwin || info.downloadUrl || '');
        if (!url) { ppLog('이 운영체제 파일이 없음: ' + item.appId + ' / ' + (item.os || '공통')); return; }
        item.buttons.forEach(function (btn) { pointButton(btn, url); });
        if (!info.latestVersion) return;
        item.metas.forEach(function (meta) {
          meta.textContent = (items.length > 1 && item.os ? (item.os === 'mac' ? 'Mac ' : 'Windows ') : '') +
            'v' + info.latestVersion + (info.releasedAt ? ' · ' + info.releasedAt.replace(/-/g, '.') + ' 업데이트' : '');
          if (info.releaseNotesUrl) {
            var notes = document.createElement('a');
            notes.href = info.releaseNotesUrl;
            notes.target = '_blank';
            notes.rel = 'noopener';
            notes.textContent = '변경 내용';
            meta.appendChild(document.createTextNode(' · '));
            meta.appendChild(notes);
          }
          meta.hidden = false;
        });
      });
    };
    req.send();
  }

  function start() { loadMediaVersion(setup); }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
