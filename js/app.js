/* 記帳財務長 LINE 原型 — 畫面與互動
 * 依 spec/demo-script.md v1.2；數字一律由 window.Calc 以 window.MOCK 計算。
 * 載入順序：js/mock-data.js → js/calc.js → js/app.js
 */
(function () {
  'use strict';

  var M = window.MOCK;
  var C = window.Calc;

  var STEPS = [
    { id: 's0', name: '歡迎與綁定 Google 帳本' },
    { id: 's1', name: '一句話記帳' },
    { id: 's2', name: '拍收據記帳' },
    { id: 's3', name: '月報推播與儀表板' },
    { id: 's4', name: '損益平衡點' },
    { id: 's5', name: '現金流預測與預警' },
    { id: 's6', name: '財務長的下一步' }
  ];

  /* S1／S2 為 Demo 示意輸入（不寫入 MOCK、不影響 S3–S5），集中於此 */
  var DEMO = {
    botName: '記帳財務長',
    timeLabel: '下午 2:30',
    s1: {
      text: '午餐 120',
      amount: 120,
      date: '2026-12-14',
      category: '伙食費',
      accountId: 'cash',
      counterparty: '—',
      categoryOptions: ['伙食費', '交際費', '雜支']
    },
    s2: {
      shop: '好麵粉原料行',
      date: '2026-12-12',
      invoiceNo: 'AB-12345678',
      taxId: '12345678',
      category: '原料成本',
      items: [
        { name: '高筋麵粉 25kg', amount: 1450 },
        { name: '無鹽奶油 5kg', amount: 2230 }
      ]
    },
    actions: [
      '提前收取寒假烘焙課程的預收款',
      '與原料商協商延後 30 天付款',
      '評估申請週轉金或政策性優惠貸款'
    ],
    nextCards: [
      { code: 'F8', title: '融資準備度健檢', icon: 'gauge', desc: '去銀行之前，先知道自己的財務體質能不能借到、要先補什麼。' },
      { code: 'F9', title: '貸款文件包', icon: 'doc', desc: '一鍵產出銀行常要的財務摘要和報表 PDF。' },
      { code: 'F10', title: '帳務健檢與合規整理建議', icon: 'check', desc: '送件前就知道帳上哪裡需要整理正確。', fix: '檢查分類錯誤、漏記、憑證不全，依會計原則與稅法建議改正', disclaimer: true },
      { code: 'F11', title: '補助／貸款方案媒合', icon: 'gift', desc: '收到符合公司條件的政府補助和優惠貸款資訊。' },
      { code: 'F12', title: '稅務與勞健保行事曆', icon: 'calendar', desc: '營業稅、扣繳、勞健保繳費前就收到提醒。' },
      { code: 'F13', title: '財務長 AI 問答', icon: 'chat', desc: '直接問「這個月可以發獎金嗎？」，得到依據公司數字的建議。' }
    ]
  };

  var DISCLAIMER = '本系統提供財務試算與整理建議，僅供參考，不構成會計或稅務簽證意見。';
  var REPORT_MONTH = M.company.reportMonth;

  /* ---------- 小工具 ---------- */
  var timers = [];
  function later(fn, ms) { timers.push(setTimeout(fn, ms)); }
  function clearTimers() { timers.forEach(clearTimeout); timers = []; }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* h('div', { class, testid, text, attrs, on }, children) */
  function h(tag, props, children) {
    var el = document.createElement(tag);
    props = props || {};
    if (props['class']) el.className = props['class'];
    if (props.testid) el.setAttribute('data-testid', props.testid);
    if (props.text != null) el.textContent = props.text;
    if (props.attrs) Object.keys(props.attrs).forEach(function (k) { el.setAttribute(k, props.attrs[k]); });
    if (props.on) Object.keys(props.on).forEach(function (k) { el.addEventListener(k, props.on[k]); });
    append(el, children);
    return el;
  }
  function append(el, children) {
    if (children == null) return el;
    (Array.isArray(children) ? children : [children]).forEach(function (c) {
      if (c == null || c === false) return;
      el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return el;
  }
  function svg(markup) {
    var t = document.createElement('template');
    t.innerHTML = markup.trim();
    return t.content.firstChild;
  }
  function monthNum(m) { return +m.slice(5, 7); }
  function accountName(id) {
    var a = M.accounts.filter(function (x) { return x.id === id; })[0];
    return a ? a.name : id;
  }

  /* ---------- 圖示（inline SVG） ---------- */
  var ICON = {
    back: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
    shield: '<svg class="lh__badge" width="16" height="16" viewBox="0 0 24 24"><path d="M12 2l8 3v6c0 5-3.4 9.4-8 11-4.6-1.6-8-6-8-11V5l8-3z" fill="var(--line-green)"/><path d="M8 12l3 3 5-6" fill="none" stroke="var(--text-on-dark)" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    search: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
    menu: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
    bot: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--text-on-dark)" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="5" width="16" height="13" rx="3"/><path d="M8 18v2.5L11 18"/><path d="M8 13.5l2.5-2.5 2 2 3.5-3.5"/></svg>',
    keyboard: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="3" y="6" width="18" height="12" rx="2.5"/><path d="M7 10h.01M10.5 10h.01M14 10h.01M17.5 10h.01M8 14h8"/></svg>',
    camera: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M4 8.5A1.5 1.5 0 015.5 7h2.2l1.5-2h5.6l1.5 2h2.2A1.5 1.5 0 0120 8.5v9a1.5 1.5 0 01-1.5 1.5h-13A1.5 1.5 0 014 17.5z"/><circle cx="12" cy="13" r="3.5"/></svg>',
    send: '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M3.4 20.4l17.5-7.5a1 1 0 000-1.8L3.4 3.6a.9.9 0 00-1.3 1L4 11l9 1-9 1-1.9 6.4a.9.9 0 001.3 1z"/></svg>',
    close: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    drive: '<svg width="22" height="22" viewBox="0 0 24 24"><path d="M8 3h8l6 10.5-4 7H6l-4-7z" fill="none" stroke="var(--google-blue)" stroke-width="1.6" stroke-linejoin="round"/><path d="M8 3l6 10.5M16 3L10 13.5M2 13.5h20" stroke="var(--google-blue)" stroke-width="1.6"/></svg>',
    gauge: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><path d="M4 17a8 8 0 1116 0"/><path d="M12 17l4-5"/></svg>',
    doc: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/></svg>',
    check: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2.5"/><path d="M8.5 12.5l2.5 2.5 4.5-5"/></svg>',
    gift: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><rect x="4" y="9" width="16" height="11" rx="1.5"/><path d="M3 9h18M12 9v11M12 9c-2-4-6-4-6-1.5S9 9 12 9zm0 0c2-4 6-4 6-1.5S15 9 12 9z"/></svg>',
    calendar: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 10h16M8 3v4M16 3v4"/></svg>',
    chat: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"><path d="M4 5h16v11H9l-5 4z"/><path d="M8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01" stroke-linecap="round" stroke-width="2.4"/></svg>',
  };
  function icon(name) { return svg(ICON[name]); }

  /* ---------- 共用元件 ---------- */
  function lineHeader() {
    return h('header', { 'class': 'lh' }, [
      h('button', { 'class': 'lh__back', attrs: { type: 'button', 'aria-label': '返回' } }, icon('back')),
      h('div', { 'class': 'lh__name' }, [h('span', { text: DEMO.botName }), icon('shield')]),
      h('div', { 'class': 'lh__tools', attrs: { 'aria-hidden': 'true' } }, [icon('search'), icon('menu')])
    ]);
  }

  function chatArea() {
    return h('div', { 'class': 'chat' }, h('div', { 'class': 'chat__date', text: '今天' }));
  }

  function scrollDown(chat) {
    requestAnimationFrame(function () { chat.scrollTop = chat.scrollHeight; });
  }

  function botMsg(chat, content, opts) {
    opts = opts || {};
    var body = typeof content === 'string'
      ? h('div', { 'class': 'bubble', testid: opts.testid, text: content })
      : content;
    var row = h('div', { 'class': 'msg msg--bot' }, [
      h('span', { 'class': 'msg__avatar', attrs: { 'aria-hidden': 'true' } }, icon('bot')),
      h('div', { 'class': 'msg__col' }, [
        h('div', { 'class': 'msg__name', text: DEMO.botName }),
        h('div', { 'class': 'msg__line' }, [body, h('span', { 'class': 'msg__time', text: DEMO.timeLabel })])
      ])
    ]);
    chat.appendChild(row);
    scrollDown(chat);
    return row;
  }

  function meMsg(chat, content) {
    var body = typeof content === 'string' ? h('div', { 'class': 'bubble', text: content }) : content;
    var row = h('div', { 'class': 'msg msg--me' }, h('div', { 'class': 'msg__col' }, [
      h('div', { 'class': 'msg__line' }, [
        body,
        h('span', { 'class': 'msg__time' }, [h('div', { 'class': 'msg__read', text: '已讀' }), DEMO.timeLabel])
      ])
    ]));
    chat.appendChild(row);
    scrollDown(chat);
    return row;
  }

  function typing(chat) {
    return botMsg(chat, h('div', { 'class': 'bubble typing', attrs: { 'aria-label': '輸入中' } }, [h('i'), h('i'), h('i')]));
  }

  function card(opts, children) {
    return h('div', { 'class': 'card' + (opts.extraClass ? ' ' + opts.extraClass : ''), testid: opts.testid }, children);
  }
  function cardHero(eyebrow, title, soft) {
    return h('div', { 'class': 'card__hero' + (soft ? ' card__hero--soft' : '') }, [
      eyebrow ? h('div', { 'class': 'card__eyebrow', text: eyebrow }) : null,
      h('p', { 'class': 'card__title', text: title })
    ]);
  }
  function row(label, valueNode, extra) {
    return h('div', { 'class': 'card__row' + (extra ? ' ' + extra : '') }, [
      h('dt', { text: label }),
      h('dd', null, valueNode)
    ]);
  }

  function inputBar(o) {
    var field = h('input', {
      'class': 'inputbar__field',
      attrs: { type: 'text', placeholder: '輸入訊息', 'aria-label': '輸入訊息' }
    });
    field.value = o.value || '';
    if (o.disabled) field.disabled = true;

    var cam = h('button', {
      'class': 'inputbar__icon' + (o.cameraHot ? ' inputbar__icon--hot' : ''),
      testid: o.cameraTestid,
      attrs: { type: 'button', 'aria-label': '相機' },
      on: o.onCamera ? { click: o.onCamera } : null
    }, icon('camera'));

    var send = h('button', {
      'class': 'inputbar__send' + (o.sendOn ? ' inputbar__send--on' : ''),
      testid: o.sendTestid,
      attrs: { type: 'button', 'aria-label': '送出' },
      on: o.onSend ? { click: function () { o.onSend(field); } } : null
    }, icon('send'));

    if (o.onSend) {
      field.addEventListener('keydown', function (e) { if (e.key === 'Enter') o.onSend(field); });
    }
    return {
      el: h('div', { 'class': 'inputbar' }, [
        h('span', { 'class': 'inputbar__icon', attrs: { 'aria-hidden': 'true' } }, icon('keyboard')),
        field, cam, send
      ]),
      field: field,
      send: send
    };
  }

  function demoBar(step) {
    var idx = indexOf(step);
    var isLast = idx === STEPS.length - 1;
    var btn = isLast
      ? h('button', { 'class': 'btn btn--primary', testid: 'btn-restart', text: '回到開頭', attrs: { type: 'button' }, on: { click: function () { go('s0'); } } })
      : h('button', { 'class': 'btn btn--primary', testid: 'btn-next', text: '下一步 →', attrs: { type: 'button' }, on: { click: function () { go(STEPS[idx + 1].id); } } });
    return h('div', { 'class': 'demo-bar' }, [
      h('div', { 'class': 'demo-bar__step' }, [h('b', { text: step.toUpperCase() }), STEPS[idx].name]),
      btn
    ]);
  }

  function liffPage(screen, title, bodyChildren) {
    var page = h('div', { 'class': 'liff', attrs: { role: 'dialog', 'aria-label': title } }, [
      h('div', { 'class': 'liff__bar' }, [
        h('button', { 'class': 'liff__close', attrs: { type: 'button', 'aria-label': '關閉' }, on: { click: function () { page.remove(); } } }, icon('close')),
        h('div', { 'class': 'liff__titles' }, [
          h('div', { 'class': 'liff__title', text: title }),
          h('div', { 'class': 'liff__domain', text: DEMO.botName + '・LIFF' })
        ]),
        h('span')
      ]),
      h('div', { 'class': 'liff__body' }, bodyChildren)
    ]);
    var old = screen.querySelector('.liff');
    if (old) old.remove();
    screen.insertBefore(page, screen.querySelector('.demo-bar'));
    return page;
  }

  function panel(title, sub, children) {
    return h('section', { 'class': 'panel' }, [
      title ? h('h3', { 'class': 'panel__h' }, [title, sub ? h('small', { text: sub }) : null]) : null
    ].concat(children || []));
  }

  /* 表格金額：textContent 仍為完整 fmtMoney 字串，僅以較小字級呈現貨幣前綴 */
  function moneyCell(testid, n) {
    var s = C.fmtMoney(n);
    var i = s.indexOf('NT$ ');
    if (i < 0) return h('td', { testid: testid, text: s });
    return h('td', { testid: testid }, [s.slice(0, i), h('span', { 'class': 'cur', text: 'NT$ ' }), s.slice(i + 4)]);
  }

  function disclaimer(testid) {
    return h('p', { 'class': 'disclaimer', testid: testid, text: DISCLAIMER });
  }

  function money(n, testid, extraClass) {
    return h('span', { 'class': 'num' + (extraClass ? ' ' + extraClass : ''), testid: testid, text: C.fmtMoney(n) });
  }

  /* 一個畫面的基本骨架：頂欄＋聊天＋(輸入列)＋下一步列 */
  function chatScreen(screen, id, input) {
    var chat = chatArea();
    append(screen, [lineHeader(), chat]);
    var bar = null;
    if (input) {
      bar = inputBar(input);
      if (input.quick) screen.appendChild(input.quick);
      screen.appendChild(bar.el);
    }
    screen.appendChild(demoBar(id));
    return { chat: chat, bar: bar };
  }

  /* ==========================================================
     S0 歡迎與綁定 Google 帳本
     ========================================================== */
  function renderS0(screen) {
    var ui = chatScreen(screen, 's0', { disabled: true });
    var chat = ui.chat;

    botMsg(chat, M.company.owner + '您好，我是您的記帳財務長 👋 在這裡打一句話就能記帳，我也會幫您盯現金流。');

    var bindBtn = h('button', {
      'class': 'btn btn--primary btn--block', testid: 's0-bind-btn', text: '使用 Google 帳號綁定',
      attrs: { type: 'button' }, on: { click: openOAuth }
    });
    botMsg(chat, card({}, [
      cardHero('第一步', '綁定您的 Google 帳本'),
      h('div', { 'class': 'card__body' }, [
        h('p', { 'class': 'card__text' }, ['帳本建立在', h('strong', { text: '您自己的 Google 雲端硬碟' }), '，資料屬於您，我們只存取這份帳本。'])
      ]),
      h('div', { 'class': 'card__foot' }, bindBtn)
    ]));

    function openOAuth() {
      if (screen.querySelector('.oauth')) return;
      var overlay = h('div', { 'class': 'oauth', attrs: { role: 'dialog', 'aria-label': 'Google 授權' } },
        h('div', { 'class': 'oauth__sheet' }, [
          h('div', { 'class': 'oauth__brand' }, [
            h('span', { 'class': 'oauth__g', attrs: { 'aria-label': 'Google' } },
              'Google'.split('').map(function (ch) { return h('span', { text: ch }); })),
            h('span', { text: '使用 Google 帳戶繼續' })
          ]),
          h('div', { 'class': 'oauth__app' }, [
            h('span', { 'class': 'oauth__app-icon' }, icon('bot')),
            h('p', { 'class': 'oauth__h' }, [h('strong', { text: DEMO.botName }), ' 想要存取您的 Google 帳戶'])
          ]),
          h('span', { 'class': 'oauth__account' }, [h('span', { 'class': 'oauth__avatar', text: '朵' }), M.company.owner]),
          h('div', { 'class': 'oauth__scope' }, [
            icon('drive'),
            h('div', null, [
              h('span', { text: '記帳財務長 想要存取：僅限它建立的檔案（drive.file）' }),
              h('small', { text: '無法查看您雲端硬碟中的其他檔案。' })
            ])
          ]),
          h('p', { 'class': 'oauth__fine' }, ['您可隨時在 Google 帳戶設定中移除此存取權。']),
          h('div', { 'class': 'oauth__actions' }, [
            h('button', { 'class': 'oauth__btn oauth__btn--text', text: '取消', attrs: { type: 'button' }, on: { click: function () { overlay.remove(); } } }),
            h('button', { 'class': 'oauth__btn oauth__btn--primary', testid: 's0-allow-btn', text: '允許', attrs: { type: 'button' }, on: { click: allow } })
          ])
        ]));
      screen.insertBefore(overlay, screen.querySelector('.demo-bar'));

      function allow() {
        overlay.remove();
        if (screen.querySelector('[data-testid="s0-bound-msg"]')) return;
        bindBtn.disabled = true;
        bindBtn.textContent = '已綁定';
        botMsg(chat, '✅ 已在您的雲端硬碟建立『' + M.company.name + '-帳本』', { testid: 's0-bound-msg' });
      }
    }
  }

  /* ==========================================================
     S1 一句話記帳
     ========================================================== */
  function renderS1(screen) {
    var d = DEMO.s1;
    var sent = false;
    var quick = h('div', { 'class': 'quick' },
      h('button', { 'class': 'chip', text: d.text, attrs: { type: 'button' }, on: { click: function () { send(ui.bar.field); } } }));
    var ui = chatScreen(screen, 's1', {
      value: d.text, sendOn: true, sendTestid: 's1-send', quick: quick,
      onSend: function (field) { send(field); }
    });
    var chat = ui.chat;

    botMsg(chat, '想記什麼，直接打一句話就好，例如「' + d.text + '」。');

    function send(field) {
      if (sent) return;
      sent = true;
      meMsg(chat, d.text);
      field.value = '';
      quick.hidden = true;
      ui.bar.send.classList.remove('inputbar__send--on');
      var t = typing(chat);
      later(function () { t.remove(); showConfirm(); }, 600);
    }

    function showConfirm() {
      var catEl = h('span', { testid: 's1-category', text: d.category });
      var confirmBtn = h('button', {
        'class': 'btn btn--primary', testid: 's1-confirm-btn', text: '✓ 正確，記帳',
        attrs: { type: 'button' }, on: { click: confirm }
      });
      var editBtn = h('button', {
        'class': 'btn btn--ghost', testid: 's1-edit-btn', text: '修改科目',
        attrs: { type: 'button' }, on: { click: function () { picker.hidden = false; scrollDown(chat); } }
      });
      var chips = d.categoryOptions.map(function (name) {
        return h('button', {
          'class': 'chip', testid: 's1-category-option', text: name,
          attrs: { type: 'button', 'aria-pressed': String(name === d.category) },
          on: { click: function () { pick(name); } }
        });
      });
      var picker = h('div', { 'class': 'card__picker', attrs: { hidden: '' } }, [
        h('p', { 'class': 'card__picker-label', text: '選擇正確的科目' }),
        h('div', { 'class': 'chips' }, chips)
      ]);

      botMsg(chat, card({ testid: 's1-confirm-card' }, [
        cardHero('AI 判斷結果', '請確認這筆記帳', true),
        h('dl', { 'class': 'card__body card__rows' }, [
          row('日期', h('span', { 'class': 'num', text: d.date })),
          row('類型', h('span', { 'class': 'tag tag--expense', text: '支出' })),
          row('金額', money(d.amount), 'card__row--total'),
          row('科目', catEl),
          row('帳戶', h('span', { text: accountName(d.accountId) })),
          row('對象', h('span', { text: d.counterparty }))
        ]),
        h('div', { 'class': 'card__foot' }, [confirmBtn, editBtn]),
        picker
      ]));

      function pick(name) {
        catEl.textContent = name;
        chips.forEach(function (c) { c.setAttribute('aria-pressed', String(c.textContent === name)); });
        var dd = catEl.parentNode;
        dd.classList.remove('flash');
        void dd.offsetWidth;
        dd.classList.add('flash');
      }

      function confirm() {
        if (confirmBtn.disabled) return;
        confirmBtn.disabled = true;
        confirmBtn.textContent = '已記帳';
        botMsg(chat, '已記帳 ✅ 今日支出累計 ' + C.fmtMoney(d.amount), { testid: 's1-done-msg' });
      }
    }
  }

  /* ==========================================================
     S2 拍收據記帳
     ========================================================== */
  function renderS2(screen) {
    var d = DEMO.s2;
    var total = d.items.reduce(function (s, it) { return s + it.amount; }, 0);
    var shot = false;
    var ui = chatScreen(screen, 's2', {
      cameraHot: true, cameraTestid: 's2-camera',
      onCamera: function () { snap(); }
    });
    var chat = ui.chat;

    botMsg(chat, '紙本收據也可以記！點下方相機拍一張，我來幫您辨識 📷');

    function receiptPhoto() {
      return h('div', { 'class': 'receipt-photo', attrs: { role: 'img', 'aria-label': '收據照片' } },
        h('div', { 'class': 'receipt' }, [
          h('div', { 'class': 'receipt__shop', text: d.shop }),
          h('div', { text: '統一發票 ' + d.invoiceNo }),
          h('div', { text: d.date }),
          h('div', { 'class': 'receipt__nowrap', text: '賣方統編 ' + d.taxId }),
          h('div', { 'class': 'receipt__dash' })
        ].concat(d.items.map(function (it) {
          return h('div', { 'class': 'receipt__row' }, [h('span', { text: it.name }), h('span', { text: C.fmtMoney(it.amount) })]);
        })).concat([
          h('div', { 'class': 'receipt__dash' }),
          h('div', { 'class': 'receipt__row receipt__total' }, [h('span', { text: '總計' }), h('span', { text: C.fmtMoney(total) })]),
          h('div', { 'class': 'receipt__barcode' })
        ])));
    }

    function snap() {
      if (shot) return;
      shot = true;
      ui.bar.el.querySelector('.inputbar__icon--hot').classList.remove('inputbar__icon--hot');
      meMsg(chat, receiptPhoto());
      var t = typing(chat);
      later(function () { t.remove(); showOcr(); }, 800);
    }

    function showOcr() {
      var btn = h('button', {
        'class': 'btn btn--primary btn--block', testid: 's2-confirm-btn', text: '✓ 記帳並歸檔憑證',
        attrs: { type: 'button' }, on: { click: confirm }
      });
      botMsg(chat, card({ testid: 's2-ocr-card' }, [
        cardHero('AI 辨識完成', '收據辨識結果', true),
        h('dl', { 'class': 'card__body card__rows' }, [
          row('店家', h('span', { text: d.shop })),
          row('日期', h('span', { 'class': 'num', text: d.date })),
          row('金額', money(total), 'card__row--total'),
          h('div', { 'class': 'card__divider' }),
          row('發票號碼', h('span', { 'class': 'num', text: d.invoiceNo })),
          row('統編', h('span', { 'class': 'num', text: d.taxId })),
          row('AI 建議科目', h('span', { 'class': 'tag', text: d.category }))
        ]),
        h('div', { 'class': 'card__foot' }, btn)
      ]));

      function confirm() {
        if (btn.disabled) return;
        btn.disabled = true;
        btn.textContent = '已記帳並歸檔';
        botMsg(chat, '已記帳 ✅ 憑證照片已存入您雲端硬碟的『憑證』資料夾', { testid: 's2-done-msg' });
      }
    }
  }

  /* ==========================================================
     S3 月報推播 → 儀表板
     ========================================================== */
  function seriesChart(series) {
    var W = 320, H = 190, L = 34, R = 4, T = 10, B = 26;
    var max = 0;
    series.forEach(function (s) { max = Math.max(max, s.income, s.expense); });
    var step = 100000;
    var top = Math.max(step, Math.ceil(max / step) * step);
    var pw = W - L - R, ph = H - T - B;
    var gw = pw / series.length, bw = Math.min(9, (gw - 4) / 2);
    var y = function (v) { return T + ph - (v / top) * ph; };
    var out = ['<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="近 12 個月營收與支出">'];
    for (var g = 0; g <= top; g += step) {
      out.push('<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(g) + '" y2="' + y(g) + '" stroke="var(--chart-grid)" stroke-width="1"/>');
      out.push('<text x="' + (L - 5) + '" y="' + (y(g) + 3) + '" font-size="9" text-anchor="end">' + (g / 10000) + '萬</text>');
    }
    series.forEach(function (s, i) {
      var cx = L + gw * i + gw / 2;
      [['income', s.income, cx - bw - 0.5, 'var(--chart-income)'], ['expense', s.expense, cx + 0.5, 'var(--chart-expense)']].forEach(function (b) {
        var hgt = (b[1] / top) * ph;
        out.push('<rect data-testid="s3-series-bar" data-month="' + esc(s.month) + '" data-kind="' + b[0] + '" data-value="' + b[1] +
          '" x="' + b[2].toFixed(2) + '" y="' + (T + ph - hgt).toFixed(2) + '" width="' + bw.toFixed(2) + '" height="' + hgt.toFixed(2) +
          '" rx="2" fill="' + b[3] + '"><title>' + esc(C.fmtMonth(s.month)) + (b[0] === 'income' ? ' 營收 ' : ' 支出 ') + esc(C.fmtMoney(b[1])) + '</title></rect>');
      });
      var isReport = s.month === REPORT_MONTH;
      out.push('<text x="' + cx + '" y="' + (H - 9) + '" font-size="9" text-anchor="middle"' + (isReport ? ' font-weight="700" style="fill:var(--text)"' : '') + '>' + monthNum(s.month) + '月</text>');
    });
    out.push('</svg>');
    return svg(out.join(''));
  }

  function renderS3(screen) {
    var ui = chatScreen(screen, 's3', { value: '' });
    var chat = ui.chat;
    var sum = C.monthlySummary(M, REPORT_MONTH);
    var series = C.monthlySeries(M);
    var idx = series.map(function (s) { return s.month; }).indexOf(REPORT_MONTH);
    var prev = idx > 0 ? series[idx - 1] : null;
    var mNum = monthNum(REPORT_MONTH);

    var summaryText = '本月淨利 ' + C.fmtMoney(sum.net);
    if (prev) {
      var diff = sum.income - prev.income;
      summaryText += diff === 0
        ? '，營收與 ' + monthNum(prev.month) + ' 月持平'
        : '，營收比 ' + monthNum(prev.month) + ' 月' + (diff > 0 ? '增加 ' : '減少 ') + C.fmtMoney(Math.abs(diff));
    }
    if (sum.top5.length) summaryText += '；最大支出為「' + sum.top5[0].name + '」。';
    else summaryText += '。';

    botMsg(chat, card({ testid: 's3-push-card' }, [
      cardHero('每月 1 日自動推播', '📊 ' + mNum + ' 月月報'),
      h('div', { 'class': 'card__body' }, [
        h('div', { 'class': 'push-kpis' }, [
          h('div', { 'class': 'push-kpi' }, [h('div', { 'class': 'push-kpi__label', text: '營收' }), h('div', { 'class': 'push-kpi__value num', text: C.fmtMoney(sum.income) })]),
          h('div', { 'class': 'push-kpi' }, [h('div', { 'class': 'push-kpi__label', text: '支出' }), h('div', { 'class': 'push-kpi__value num', text: C.fmtMoney(sum.expense) })]),
          h('div', { 'class': 'push-kpi push-kpi--wide' }, [h('div', { 'class': 'push-kpi__label', text: '毛利率' }), h('div', { 'class': 'push-kpi__value num', text: C.fmtPct(sum.grossMargin, 1) })])
        ]),
        h('p', { 'class': 'card__text', text: summaryText })
      ]),
      h('div', { 'class': 'card__foot' },
        h('button', { 'class': 'btn btn--primary btn--block', testid: 's3-open-liff', text: '看完整報表', attrs: { type: 'button' }, on: { click: openDashboard } }))
    ]));

    function openDashboard() {
      var topMax = sum.top5.length ? sum.top5[0].amount : 1;
      liffPage(screen, C.fmtMonth(REPORT_MONTH) + ' 財務報表', [
        h('div', null, [
          h('p', { 'class': 'lead', text: M.company.name }),
          h('p', { 'class': 'lead-sub', text: C.fmtMonth(REPORT_MONTH) + '・資料來源：您的 Google 帳本' })
        ]),
        h('div', { 'class': 'kpis' }, [
          kpi('本月營收', sum.income, 's3-income'),
          kpi('本月支出', sum.expense, 's3-expense'),
          kpi('本月淨利', sum.net, 's3-net', 'kpi--net' + (sum.net < 0 ? ' is-neg' : ''))
        ]),
        panel('毛利', '營收 − 變動成本', [
          h('div', { 'class': 'duo' }, [
            h('div', null, [h('div', { 'class': 'duo__label', text: '毛利' }), h('div', { 'class': 'duo__value num', testid: 's3-gross-profit', text: C.fmtMoney(sum.grossProfit) })]),
            h('div', null, [h('div', { 'class': 'duo__label', text: '毛利率' }), h('div', { 'class': 'duo__value num', testid: 's3-gross-margin', text: C.fmtPct(sum.grossMargin, 1) })])
          ])
        ]),
        panel('前 5 大支出科目', null, [
          h('ol', { 'class': 'bars' }, sum.top5.map(function (t) {
            var pct = Math.max(2, Math.round((t.amount / topMax) * 100));
            return h('li', { 'class': 'bars__item', testid: 's3-top5-item' }, [
              h('span', { 'class': 'bars__name', testid: 's3-top5-name', text: t.name }),
              h('span', { 'class': 'bars__amount num', testid: 's3-top5-amount', text: C.fmtMoney(t.amount) }),
              h('span', { 'class': 'bars__track' }, h('span', { 'class': 'bars__fill', attrs: { style: 'width:' + pct + '%' } }))
            ]);
          }))
        ]),
        panel('近 12 個月營收與支出', null, [
          h('div', { 'class': 'legend' }, [
            h('span', null, [h('i', { attrs: { style: 'background:var(--chart-income)' } }), '營收']),
            h('span', null, [h('i', { attrs: { style: 'background:var(--chart-expense)' } }), '支出'])
          ]),
          seriesChart(series)
        ])
      ]);
    }

    function kpi(label, n, testid, cls) {
      return h('div', { 'class': 'kpi' + (cls ? ' ' + cls : '') }, [
        h('div', { 'class': 'kpi__label', text: label }),
        h('div', { 'class': 'kpi__value num', testid: testid, text: C.fmtMoney(n) })
      ]);
    }
  }

  /* ==========================================================
     S4 損益平衡點
     ========================================================== */
  function renderS4(screen) {
    var ui = chatScreen(screen, 's4', { value: '' });
    var chat = ui.chat;
    var defs = C.breakEvenDefaults(M, REPORT_MONTH);
    var actual = C.monthlySummary(M, REPORT_MONTH).income;
    var mNum = monthNum(REPORT_MONTH);

    botMsg(chat, card({}, [
      cardHero('損益平衡試算', '每月要做多少生意才不虧錢？', true),
      h('div', { 'class': 'card__body' }, h('p', { 'class': 'card__text', text: '我用 ' + mNum + ' 月的帳本幫您算好了，可以拖動滑桿試試看不同情境。' })),
      h('div', { 'class': 'card__foot' }, h('button', { 'class': 'btn btn--primary btn--block', text: '打開試算', attrs: { type: 'button' }, on: { click: open } }))
    ]));

    open();

    function open() {
      var fixedIn = h('input', { testid: 's4-fixed-input', attrs: { type: 'range', min: '100000', max: '500000', step: '1000', 'aria-label': '每月固定成本' } });
      var rateIn = h('input', { testid: 's4-rate-input', attrs: { type: 'range', min: '10', max: '80', step: '1', 'aria-label': '變動成本率' } });
      fixedIn.value = String(defs.fixedCost);
      rateIn.value = String(defs.variableRate);

      var fixedVal = h('span', { 'class': 'slider__val num' });
      var rateVal = h('span', { 'class': 'slider__val num' });
      var bepEl = h('div', { 'class': 'bep-hero__value num', testid: 's4-bep' });
      var marginEl = h('span', { 'class': 'stat-row__value num', testid: 's4-margin' });
      var marginTag = h('span', { 'class': 'margin-tag' });
      var fill = h('div', { 'class': 'progress__fill' });
      var mark = h('div', { 'class': 'progress__mark' });
      var statusEl = h('p', { 'class': 'lead-sub' });

      liffPage(screen, '損益平衡試算', [
        h('div', null, [
          h('p', { 'class': 'lead', text: '每月要做多少生意才不虧錢？' }),
          h('p', { 'class': 'lead-sub', text: '以 ' + C.fmtMonth(REPORT_MONTH) + ' 帳本為基準，拖動滑桿即時試算' })
        ]),
        h('section', { 'class': 'panel' }, [
          h('div', { 'class': 'bep-hero' }, [
            h('div', { 'class': 'bep-hero__label', text: '損益平衡營業額（每月）' }),
            bepEl,
            statusEl
          ]),
          h('div', { 'class': 'progress' }, [
            h('div', { 'class': 'progress__track' }, [fill, mark]),
            h('div', { 'class': 'progress__legend' }, [h('span', { text: mNum + ' 月實際營收' }), h('span', { text: '▏平衡點' })])
          ]),
          h('div', { 'class': 'stat-rows' }, [
            h('div', { 'class': 'stat-row' }, [h('span', { 'class': 'stat-row__label', text: mNum + ' 月實際營收' }), money(actual, 's4-actual', 'stat-row__value')]),
            h('div', { 'class': 'stat-row' }, [h('span', { 'class': 'stat-row__label', text: '安全邊際' }), h('span', null, [marginTag, marginEl])])
          ])
        ]),
        h('section', { 'class': 'panel' }, [
          h('div', { 'class': 'slider' }, [
            h('label', { 'class': 'slider__head' }, [h('span', { text: '每月固定成本' }), fixedVal]),
            fixedIn,
            h('div', { 'class': 'slider__scale' }, [h('span', { text: C.fmtMoney(100000) }), h('span', { text: C.fmtMoney(500000) })])
          ]),
          h('div', { 'class': 'slider' }, [
            h('label', { 'class': 'slider__head' }, [h('span', { text: '變動成本率' }), rateVal]),
            rateIn,
            h('div', { 'class': 'slider__scale' }, [h('span', { text: C.fmtPct(10, 0) }), h('span', { text: C.fmtPct(80, 0) })])
          ]),
          h('button', {
            'class': 'btn btn--link', text: '↺ 回到 ' + mNum + ' 月實際值', attrs: { type: 'button' },
            on: { click: function () { fixedIn.value = String(defs.fixedCost); rateIn.value = String(defs.variableRate); update(); } }
          })
        ]),
        disclaimer('s4-disclaimer')
      ]);

      ['input', 'change'].forEach(function (ev) {
        fixedIn.addEventListener(ev, update);
        rateIn.addEventListener(ev, update);
      });
      update();

      function update() {
        var F = parseInt(fixedIn.value, 10);
        var r = parseInt(rateIn.value, 10);
        fixedVal.textContent = C.fmtMoney(F);
        rateVal.textContent = C.fmtPct(r, 0);
        var bep = C.breakEven(F, r);
        if (bep === null) {
          bepEl.textContent = '無法達成';
          marginEl.textContent = '—';
          marginEl.setAttribute('data-sign', 'neg');
          marginTag.textContent = '還差';
          marginTag.className = 'margin-tag is-neg';
          statusEl.textContent = '變動成本率過高，賣越多虧越多';
          fill.style.width = '100%';
          fill.className = 'progress__fill is-neg';
          mark.hidden = true;
          return;
        }
        var margin = actual - bep;
        var pos = margin >= 0;
        bepEl.textContent = C.fmtMoney(bep);
        marginEl.textContent = C.fmtMoney(margin);
        marginEl.setAttribute('data-sign', pos ? 'pos' : 'neg');
        marginTag.textContent = pos ? '高出' : '還差';
        marginTag.className = 'margin-tag ' + (pos ? 'is-pos' : 'is-neg');
        statusEl.textContent = pos ? mNum + ' 月營收已超過平衡點 👍' : mNum + ' 月營收還沒達到平衡點';
        var scale = Math.max(actual, bep) * 1.15;
        fill.style.width = (actual / scale * 100) + '%';
        fill.className = 'progress__fill' + (pos ? '' : ' is-neg');
        mark.hidden = false;
        mark.style.left = (bep / scale * 100) + '%';
      }
    }
  }

  /* ==========================================================
     S5 現金流預測與預警
     ========================================================== */
  function forecastChart(rows, safety) {
    var W = 320, H = 200, L = 10, R = 10, T = 22, B = 26;
    var vals = rows.map(function (r) { return r.endCash; }).concat([safety]);
    var max = Math.max.apply(null, vals) * 1.15;
    var min = Math.min(0, Math.min.apply(null, vals));
    var pw = W - L - R, ph = H - T - B;
    var x = function (i) { return L + pw * (i + 0.5) / rows.length; };
    var y = function (v) { return T + ph - ((v - min) / (max - min)) * ph; };
    var ys = y(safety);
    var out = ['<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="未來 6 個月月底現金">'];
    out.push('<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(min) + '" y2="' + y(min) + '" stroke="var(--chart-grid)"/>');
    out.push('<rect x="' + L + '" y="' + ys + '" width="' + pw + '" height="' + Math.max(0, y(min) - ys) + '" fill="var(--alert-red-soft)" opacity=".6"/>');
    out.push('<line x1="' + L + '" x2="' + (W - R) + '" y1="' + ys + '" y2="' + ys + '" stroke="var(--alert-red)" stroke-width="1.5" stroke-dasharray="5 4"/>');
    out.push('<text x="' + (W - R) + '" y="' + (ys - 5) + '" font-size="9" text-anchor="end" style="fill:var(--alert-red)">安全水位 ' + esc(C.fmtMoney(safety)) + '</text>');
    var pts = rows.map(function (r, i) { return x(i).toFixed(1) + ',' + y(r.endCash).toFixed(1); }).join(' ');
    out.push('<polyline points="' + pts + '" fill="none" stroke="var(--chart-line)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>');
    rows.forEach(function (r, i) {
      var below = r.belowSafety === true;
      out.push('<circle data-testid="s5-chart-point" data-month="' + esc(r.month) + '" data-below="' + (below ? 'true' : 'false') + '" cx="' + x(i).toFixed(1) +
        '" cy="' + y(r.endCash).toFixed(1) + '" r="' + (below ? 6 : 4.5) + '" fill="' + (below ? 'var(--alert-red)' : 'var(--surface)') +
        '" stroke="' + (below ? 'var(--surface)' : 'var(--chart-line)') + '" stroke-width="2.5"><title>' + esc(C.fmtMonth(r.month)) + ' ' + esc(C.fmtMoney(r.endCash)) + '</title></circle>');
      if (below) {
        var ly = y(r.endCash) + 18;
        out.push('<text x="' + x(i).toFixed(1) + '" y="' + ly.toFixed(1) + '" font-size="9.5" font-weight="700" text-anchor="middle" style="fill:var(--alert-red)">' + esc(C.fmtMoney(r.endCash)) + '</text>');
      }
      out.push('<text x="' + x(i).toFixed(1) + '" y="' + (H - 8) + '" font-size="9.5" text-anchor="middle"' + (below ? ' font-weight="700" style="fill:var(--alert-red)"' : '') + '>' + monthNum(r.month) + '月</text>');
    });
    out.push('</svg>');
    return svg(out.join(''));
  }

  function renderS5(screen) {
    var ui = chatScreen(screen, 's5', { value: '' });
    var chat = ui.chat;
    var alert = C.firstAlert(M);
    var safety = M.company.safetyCash;

    var openBtn = h('button', {
      'class': 'btn ' + (alert ? 'btn--danger' : 'btn--primary') + ' btn--block', testid: 's5-open-liff', text: '看現金流預測',
      attrs: { type: 'button' }, on: { click: openForecast }
    });
    var text = alert
      ? '⚠️ 現金流預警：預估 ' + C.fmtMonth(alert.month) + '底現金 ' + C.fmtMoney(alert.endCash) + '，低於安全水位 ' + C.fmtMoney(safety) + '。主因：' + alert.reason + '。'
      : '✅ 未來 6 個月月底現金都在安全水位 ' + C.fmtMoney(safety) + ' 以上。';
    botMsg(chat, card({ testid: 's5-alert-card', extraClass: alert ? 'card--alert' : '' }, [
      h('div', { 'class': 'card__body' }, [
        h('div', { 'class': 'card__eyebrow', text: '現金流推播' }),
        h('p', { 'class': 'alert-text', text: text })
      ]),
      h('div', { 'class': 'card__foot' }, openBtn)
    ]));

    function openForecast() {
      var rows = C.cashForecast(M);
      liffPage(screen, '現金流預測', [
        h('section', { 'class': 'panel' }, [
          h('div', { 'class': 'duo__label', text: '目前現金（' + M.company.periodEnd + ' 各帳戶合計）' }),
          h('div', { 'class': 'cash-hero__value num', testid: 's5-current-cash', text: C.fmtMoney(C.currentCash(M)) }),
          h('p', { 'class': 'lead-sub', text: '安全水位 ' + C.fmtMoney(safety) })
        ]),
        panel('未來 6 個月月底現金', null, [forecastChart(rows, safety)]),
        h('section', { 'class': 'panel panel--table' }, [
          h('h3', { 'class': 'panel__h' }, ['每月預估']),
          h('table', { 'class': 'ftable' }, [
            h('thead', null, h('tr', null, ['月份', '預計流入', '預計流出', '月底現金'].map(function (t) { return h('th', { text: t }); }))),
            h('tbody', null, rows.map(function (r) {
              return h('tr', { testid: 's5-row', 'class': r.belowSafety ? 'is-below' : '' }, [
                h('td', { testid: 's5-month', text: C.fmtMonth(r.month) }),
                moneyCell('s5-inflow', r.inflow),
                moneyCell('s5-outflow', r.outflow),
                moneyCell('s5-endcash', r.endCash)
              ]);
            }))
          ])
        ]),
        panel('建議動作', null, [
          h('ol', { 'class': 'actions' }, DEMO.actions.map(function (a, i) {
            return h('li', null, [h('span', { 'class': 'actions__n', text: String(i + 1) }), h('span', { text: a })]);
          })),
          h('a', { 'class': 'actions__link', text: '週轉金怎麼準備？看財務長的下一步 →', attrs: { href: '#s6' } })
        ]),
        disclaimer('s5-disclaimer')
      ]);
    }
  }

  /* ==========================================================
     S6 下一步：銀行端與政府端
     ========================================================== */
  function renderS6(screen) {
    var page = h('div', { 'class': 'page' }, [
      h('h2', { 'class': 'page__h', text: '財務長的下一步（第二期）' }),
      h('p', { 'class': 'page__sub', text: '從記帳延伸到銀行端與政府端，幫您準備好融資與補助。' })
    ].concat(DEMO.nextCards.map(function (c, i) {
      return h('article', { 'class': 'fcard' + (c.fix ? ' fcard--hl' : ''), testid: 's6-card', attrs: { style: 'animation-delay:' + (i * 60) + 'ms' } }, [
        h('span', { 'class': 'fcard__icon' }, icon(c.icon)),
        h('div', { 'class': 'fcard__main' }, [
          h('div', { 'class': 'fcard__code', text: c.code }),
          h('h3', { 'class': 'fcard__title', text: c.title }),
          h('p', { 'class': 'fcard__desc', text: c.desc }),
          c.fix ? h('p', { 'class': 'fcard__fix', text: c.fix }) : null,
          c.disclaimer ? disclaimer('s6-disclaimer') : null
        ])
      ]);
    })));
    append(screen, [lineHeader(), page, demoBar('s6')]);
  }

  /* ---------- 路由 ---------- */
  var RENDER = { s0: renderS0, s1: renderS1, s2: renderS2, s3: renderS3, s4: renderS4, s5: renderS5, s6: renderS6 };

  function indexOf(id) {
    for (var i = 0; i < STEPS.length; i++) if (STEPS[i].id === id) return i;
    return 0;
  }
  function currentId() {
    var id = (location.hash || '').replace('#', '');
    return RENDER[id] ? id : 's0';
  }
  function go(id) {
    if (currentId() === id && location.hash === '#' + id) show(id);
    else location.hash = id;
  }

  function show(id) {
    clearTimers();
    var screens = document.querySelectorAll('.screen');
    Array.prototype.forEach.call(screens, function (s) {
      var on = s.getAttribute('data-screen') === id;
      s.textContent = '';
      s.hidden = !on;
      if (on) RENDER[id](s);
    });
    var name = document.getElementById('presenter-name');
    if (name) name.textContent = id.toUpperCase() + '　' + STEPS[indexOf(id)].name;
    Array.prototype.forEach.call(document.querySelectorAll('.presenter__step'), function (b) {
      if (b.getAttribute('data-nav') === id) b.setAttribute('aria-current', 'step');
      else b.removeAttribute('aria-current');
    });
  }

  function buildPresenter() {
    var nav = document.getElementById('presenter-steps');
    if (!nav) return;
    STEPS.forEach(function (s) {
      nav.appendChild(h('button', {
        'class': 'presenter__step', attrs: { type: 'button', 'data-nav': s.id },
        on: { click: function () { go(s.id); } }
      }, [h('span', { 'class': 'presenter__step-id', text: s.id.toUpperCase() }), s.name]));
    });
  }

  document.addEventListener('keydown', function (e) {
    var tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    var i = indexOf(currentId());
    if (e.key === 'ArrowRight' && i < STEPS.length - 1) go(STEPS[i + 1].id);
    if (e.key === 'ArrowLeft' && i > 0) go(STEPS[i - 1].id);
  });
  window.addEventListener('hashchange', function () { show(currentId()); });

  buildPresenter();
  show(currentId());
})();
