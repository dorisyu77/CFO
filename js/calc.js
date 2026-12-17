/* LINE 記帳財務長 MVP —— 計算模組（demo-script §4、§7）
 * 不依賴 DOM；瀏覽器掛在 window.Calc，Node 掛在 globalThis.Calc。
 * 金額一律整數；四捨五入一律 half-up 且用整數運算（不用 toFixed／浮點除法後 round）。
 * 月份歸屬一律 date.slice(0,7)，不用 new Date()。
 */
(function (root) {
  'use strict';

  var MINUS = '−'; // U+2212「−」

  function ym(dateStr) { return String(dateStr).slice(0, 7); }

  function addMonths(month, n) {
    var y = parseInt(month.slice(0, 4), 10);
    var m = parseInt(month.slice(5, 7), 10) - 1 + n;
    y += Math.floor(m / 12);
    m = ((m % 12) + 12) % 12;
    return y + '-' + (m < 9 ? '0' : '') + (m + 1);
  }

  function catMap(data) {
    var map = {};
    (data.categories || []).forEach(function (c) { map[c.id] = c; });
    return map;
  }

  // half-up 整數除法：round(num / den)，num ≥ 0、den > 0
  function divHalfUp(num, den) {
    return Math.floor((num * 2 + den) / (den * 2));
  }

  function monthlySummary(data, month) {
    var cats = catMap(data);
    var income = 0, expense = 0, variableCost = 0, fixedCost = 0;
    var byCat = {};
    (data.transactions || []).forEach(function (t) {
      if (ym(t.date) !== month) return;
      if (t.type === 'income') {
        income += t.amount;
      } else if (t.type === 'expense') {
        expense += t.amount;
        var c = cats[t.categoryId];
        var ct = c ? c.costType : null;
        if (ct === 'variable') variableCost += t.amount;
        else if (ct === 'fixed') fixedCost += t.amount;
        byCat[t.categoryId] = (byCat[t.categoryId] || 0) + t.amount;
      }
    });
    var grossProfit = income - variableCost;
    var grossMargin = 0;
    if (income > 0) {
      var a = Math.abs(grossProfit);
      // floor((毛利×1000×2 + 營收) / (營收×2)) / 10
      var g10 = Math.floor((a * 1000 * 2 + income) / (income * 2));
      grossMargin = (grossProfit < 0 ? -g10 : g10) / 10;
    }
    var top5 = Object.keys(byCat).map(function (id) {
      return { categoryId: id, name: cats[id] ? cats[id].name : id, amount: byCat[id] };
    }).sort(function (x, y) {
      if (y.amount !== x.amount) return y.amount - x.amount;
      return x.categoryId < y.categoryId ? -1 : (x.categoryId > y.categoryId ? 1 : 0);
    }).slice(0, 5);
    return {
      month: month, income: income, expense: expense, net: income - expense,
      variableCost: variableCost, fixedCost: fixedCost,
      grossProfit: grossProfit, grossMargin: grossMargin, top5: top5
    };
  }

  function periodMonths(data) {
    var start = ym(data.company.periodStart);
    var end = ym(data.company.periodEnd);
    var out = [];
    for (var m = start; m <= end && out.length < 120; m = addMonths(m, 1)) out.push(m);
    return out;
  }

  function monthlySeries(data) {
    return periodMonths(data).map(function (m) {
      var s = monthlySummary(data, m);
      return { month: m, income: s.income, expense: s.expense };
    });
  }

  function breakEvenDefaults(data, month) {
    var s = monthlySummary(data, month);
    var rate = s.income > 0 ? divHalfUp(s.variableCost * 100, s.income) : 0;
    return { fixedCost: s.fixedCost, variableRate: rate };
  }

  // floor((F×100 + (100−r) − 1) / (100−r))；r ≥ 100 → null
  function breakEven(fixedCost, variableRate) {
    var F = Number(fixedCost), r = Number(variableRate);
    if (r >= 100) return null;
    var d = 100 - r;
    return Math.floor((F * 100 + d - 1) / d);
  }

  function currentCash(data) {
    var total = 0;
    (data.accounts || []).forEach(function (a) { total += a.openingBalance || 0; });
    (data.transactions || []).forEach(function (t) {
      if (t.type === 'income') total += t.amount;
      else if (t.type === 'expense') total -= t.amount;
    });
    return total;
  }

  function cashForecast(data) {
    var safety = data.company.safetyCash;
    var prev = currentCash(data);
    var out = [];
    for (var i = 1; i <= 6; i++) {
      var m = addMonths(data.company.reportMonth, i);
      var inflow = 0, outflow = 0;
      (data.scheduled || []).forEach(function (s) {
        if (s.month !== m) return;
        if (s.type === 'inflow') inflow += s.amount;
        else if (s.type === 'outflow') outflow += s.amount;
      });
      var endCash = prev + inflow - outflow;
      out.push({ month: m, inflow: inflow, outflow: outflow, endCash: endCash, belowSafety: endCash < safety });
      prev = endCash;
    }
    return out;
  }

  function firstAlert(data) {
    var rows = cashForecast(data);
    for (var i = 0; i < rows.length; i++) {
      if (rows[i].belowSafety) {
        var reasons = data.forecastReasons || {};
        return { month: rows[i].month, endCash: rows[i].endCash, reason: reasons[rows[i].month] || '' };
      }
    }
    return null;
  }

  function groupThousands(intStr) {
    return intStr.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  }

  function fmtMoney(n) {
    var v = Number(n);
    var neg = v < 0;
    var s = groupThousands(String(Math.abs(Math.trunc(v))));
    return (neg ? MINUS : '') + 'NT$ ' + s;
  }

  // x 為百分數（42.3），固定 digits 位小數；x 應已依 §4 四捨五入
  function fmtPct(x, digits) {
    var dg = digits == null ? 0 : digits;
    var v = Number(x);
    var neg = v < 0;
    var scale = Math.pow(10, dg);
    var scaled = Math.round(Math.abs(v) * scale); // 只用於消除浮點誤差（值已是 dg 位）
    var ip = Math.floor(scaled / scale);
    var fp = String(scaled - ip * scale);
    while (fp.length < dg) fp = '0' + fp;
    return (neg && scaled !== 0 ? MINUS : '') + ip + (dg > 0 ? '.' + fp : '') + '%';
  }

  function fmtMonth(month) {
    var y = parseInt(month.slice(0, 4), 10);
    var m = parseInt(month.slice(5, 7), 10);
    return y + ' 年 ' + m + ' 月';
  }

  root.Calc = {
    monthlySummary: monthlySummary,
    monthlySeries: monthlySeries,
    breakEvenDefaults: breakEvenDefaults,
    breakEven: breakEven,
    currentCash: currentCash,
    cashForecast: cashForecast,
    firstAlert: firstAlert,
    fmtMoney: fmtMoney,
    fmtPct: fmtPct,
    fmtMonth: fmtMonth
  };
})(typeof window !== 'undefined' ? window : globalThis);
