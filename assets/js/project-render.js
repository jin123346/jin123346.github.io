'use strict';

/**
 * 프로젝트 상세 렌더링 — project.html(상세 페이지)과 portfolio.html(전체 PDF)이 같이 사용합니다.
 *   ProjectRender.head(p, opts)         제목·메타·부제·태그·링크·대표 이미지
 *   ProjectRender.body(p, posts, opts)  문제 정의 ~ 링크(·관련 글) 섹션
 *   ProjectRender.pager(prev, next)     이전/다음 프로젝트
 * opts.print = true 이면: 관련 글 제외, 이미지 즉시 로딩, 링크를 사이트 절대 주소로 연결
 */
const ProjectRender = (() => {
  const { h, isEmpty, clean } = App;
  const SITE_URL = 'https://jin123346.github.io/';

  /** assets/files/a.pdf → https://jin123346.github.io/assets/files/a.pdf (https:, mailto: 등은 그대로) */
  function absUrl(url) {
    if (/^[a-z][a-z\d+.-]*:/i.test(url)) return url;
    return new URL(String(url).replace(/^\.?\//, ''), SITE_URL).href;
  }

  /** 인쇄용 주소 글자: 프로토콜·끝 슬래시를 빼고, %EC.. 같은 인코딩은 한글로 */
  function displayUrl(url) {
    let u = absUrl(url);
    try { u = decodeURI(u); } catch { /* 그대로 표시 */ }
    return u.replace(/^https?:\/\//, '').replace(/\/$/, '');
  }

  function head(p, o = {}) {
    const meta = [p.period, p.team].filter((v) => !isEmpty(v)).join(' · ');
    // hideCover: 목록 카드 썸네일로만 쓰고 상세 페이지·PDF 맨 위에는 표시하지 않음
    const cover = isEmpty(p.thumbnail) || p.hideCover ? null : h('div', { class: 'p-cover' },
      h('img', { src: p.thumbnail, alt: `${p.title} 대표 이미지`, loading: o.print ? 'eager' : 'lazy', decoding: 'async', width: 1280, height: 720 }));
    return h('header', { class: 'p-head' },
      meta && h('p', { class: 'meta' }, meta),
      h('h1', {}, p.title),
      p.subtitle && h('p', { class: 'subtitle' }, p.subtitle),
      App.tags(p.tags),
      clean(p.links).length ? links(p.links, o) : null,
      cover,
    );
  }

  function body(p, posts, o = {}) {
    if (clean(p.sections).length) return chapters(p, posts, o);
    const blocks = [
      ['문제 정의', p.problem, text],
      ['내 역할', p.role, text],
      ['해결 방법', p.solution, text],
      [p.resultsTitle || '결과', p.results, results],
      ['사용 기술', p.tech, App.tags],
      ['스크린샷 · 자료', p.images, gallery],
      ['관련 글', o.print ? null : posts, relatedPosts],
    ].filter(([, value]) => !isEmpty(value));

    if (!blocks.length) return h('p', { class: 'empty-note' }, '상세 내용을 준비하고 있습니다.');

    return blocks.map(([title, value, renderer], i) =>
      h('section', { class: 'p-section' },
        h('h2', {}, h('span', { class: 'step', 'aria-hidden': 'true' }, i + 1), title),
        renderer(value, o)));
  }

  /**
   * sections가 있는 프로젝트: "01 서비스 소개 / 어떤 서비스를 만들었는가?" 형태의 장(章)으로 그리고,
   * 사용 기술·스크린샷·링크·관련 글은 이어지는 번호로 뒤에 붙입니다.
   * section = { title, question, part?, grid?, pageBreak?(인쇄 시 새 페이지에서 시작), blocks: [소제목 블록...] }
   */
  function chapters(p, posts, o = {}) {
    const secs = clean(p.sections);
    const tail = [
      ['사용 기술', p.tech, App.tags],
      ['스크린샷 · 자료', p.images, gallery],
      ['관련 글', o.print ? null : posts, relatedPosts],
    ].filter(([, value]) => !isEmpty(value));
    const num = (i) => String(i + 1).padStart(2, '0');
    const anchor = (i) => `${p.id}-ch-${num(i)}`;
    const heading = (i, title) => h('h2', {}, h('span', { class: 'step', 'aria-hidden': 'true' }, num(i)), title);
    return [
      secs.length >= TOC_MIN ? toc(secs, num, anchor, o) : null,
      ...secs.map((s, i) => h('section', { class: s.pageBreak ? 'p-section p-chapter page-break' : 'p-section p-chapter', id: anchor(i) },
        s.part && h('p', { class: 'p-part' }, s.part),
        heading(i, s.title),
        s.question && h('p', { class: 'p-question' }, s.question),
        // grid: true → 소제목 블록을 2열 격자로 (화면 캡처 모음 등)
        s.grid ? h('div', { class: 'block-grid' }, clean(s.blocks).map((b) => block(b, o))) : text(clean(s.blocks), o))),
      ...tail.map(([title, value, renderer], j) => h('section', { class: 'p-section' },
        heading(secs.length + j, title), renderer(value, o))),
    ];
  }

  /**
   * 장이 많은 프로젝트의 목차. section.part 가 있는 장에서 묶음이 새로 시작됩니다.
   * 화면: 넓은 화면에서는 본문 왼쪽에 고정 + 읽는 중인 장 강조 / 좁은 화면·인쇄: 본문 위에 펼침
   */
  const TOC_MIN = 8;
  function toc(secs, num, anchor, o = {}) {
    const groups = [];
    secs.forEach((s, i) => {
      if (s.part || !groups.length) groups.push({ title: s.part || '', items: [] });
      groups[groups.length - 1].items.push(
        h('li', {}, h('a', { href: `#${anchor(i)}`, 'data-toc': anchor(i) }, h('span', { class: 'toc-num' }, num(i)), ' ', s.title)));
    });
    // 포트폴리오 전체 PDF 페이지(print)에서는 여러 프로젝트가 이어지므로 고정하지 않음
    const nav = h('nav', { class: o.print ? 'p-toc is-static' : 'p-toc', 'aria-label': '목차' },
      h('p', { class: 'p-toc-title' }, '목차'),
      groups.map((g) => h('div', { class: 'toc-group' },
        g.title && h('p', { class: 'toc-part' }, g.title),
        h('ol', {}, g.items))));
    if (!o.print && 'IntersectionObserver' in window) {
      // 화면에 그려진 뒤 각 장을 관찰해, 읽고 있는 장의 목차 항목을 강조
      setTimeout(() => {
        const links = new Map([...nav.querySelectorAll('a[data-toc]')].map((a) => [a.dataset.toc, a]));
        const io = new IntersectionObserver((entries) => {
          entries.forEach((e) => {
            if (!e.isIntersecting) return;
            links.forEach((a) => a.classList.remove('active'));
            const a = links.get(e.target.id);
            if (a) a.classList.add('active');
          });
        }, { rootMargin: '-20% 0px -70% 0px' });
        links.forEach((_, id) => { const el = document.getElementById(id); if (el) io.observe(el); });
      }, 0);
    }
    return nav;
  }

  function statCards(list) {
    const xs = clean(list);
    return xs.length ? h('div', { class: 'stats' }, xs.map((s) =>
      h('div', { class: 'stat' },
        s.kicker && h('div', { class: 'kicker' }, s.kicker),
        h('div', { class: 'value' }, s.value),
        s.label && h('div', { class: s.ok ? 'label ok' : 'label' }, s.ok ? ['✓ ', s.label] : s.label)))) : null;
  }

  /** { panel: "제목 · 기준일", stats: [...] } → 테두리 상자 안 2열 지표 카드 */
  function statPanel(b) {
    const cards = statCards(b.stats);
    return cards && (isEmpty(b.panel) ? cards : h('div', { class: 'stats-panel' }, h('p', { class: 'stats-head' }, b.panel), cards));
  }

  /**
   * 문자열 → 문단(빈 줄로 구분)
   * 문자열 배열 → 목록
   * 객체 배열 → 소제목 블록 { title, meta, text, stats, items, code, table, image, links, note, collapsed }
   */
  function text(value, o = {}) {
    if (!Array.isArray(value)) return App.paragraphs(value);
    const items = clean(value);
    const plain = items.filter((v) => typeof v === 'string');
    const blocks = items.filter((v) => typeof v === 'object');
    return [
      plain.length ? h('ul', {}, plain.map((v) => h('li', {}, v))) : null,
      blocks.map((b) => block(b, o)),
    ];
  }

  /**
   * 소제목 블록. collapsed: true 이면 화면에서는 "펼쳐 보기"로 접고(details),
   * PDF 인쇄(opts.print)에서는 펼친 블록으로 그립니다.
   */
  function block(b, o = {}) {
    // meta: [{label, value}] → "역할: …" 같은 굵은 라벨 줄 (글머리표 없음)
    // items: 문자열 또는 {label, text} (라벨을 굵게)
    const item = (v) => (typeof v === 'string' ? h('li', {}, v) : h('li', {}, h('strong', {}, `${v.label}:`), ' ', v.text));
    const content = [
      clean(b.meta).length ? h('div', { class: 'block-meta' }, clean(b.meta).map((m) => h('p', {}, h('strong', {}, `${m.label}:`), ' ', m.value))) : null,
      b.text && App.paragraphs(b.text),
      statPanel(b),
      clean(b.items).length ? h('ul', {}, clean(b.items).map(item)) : null,
      b.code && h('pre', { class: 'code' }, h('code', {}, b.code)),
      b.table && dataTable(b.table),
      isEmpty(b.image) ? null : figure(b.image, o),
      clean(b.links).length ? links(b.links, o) : null,
      !isEmpty(b.note) && h('p', { class: 'block-note' }, b.note),
    ];
    if (b.collapsed && b.title && !o.print) {
      return h('details', { class: 'block block-fold' }, h('summary', {}, h('span', {}, b.title)), content);
    }
    return h('div', { class: 'block' }, b.title && h('h3', {}, b.title), content);
  }

  // 브라우저에서 바로 인쇄(Ctrl+P)할 때도 접힌 블록이 빠지지 않도록 잠시 펼침
  if (typeof window !== 'undefined') {
    let opened = [];
    window.addEventListener('beforeprint', () => {
      opened = [...document.querySelectorAll('details.block-fold:not([open])')];
      opened.forEach((d) => { d.open = true; });
    });
    window.addEventListener('afterprint', () => {
      opened.forEach((d) => { d.open = false; });
      opened = [];
    });
  }

  /** .mp4/.webm 은 동영상(인쇄 시에는 주소 안내로 대체), 그 외는 이미지 */
  function figure(media, o = {}) {
    const isVideo = /\.(mp4|webm)$/i.test(media.src);
    const el = isVideo
      ? h('video', { src: media.src, controls: true, muted: true, playsinline: true, preload: 'metadata', 'aria-label': media.alt || media.caption || '' })
      : h('img', { src: media.src, alt: media.alt || media.caption || '', loading: o.print ? 'eager' : 'lazy', decoding: 'async' });
    const note = isVideo
      ? h('p', { class: 'print-only video-note' }, '영상 자료: ', h('a', { href: absUrl(media.src) }, displayUrl(media.src)))
      : null;
    // 화면에서는 이미지를 누르면 원본 크기로 새 탭에서 열림 (인쇄용 렌더링에서는 그대로)
    const body = !isVideo && !o.print
      ? h('a', { class: 'zoom', href: media.src, target: '_blank', rel: 'noopener', title: '원본 크기로 보기' }, el)
      : el;
    // full: true → 인쇄 시 새 페이지에서 페이지 폭에 맞춰 크게 (세로로 긴 구조도 등)
    return h('figure', media.full ? { class: 'fig-full' } : {}, body, note, media.caption && h('figcaption', {}, media.caption));
  }

  /**
   * { value, label } → 수치 카드
   * { head: [...], rows: [[...]], caption } → 비교 표
   * 문자열 → 목록
   */
  function results(list) {
    const items = clean(list);
    const stats = items.filter((r) => typeof r === 'object' && !isEmpty(r.value));
    const tables = items.filter((r) => typeof r === 'object' && Array.isArray(r.rows));
    const notes = items.map((r) => (typeof r === 'string' ? r : isEmpty(r.value) && !r.rows ? r.label : null)).filter(Boolean);
    return [
      stats.length ? h('div', { class: 'stats' }, stats.map((s) =>
        h('div', { class: 'stat' }, h('div', { class: 'value' }, s.value), h('div', { class: 'label' }, s.label)))) : null,
      tables.map(dataTable),
      notes.length ? h('ul', {}, notes.map((n) => h('li', {}, n))) : null,
    ];
  }

  function dataTable(t) {
    return h('div', { class: 'table-wrap' },
      h('table', { class: t.wrap ? 'data-table wrap' : 'data-table' },
        t.caption && h('caption', {}, t.caption),
        clean(t.head).length ? h('thead', {}, h('tr', {}, t.head.map((c) => h('th', { scope: 'col' }, c)))) : null,
        h('tbody', {}, t.rows.map((row) => h('tr', {}, row.map((c, i) => (i === 0 ? h('th', { scope: 'row' }, c) : h('td', {}, c)))))),
      ),
    );
  }

  function gallery(images, o = {}) {
    return h('div', { class: 'gallery' }, clean(images).map((img) => figure(img, o)));
  }

  /** 화면: 버튼 / 인쇄: "라벨 주소" 목록 (주소 글자도 링크 안에 있어 PDF에서 눌러짐) */
  function links(list, o = {}) {
    return h('div', { class: 'actions p-links' }, clean(list).filter((l) => !isEmpty(l.url)).map((l) =>
      App.link(o.print ? absUrl(l.url) : l.url,
        [l.label, h('span', { class: 'print-url' }, displayUrl(l.url))],
        { class: 'btn btn-ghost' })));
  }

  function relatedPosts(posts) {
    return h('ul', {}, posts.map((post) => h('li', {}, h('a', { href: post.url }, post.title), ` · ${post.date}`)));
  }

  function pager(prev, next) {
    if (!prev && !next) return null;
    const item = (p, dir, cls) => h('a', { class: cls, href: App.projectUrl(p.id) },
      h('span', { class: 'dir' }, dir), h('span', { class: 'name' }, p.title));
    return h('nav', { class: 'pager', 'aria-label': '이전/다음 프로젝트' },
      prev && item(prev, '← 이전 프로젝트', 'prev'),
      next && item(next, '다음 프로젝트 →', 'next'),
    );
  }

  return { head, body, pager, absUrl, displayUrl };
})();
