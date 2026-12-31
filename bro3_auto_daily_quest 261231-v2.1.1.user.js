
// ==UserScript==
// @name         bro3_auto_daily_quest 共用版
// @namespace    https://gist.github.com/RAPT21/
// @version      261231-v2.1.1
// @description  ブラウザ三国志 繰り返しクエスト自動化（公式・Y鯖共用） 261231-v2.1.1
// @author       RAPT
// @match        *://*.3gokushi.jp/village.php*
// @match        *://*.3gokushi.jp/quest/*
// @match        *://*.3gokushi.jp/card/tab_edit.php*
// @match        *://*.mbga-platform.jp/*
// @exclude      http://*.3gokushi.jp/maintenance*
// @exclude      https://*.3gokushi.jp/maintenance*
// @require      https://ajax.googleapis.com/ajax/libs/jquery/3.2.1/jquery.min.js
// @connect      3gokushi.jp
// @connect      mbga-platform.jp
// @grant        unsafeWindow
// @grant        GM_xmlhttpRequest
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// ==/UserScript==
// 統合元：公式 261208-v2.0.56 / Y鯖 261207-v2.0.62
// 公式はトップ画面のみで起動。Y鯖はmainframe・署名付き通信を使用。

(function () {
    var UNIFIED_VERSION = "261231-v2.1.1";
    var hostWindow = typeof unsafeWindow === 'undefined' ? window : unsafeWindow;
    // 手動確認専用。ゲームに通信せず、起動中の文書だけを見る。
    function checkStartup() {
        var result = ['自動デイリークエ ' + UNIFIED_VERSION, 'Tampermonkey：読み込み済み'];
        try {
            var y = /(^|\.)mbga-platform\.jp$/i.test(window.location.hostname);
            var frame = y && document.getElementById('mainframe');
            var doc = frame ? frame.contentDocument : document;
            var win = frame ? frame.contentWindow : hostWindow;
            result.push(y ? 'Y鯖' + (frame ? '（mainframe）' : '（直接）') : '公式鯖' + (window.top === window.self ? '（親画面）' : '（フレーム内）'));
            result.push('jQuery：' + (typeof scriptJQuery === 'function' ? 'あり' : 'なし'));
            if (!doc) { result.push('ゲーム画面：未取得'); }
            else {
                var loc = y ? (typeof win.getLocation === 'function' && win.getLocation()) : window.location;
                result.push('ページ：' + (loc && loc.pathname || '未取得'));
                if (y) {
                    result.push('ゲーム枠：' + (doc.getElementById('container') ? 'あり' : 'なし'));
                    result.push('Y鯖の通信機能：' + (typeof win.loadPage === 'function' &&
                        win.j11$ && typeof win.j11$.ajax === 'function' ? 'あり' : '未取得'));
                    if (doc.documentElement.hasAttribute('data-auto-daily-y-error')) result.push('Y鯖の初期化エラーあり');
                }
                result.push('サイドバー：' + (doc.querySelector('[class="sideBox"]') ? '一致' : doc.querySelector('.sideBox') ? '複数クラス' : 'なし'));
                result.push('設定リンク：' + (doc.getElementById('Auto_Daily_Quest') ? 'あり' : 'なし'));
            }
        } catch (_) { result.push('画面情報を取得できません'); }
        window.alert(result.join('\n'));
    }
    if (typeof GM_registerMenuCommand === 'function') {
        try { GM_registerMenuCommand('デイリー起動確認 v2.1.1', checkStartup); }
        catch (_) { /* メニュー未対応でも通常の起動を続ける */ }
    }
    var scriptJQuery = jQuery;
    var started = new WeakSet();
    function installY() {
        try {
            var frame = document.getElementById('mainframe');
            var gameWindow = frame ? frame.contentWindow : hostWindow;
            var gameDocument = frame ? frame.contentDocument : document;
            if (!gameDocument || gameDocument.readyState === 'loading' ||
                !gameDocument.getElementById('container') || started.has(gameDocument) ||
                typeof gameWindow.getLocation !== 'function' || typeof gameWindow.loadPage !== 'function' ||
                !gameWindow.j11$ || !gameWindow.j11$.ajax) return;
            var url = new URL(gameWindow.getLocation().href);
            if (!/^[^.]+\.3gokushi\.jp$/i.test(url.hostname) ||
                !(url.pathname === '/village.php' || url.pathname.startsWith('/quest/') ||
                  url.pathname === '/card/tab_edit.php')) return;
            var marker = 'data-auto-daily-y-started';
            if (gameDocument.documentElement.hasAttribute(marker)) return;
            started.add(gameDocument);
            gameDocument.documentElement.setAttribute(marker, UNIFIED_VERSION);
            var active = true, timers = new Set(), requests = new Set();
            function alive() {
                return active && gameWindow.document === gameDocument &&
                    (!frame || (frame.isConnected && frame.contentDocument === gameDocument));
            }
            function clearTimer(id) { window.clearTimeout(id); window.clearInterval(id); timers.delete(id); }
            function stop() {
                if (!active) return;
                active = false; timers.forEach(clearTimer);
                Array.from(requests).forEach(function (r) { r.abort(); });
            }
            function timer(repeat, callback, delay) {
                var args = Array.prototype.slice.call(arguments, 3);
                var id = window[repeat ? 'setInterval' : 'setTimeout'](function () {
                    if (!repeat) timers.delete(id);
                    if (alive()) callback.apply(gameWindow, args); else stop();
                }, delay);
                timers.add(id); return id;
            }
            gameWindow.addEventListener('pagehide', stop, {once:true});
            var guard = window.setInterval(function () {
                if (!alive()) { stop(); window.clearInterval(guard); }
            }, 500);
            function scopedJQuery(selector, context) {
                return scriptJQuery(selector, context === undefined && typeof selector === 'string' ? gameDocument : context);
            }
            Object.keys(scriptJQuery).forEach(function (key) { scopedJQuery[key] = scriptJQuery[key]; });
            scopedJQuery.fn = scriptJQuery.fn;
            scopedJQuery.ajax = function (options) {
                var config = Object.assign({}, options), deferred = scriptJQuery.Deferred();
                var request = deferred.promise(), settled = false, timeout;
                request.status = 0;
                function reject(reason) {
                    if (settled) return;
                    settled = true; window.clearTimeout(timeout); requests.delete(request);
                    deferred.reject(request, reason);
                }
                request.abort = function () { reject('abort'); };
                if (!alive()) { request.abort(); return request; }
                requests.add(request);
                timeout = window.setTimeout(function () { reject('timeout'); }, config.timeout || 15000);
                delete config.xhr;
                config.url = new URL(config.url, gameWindow.getLocation().href).href;
                config.dataType = config.dataType || 'text';
                config.success = function (result) {
                    if (settled) return;
                    if (!alive()) { request.abort(); return; }
                    settled = true; window.clearTimeout(timeout); requests.delete(request);
                    request.status = 200; deferred.resolve(result, 'success', request);
                };
                config.error = function () { reject('error'); };
                try { gameWindow.j11$.ajax(config); } catch (error) { reject('error'); console.error('[自動デイリーY] 通信失敗', error); }
                return request;
            };
            var gameLocation = {};
            ['href','origin','protocol','host','hostname','port','pathname','search','hash'].forEach(function (key) {
                Object.defineProperty(gameLocation, key, {get:function () { return gameWindow.getLocation()[key]; }});
            });
            gameLocation.assign = function (target) { if (alive()) gameWindow.loadPage(new URL(target, gameWindow.getLocation().href).href); };
            function signedGET(options) {
                var request = scopedJQuery.ajax({url:options.url, method:'GET', timeout:options.timeout});
                request.done(function (html) { options.onload({status:request.status, responseText:html, finalUrl:options.url}); });
                request.fail(function (_, reason) {
                    var callback = reason === 'abort' ? options.onabort : reason === 'timeout' ? options.ontimeout : options.onerror;
                    if (callback) callback();
                });
                return request;
            }
            async function signedCancellationFrame(url, signal) {
                if (typeof hostWindow.displayURL !== 'function') throw new Error('Y鯖の画面読み込み機能を取得できません');
                var holder = gameDocument.createElement('div');
                holder.style.cssText = 'position:absolute;top:80px;left:16px;width:90%;height:700px;z-index:2147483647;background:white;border:2px solid #333';
                var initial = gameDocument.createElement('iframe');
                initial.title = '名声クエスト解除'; initial.style.cssText = 'width:100%;height:100%;border:0';
                holder.appendChild(initial); gameDocument.body.appendChild(holder);
                try {
                    // displayURLはiframeを複製してsrcdocを設定するため、置換後のフレームを待つ。
                    hostWindow.displayURL(new URL(url, gameWindow.getLocation().href).href, initial);
                    var deadline = Date.now() + 15000;
                    while (alive() && !signal.aborted && Date.now() < deadline) {
                        var current = holder.querySelector('iframe');
                        var currentDocument = current && current.contentDocument;
                        if (currentDocument && currentDocument.readyState === 'complete' &&
                            currentDocument.querySelector('#questB3_table') &&
                            typeof current.contentWindow.getLocation === 'function') {
                            return { contentDocument: currentDocument, remove: function () { holder.remove(); } };
                        }
                        await new Promise(function (resolve) { window.setTimeout(resolve, 100); });
                    }
                    throw new Error(signal.aborted || !alive() ? '画面移動により解除を中止しました' : '解除用のクエスト一覧が読み込まれませんでした');
                } catch (error) { holder.remove(); throw error; }
            }
            try {
                runInGame(gameWindow, gameDocument, gameLocation, scopedJQuery, signedGET,
                    timer.bind(null,false), timer.bind(null,true), clearTimer, clearTimer,
                    gameWindow.sessionStorage, signedCancellationFrame, true);
                console.info('[自動デイリーY] 起動 ' + UNIFIED_VERSION + ' ' + url.pathname);
            } catch (error) {
                stop(); gameDocument.documentElement.setAttribute('data-auto-daily-y-error', error.message);
                console.error('[自動デイリーY] 初期化失敗', error);
            }
        } catch (error) { console.warn('[自動デイリーY] フレーム確認失敗', error); }
    }
    // 公式鯖専用：通常の同一オリジンiframe。Y鯖は上記displayURL経由。
    function officialCancellationFrame(url, signal) {
        return new Promise(function (resolve, reject) {
            if (signal.aborted) { reject(new Error('解除を中止しました')); return; }
            var frame = document.createElement('iframe');
            frame.title = '名声クエスト解除';
            frame.style.cssText = 'position:fixed;inset:8vh 5vw;width:90vw;height:84vh;z-index:2147483647;background:white;border:2px solid #333';
            var timeout = window.setTimeout(function () { fail('解除用のクエスト一覧が読み込まれませんでした'); }, 15000);
            function cleanup() {
                window.clearTimeout(timeout);
                signal.removeEventListener('abort', abort);
                frame.removeEventListener('load', loaded);
            }
            function fail(message) { cleanup(); frame.remove(); reject(new Error(message)); }
            function abort() { fail('解除を中止しました'); }
            function loaded() { cleanup(); resolve(frame); }
            frame.addEventListener('load', loaded, {once:true});
            signal.addEventListener('abort', abort, {once:true});
            frame.src = url;
            document.body.appendChild(frame);
        });
    }
    // 実際のホストで一度だけ振り分け。公式側の解除用iframeでは起動させない。
    if (/(^|\.)mbga-platform\.jp$/i.test(window.location.hostname)) {
        installY(); window.setInterval(installY, 500);
    } else if (/^[^.]+\.3gokushi\.jp$/i.test(window.location.hostname) &&
        window.top === window.self &&
        (window.location.pathname === '/village.php' ||
         window.location.pathname.startsWith('/quest/') ||
         window.location.pathname === '/card/tab_edit.php')) {
        scriptJQuery.noConflict();
        runInGame(window, document, window.location, scriptJQuery, GM_xmlhttpRequest,
            window.setTimeout.bind(window), window.setInterval.bind(window),
            window.clearTimeout.bind(window), window.clearInterval.bind(window),
            window.sessionStorage, officialCancellationFrame, false);
    }
    // 以下は両環境共用の処理。
    function runInGame(window, document, location, jQuery, GM_xmlhttpRequest,
        setTimeout, setInterval, clearTimeout, clearInterval, sessionStorage, loadCancellationFrame, isY) {
if (location.pathname === '/card/tab_edit.php') { (() => { 'use strict';
    if (location.pathname !== '/card/tab_edit.php') return;
    const world = location.hostname; const profileKey = 'b3-label-manager:profile-v1';
    const backupKey = 'b3-label-manager:backups-v1:' + world; const pendingKey = 'b3-label-manager-pending-v1';
    const saveLabel = 'ラベルの設定を決定する'; const nameSelector = 'input:not([type]), input[type="text"]';
    const columns = [0, 4]; function page() { const tables = [...document.querySelectorAll('table')].filter(table =>
        [...table.rows].some(({ cells }) => cells.length === 8 &&
          columns.every(i => cells[i].textContent.trim() === '順番' &&
            cells[i + 2].textContent.trim() === '現在のラベル名' &&
            cells[i + 3].textContent.trim().startsWith('編集中のラベル名'))));
      if (tables.length !== 1) throw new Error('ゲームのラベル一覧を特定できません。');
      const table = tables[0]; const rows = [];
      for (const row of table.rows) { const inputs = row.querySelectorAll(nameSelector);
        if (!inputs.length) continue;
        if (row.cells.length !== 8 || inputs.length !== 2) { throw new Error('ゲームの名称欄の構成が変わっています。'); }
        for (const i of columns) { const input = row.cells[i + 3].querySelector(nameSelector);
          const order = row.cells[i].querySelector('select');
          const number = order?.selectedOptions[0]?.textContent.trim() ?? '';
          if (!input || !order || input.matches(':disabled, [readonly]') ||
              !/^[1-9]\d*$/.test(number) || !Number.isSafeInteger(Number(number))) {
            throw new Error('ラベル番号と名称欄を特定できません。'); }
          rows.push({ slot: Number(number), input, order, orderValue: order.value,
            name: row.cells[i + 2].textContent.trim() }); } }
      rows.sort((a, b) => a.slot - b.slot);
      if (!rows.length || new Set(rows.map(row => row.slot)).size !== rows.length) {
        throw new Error('ラベル番号が重複しているか、一覧が空です。'); }
      const savedButtons = [...document.querySelectorAll(
        'button, input[type="submit"], input[type="image"], input[type="button"], [role="button"]'
      )].filter(control =>
        !control.matches(':disabled, [aria-disabled="true"]') && control.getClientRects().length &&
        [control.getAttribute('aria-label'), control.title, control.getAttribute('alt'),
          control.value, control.textContent, control.querySelector('img')?.alt]
          .some(label => label?.trim() === saveLabel));
      if (savedButtons.length !== 1) throw new Error('ゲームの決定ボタンを特定できません。');
      const button = savedButtons[0]; const form = rows[0].input.form;
      if (rows.some(row => row.input.form !== form) ||
          (form && (button.form || button.closest('form')) !== form)) { throw new Error('名称欄と決定ボタンの所属が一致しません。'); }
      return { table, button, rows }; }
    const snapshot = rows => rows.map(({ slot, name }) => ({ slot, name })); const now = () => new Date().toISOString();
    const when = time => new Date(time).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' });
    function pristine(current, original) {
      return original && current.table === original.table && current.button === original.button &&
        current.rows.length === original.rows.length && current.rows.every((row, index) => {
          const old = original.rows[index];
          const defaultOption = [...row.order.options].filter(option => option.defaultSelected).pop();
          return row.slot === old.slot && row.name === old.name &&
            row.input === old.input && row.order === old.order &&
            row.orderValue === old.orderValue &&
            (!defaultOption || row.orderValue === defaultOption.value) &&
            row.input.value === row.input.defaultValue && row.input.value.trim() === row.name; }); }
    function el(tag, text, parent) { const node = document.createElement(tag);
      if (text !== undefined) node.textContent = text;
      parent?.append(node);
      return node; }
    let original; let startupError; try { original = page(); } catch (error) { startupError = error.message; }
    const host = el('div');
    host.style.cssText = 'display:block;margin:8px 0;text-align:left';
    const placement = original?.table || document.getElementById('container');
    if (placement?.parentNode) placement.before(host);
    else document.body.prepend(host);
    const root = host.attachShadow({ mode: 'open' });
    el('style', [ ':host {font:14px/1.5 system-ui,sans-serif;color:#18293a}', 'button,input,select {font:inherit}',
      'button {padding:5px 9px;border:1px solid #8397ad;border-radius:5px;background:#f3f7fa;color:inherit;cursor:pointer}',
      'button:disabled {opacity:.55;cursor:default}',
      'dialog {box-sizing:border-box;width:min(680px,94vw);max-height:88vh;border:1px solid #8397ad;border-radius:9px;padding:18px;color:inherit}',
      'dialog::backdrop {background:#0008}', 'h2 {margin:0;font-size:19px} p {margin:8px 0;overflow-wrap:anywhere}',
      '.buttons {display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}', '.scroll {max-height:45vh;overflow:auto}',
      'table {width:100%;table-layout:fixed;border-collapse:collapse}',
      'th,td {text-align:left;border-bottom:1px solid #dce6ef;padding:4px;overflow-wrap:anywhere}',
      'th:first-child {width:4em} input {width:100%;box-sizing:border-box}',
      '.primary {background:#175587;color:white;border-color:#175587}'
    ].join('\n'), root); const launch = el('button', 'ラベル名一括管理', root); const dialog = el('dialog', undefined, root);
    function layout(title, message = '') { dialog.replaceChildren(); el('h2', title, dialog);
      el('p', '対象サーバー ' + world, dialog); const status = el('p', message, dialog);
      status.setAttribute('role', 'status');
      return status; }
    function bar() { const node = el('div', undefined, dialog); node.className = 'buttons';
      return node; }
    function action(parent, label, run, primary = false) { const button = el('button', label, parent);
      if (primary) button.className = 'primary';
      button.addEventListener('click', () => { try { run(button);
        } catch (error) { dialog.querySelector('[role="status"]').textContent = error.message; } }); }
    function grid(labels) { const scroll = el('div', undefined, dialog); scroll.className = 'scroll';
      const table = el('table', undefined, scroll); const head = el('tr', undefined, el('thead', undefined, table));
      labels.forEach(label => el('th', label, head));
      return el('tbody', undefined, table); }
    function result(live) { const raw = sessionStorage.getItem(pendingKey);
      if (!raw) return '';
      const pending = JSON.parse(raw);
      if (pending.started === performance.timeOrigin &&
          pending.rows.some(row => live.get(row.slot) !== row.name)) {
        return '保存結果を確認するには、ゲームの処理が終わってからこの画面を再読み込みしてください。'; }
      sessionStorage.removeItem(pendingKey); launch.textContent = 'ラベル名一括管理';
      const missing = pending.rows.filter(row => live.get(row.slot) !== row.name);
      return missing.length
        ? '反映を確認できなかった番号 ' + missing.map(row => row.slot).join('、') + '。元の名称はバックアップにあります。'
        : pending.rows.length + '件の反映を確認しました。'; }
    function render(message) { if (!original) throw new Error(startupError + ' ページを再読み込みしてください。');
      const current = page(); const live = new Map(snapshot(current.rows).map(row => [row.slot, row.name]));
      layout('ラベル名一括管理', message ?? result(live)); const profile = GM_getValue(profileKey, null);
      action(bar(), '現在の名称を全件保存', () => { const fresh = page();
        if (!pristine(fresh, original)) throw new Error('ゲーム画面を再読み込みしてから保存してください。');
        if (GM_getValue(profileKey, null) &&
            !confirm(world + 'の現在の名称で、サーバー共通の保存一覧を上書きしますか？')) return;
        GM_setValue(profileKey, { world, time: now(), rows: snapshot(fresh.rows) }); render('現在の名称を全件保存しました。'); });
      if (profile) { el('p', '保存元 ' + profile.world + ' ／ 保存日時 ' + when(profile.time), dialog);
        const body = grid(['番号', '現在の名称', '保存する名称']);
        const editors = profile.rows.map(row => { const tr = el('tr', undefined, body); el('td', String(row.slot), tr);
          el('td', live.get(row.slot) ?? '対象なし', tr); const input = el('input', undefined, el('td', undefined, tr));
          input.value = row.name; input.setAttribute('aria-label', row.slot + '番のラベル名');
          return { row, input }; });
        const editBar = bar();
        const checkProfile = () => { if (JSON.stringify(profile) !== JSON.stringify(GM_getValue(profileKey, null))) {
            throw new Error('別タブで保存一覧が更新されました。開き直してください。'); } };
        action(editBar, '編集を保存', () => { checkProfile();
          const rows = editors.map(({ row, input }) => { const name = input.value.trim();
            if (name !== row.name && (!name || [...name].length > 5)) { input.focus();
              throw new Error(row.slot + '番の名称は1〜5文字で入力してください。'); }
            return { slot: row.slot, name }; });
          GM_setValue(profileKey, { world: profile.world, time: now(), rows }); render('編集内容を保存しました。'); });
        action(editBar, '保存済み一覧の差分を確認', () => { checkProfile();
          if (editors.some(({ row, input }) => input.value !== row.name)) { throw new Error('編集中の名称を先に保存してください。'); }
          preview(profile.rows, checkProfile); }, true); }
      const backups = GM_getValue(backupKey, []); const footer = bar();
      if (backups.length) { const select = el('select', undefined, footer);
        select.setAttribute('aria-label', 'バックアップ日時');
        backups.forEach((backup, i) => { el('option', when(backup.time), select).value = String(i); });
        action(footer, 'バックアップを確認・復元', () => preview(backups[Number(select.value)].rows)); }
      action(footer, '閉じる', () => dialog.close()); }
    function preview(desired, checkProfile) { const before = page();
      if (!pristine(before, original)) throw new Error('ページを再読み込みしてから差分を確認してください。');
      const live = new Map(before.rows.map(row => [row.slot, row]));
      const changes = desired.filter(row => live.has(row.slot) && live.get(row.slot).name !== row.name);
      const skipped = desired.filter(row => !live.has(row.slot)); layout(checkProfile ? '反映前の変更差分' : 'バックアップから復元',
        changes.length + '件を変更、' + skipped.length + '件をスキップします。'); const body = grid(['番号', '現在の名称', '変更後']);
      for (const row of [...changes, ...skipped]) { const tr = el('tr', undefined, body);
        el('td', String(row.slot), tr); el('td', live.get(row.slot)?.name ?? '対象なし', tr);
        el('td', live.has(row.slot) ? row.name : 'スキップ（' + row.name + '）', tr); }
      const footer = bar(); action(footer, '戻る', () => render());
      if (!changes.length) return;
      action(footer, 'バックアップして反映', button => { checkProfile?.(); const current = page();
        if (!pristine(current, before) || !pristine(current, original)) {
          throw new Error('ゲーム画面が変わりました。再読み込みして差分を確認し直してください。'); }
        if (sessionStorage.getItem(pendingKey)) { throw new Error('先に前回の保存結果を確認してください。'); }
        for (const row of changes) { const input = live.get(row.slot).input;
          if (!row.name || [...row.name].length > 5 || /[\r\n]/.test(row.name) ||
              (input.maxLength >= 0 && row.name.length > input.maxLength)) {
            throw new Error(row.slot + '番の名称がゲームの入力条件を満たしていません。'); } }
        const backups = GM_getValue(backupKey, []);
        GM_setValue(backupKey, [{ time: now(), rows: snapshot(current.rows) }, ...backups]);
        sessionStorage.setItem(pendingKey, JSON.stringify({ started: performance.timeOrigin, rows: changes }));
        button.disabled = true;
        for (const row of changes) live.get(row.slot).input.value = row.name;
        dialog.close(); launch.textContent = 'ラベル名一括管理・保存結果を確認'; current.button.click(); }, true); }
    launch.addEventListener('click', () => {
      if (isY) {
        // Y鯖の長いsrcdocフレームでは起動ボタンの直下に開く。
        const anchor = host.getBoundingClientRect();
        dialog.style.position = 'absolute'; dialog.style.margin = '0';
        dialog.style.top = Math.max(8, anchor.bottom + window.scrollY + 8) + 'px';
        dialog.style.left = Math.max(8, anchor.left + window.scrollX) + 'px';
      }
      dialog.showModal(); try { render();
      } catch (error) { layout('ラベル名一括管理', error.message); action(bar(), '閉じる', () => dialog.close()); } });
    if (sessionStorage.getItem(pendingKey)) launch.textContent = 'ラベル名一括管理・保存結果を確認';
  })(); } else { runAutoDailyQuestScript(); }
function runAutoDailyQuestScript() { var VERSION = UNIFIED_VERSION;
var q$ = jQuery;
// 自動デュエル部分は5zen氏のコードを取り込み。
var g_options = {}; var OPT_FAME_ONLY = 'fameOnly';  var OPT_QUEST_01	= 'dqu01';  var OPT_QUEST_02	= 'dqu02';  var OPT_RECEIVE_01	= 'dre01';  var OPT_RECEIVE_02	= 'dre02';  var OPT_RECEIVE_03	= 'dre03';  var OPT_FEATURE_02	= 'dfe02';  var OPT_FEATURE_03	= 'dfe03';  var OPT_FEATURE_04	= 'dfe04';  var OPT_FEATURE_05	= 'dfe05';  var OPT_FEATURE_06	= 'dfe06';  var OPT_FEATURE_07	= 'dfe07';
var HOST		= location.hostname; var SERVER		= HOST.split('.')[0]+'> '; var SERVER_BASE = location.origin;
var PGNAME		= "_bro3_auto_daily_quest_20150607_"; var SERVER_NAME = location.hostname.replace(/\.(?:3gokushi\.jp|mbga-platform\.jp)$/i, "");
var SAVENAME = SERVER_NAME + "_bro3_auto_daily_quest_20230701_"; var ID_DONATE	= 254; var ID_DUEL		= 255;
var ID_SHOGATSU = 2114; var DONATE_SHOGATSU_RICE = 0; var ID_TRAINING_TICKET			= 11101;
var ID_TRAINING_COMPOSE			= 11201; var ID_TRAINING_LAN				= 11301; var ID_TRAINING_CAPTURE			= 11401;
var ID_TRAINING_BARBARIANS_1ST	= 11501; var ID_TRAINING_DUEL			= 11601; var ID_TRAINING_SKILL1			= 13111;
var ID_TRAINING_SKILL2			= 13211; var ID_TRAINING_FRENDLY			= 13301; var ID_TRAINING_EXTERM			= 13401;
var ID_TRAINING_BARBARIANS_2ND	= 13501; var ID_TRAINING_VICEROY			= 13601;
function xpath(query,targetDoc) {
	return (targetDoc.ownerDocument || targetDoc).evaluate(query, targetDoc, null, XPathResult.UNORDERED_NODE_SNAPSHOT_TYPE, null);
}
var dailyPageStopped = false; var dailyRequests = new Set(); var dailyLogKey = SAVENAME + '_diagnostic_log';
var dailyLogPage = Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6); var dailyLogRequest = 0;
function dailyLogPath(url) { try { return new URL(url, location.href).pathname;
	} catch (error) { return '(不明)'; } }
function dailyLog(message) { try { var entries = GM_getValue(dailyLogKey, []);
		if (!Array.isArray(entries)) entries = [];
		entries.push(new Date().toISOString() + ' [' + dailyLogPage + '] ' + message);
		GM_setValue(dailyLogKey, entries.slice(-100)); } catch (error) { console.warn('[自動デイリー] 診断ログを保存できませんでした。', error); } }
function stopDailyRequests() { if (dailyPageStopped) return;
	dailyPageStopped = true; dailyLog("都市の自動通信を停止 ／ 通信中 " + dailyRequests.size + " 件");
	var pending = Array.from(dailyRequests); dailyRequests.clear();
	pending.forEach(function(request) { request.abort(); }); }
function watchDailyNavigation() { window.addEventListener('pagehide', stopDailyRequests);
	if (window.navigation) { window.navigation.addEventListener('navigate', function(event) {
			if (!event.hashChange && !(location.pathname === '/quest/index.php' &&
				event.destination.sameDocument && fameActionInProgress)) { dailyLog('画面遷移 ' + dailyLogPath(event.destination.url));
				stopDailyRequests(); } }); }
	document.addEventListener('visibilitychange', function() { if (!document.hidden && !dailyPageStopped) runDailyQuest(); });
	['pointerdown', 'click', 'auxclick', 'keydown'].forEach(function(type) {
		document.addEventListener(type, function(event) { if (type === 'keydown' && event.key !== 'Enter') return;
			if (type === 'pointerdown' && event.button > 1) return;
			var link = event.target.closest && event.target.closest('a[href], area[href]');
			if (link) stopForGamePage(link.href);
		}, true); }); document.addEventListener('submit', function(event) {
		stopForGamePage(event.submitter && event.submitter.hasAttribute('formaction')
			? event.submitter.formAction : event.target.action); }, true); }
function stopForGamePage(href) { var url = new URL(href, location.href);
	if (url.origin === location.origin && (url.pathname !== location.pathname || url.search !== location.search)) {
		if (!dailyPageStopped) dailyLog("移動操作 " + url.pathname);
		stopDailyRequests(); } }
function parseDailyHtml(html) { var inertDocument = document.createElement('template').content.ownerDocument;
	var root = inertDocument.createElement('html'); root.innerHTML = html;
	return root; }
function dailyAjax(options) { if (dailyPageStopped) return q$.Deferred().reject(null, 'abort').promise();
	var tag = '#' + (++dailyLogRequest) + ' ' + (options.method || 'GET') + ' ' + dailyLogPath(options.url);
	dailyLog(tag + ' 開始'); var nativeRequest;
	var request = q$.ajax(q$.extend({}, options, { xhr: function() { nativeRequest = q$.ajaxSettings.xhr.call(this);
			return nativeRequest; } }));
	request.always(function() { var finalUrl = nativeRequest && nativeRequest.responseURL;
		dailyLog(tag + ' 終了 HTTP ' + request.status + (finalUrl ? ' → ' + dailyLogPath(finalUrl) : '')); });
	dailyRequests.add(request); request.always(function() { dailyRequests.delete(request); });
	return request; }
function httpGET_(url, callback) { if (dailyPageStopped) return;
	var request; var tag = '#' + (++dailyLogRequest) + ' GET ' + dailyLogPath(url); dailyLog(tag + ' 開始');
	function release(result) { dailyRequests.delete(request); dailyLog(tag + ' ' + result); }
	request = GM_xmlhttpRequest({ method: 'GET', url: url, headers: { 'Content-type': 'text/html' },
		overrideMimeType: 'text/html; charset=utf-8', timeout: 15000,
		onload: function(response) { release('終了 HTTP ' + response.status + ' → ' + dailyLogPath(response.finalUrl || url));
			if (!dailyPageStopped && typeof callback === 'function') callback(response.responseText); },
		onerror: function() { release('通信エラー'); }, onabort: function() { release('中断'); },
		ontimeout: function() { release('時間切れ'); } });
	if (request && typeof request.abort === 'function') dailyRequests.add(request); }
function httpGET(url, callback) { httpGET_(SERVER_BASE + url, callback); }
function httpPOST(url, params, callback) {
	dailyAjax({ url: SERVER_BASE + url, method: 'POST', data: params }).done(function(result) {
		if (!dailyPageStopped && callback) callback(result); }); }
function getVALUE(key, defaultValue) { return GM_getValue(HOST+PGNAME+key , defaultValue ); }
function setVALUE(key, value) { GM_setValue(HOST+PGNAME+key , value ); }
var g_MD=""; var d = document; var $ = function(id) { return d.getElementById(id); };
var $e = function(e,t,f) { if (!e) return; e.addEventListener(t, f, false); }; var DELIMIT1 = "#$%";
var DELIMIT2 = "&?@"; function joryoku_once(x){ var htmldoc = parseDailyHtml(x);
	var imgs = xpath('//div[@class="support-count"]/ul/li/img',htmldoc);
	for(var i = 0; i < imgs.snapshotLength; i++){ var title = imgs.snapshotItem(i).title;
		if (title == '助力済み') { var gaugeRest = 0;
			var gauge = xpath('//div[@class="support-gauge-frame"]/p',htmldoc);
			if (gauge.snapshotLength) { var matchResult = gauge.snapshotItem(0).textContent.match(/\s*(\d+)\s*\/\s*(\d+)\s*/);
				if (matchResult.length == 3) { gaugeRest = (parseInt(matchResult[2],10) - parseInt(matchResult[1],10)); } }
			if (gaugeRest) { httpGET('/alliance/village.php?assist=1',joryoku_once);
			} else { console.log(SERVER+'助力MAXです。解放待ち...orz'); }
			break; } } }
function joryoku() { httpGET('/alliance/village.php',joryoku_once); }
function moveFromInbox(){ httpGET('/item/inbox.php#ptop',function(x){ var htmldoc = parseDailyHtml(x);
		var item_id_list = ""; var count = 0; var script_list = xpath('//div[@id="whiteWrapper"]/script',htmldoc);
		if (script_list.snapshotLength) {
			var match_result = script_list.snapshotItem(0).innerHTML.match(/initItemCheck\(\d+,\s*\d+,\s*'([\d_]+)'/);
			if (match_result && match_result.length == 2) { item_id_list = match_result[1].split("_", 5).join("_");
				count = 1; } }
		if (count) { var ssid = xpath('//form[@name="multimoveform"]/input[@name="ssid"]',htmldoc).snapshotItem(0);
			var c = { 'item_id_list': item_id_list, 'ssid': ssid.value };
			httpPOST('/item/inbox.php',c,function(x){ setTimeout(function(){moveFromInbox();},1000); }); } }); }
function openAllReports(callback) { var c = { 'p': 1, 'all_open': '全てを既読にする' };
	httpPOST('/report/list.php',c,function(x){ if (callback) { callback(); } }); }
function postDonate(rice, callback) { var c = { 'contributionForm': "", 'wood': 0, 'stone': 0, 'iron': 0, 'rice': rice,
		'contribution': 1 };
	httpPOST('/alliance/level.php',c,function(x){ if (callback) { callback(); } }); }
function duel(callback){ httpGET('/pvp_duel/duel.php',function(y){ var htmldoc = parseDailyHtml(y);
		if ( xpath('//ul[@class="deck_card"]/li[6]/dl/dd[3]/span[2]', htmldoc).snapshotItem(0).innerHTML.match("---/---") ) {
			console.log(SERVER+'*** no deck set ***');
			if (callback) { callback(false); }
			return; }
		httpGET('/pvp_duel/select_enemy.php?deck=1',function(z){ var htmldoc2 = parseDailyHtml(z);
			try { var rival_list = xpath('//ul[@class="rival_list"]/li/a[@class="thickbox btn_battle"]', htmldoc2);
				httpGET_( rival_list.snapshotItem(0).href, function(x){ x.match(/battleStart\((\d+),\s(\d+),\s(\d+)\)/);
					var enemyId = parseInt(RegExp.$2, 10);
					httpGET(`/pvp_duel/process_json.php?deck=1&euid=${enemyId}&edeck=0`, function(x) { if (callback) {
							callback(true); } }); });
			} catch(e) { if (callback) { callback(false); } } }); }); }
function readYorozuCount(page, previousTotal) { var text = Array.from(page.querySelectorAll('#gray02Wrapper .sysMes'))
		.map(function(node) { return node.textContent.normalize('NFKC'); }).join(' ');
	var match = text.match(/残り\s*(\d+)\s*回\s*\/\s*(\d+)\s*回/);
	if (match) return { remaining: Number(match[1]), total: Number(match[2]) };
	if (/ヨロズダスの残り回数がありません/.test(page.textContent)) { return { remaining: 0, total: previousTotal }; }
	return null; }
function updateYorozuCount(count) { var label = q$('#yorozu-msg');
	if (!g_options[OPT_FEATURE_07] || !count) { label.remove();
		return; }
	if (!label.length) { label = q$('<p />', { id: 'yorozu-msg', style: 'color: white; text-align: right;' });
		var slot = q$('#status_resources_point table.resource_tables tr:eq(1) td:eq(2)').first();
		if (!slot.length) slot = q$('#status_resources_point').first();
		slot.append(label); }
	var text = 'ヨロズダス 残り' + count.remaining + '回';
	if (count.total != null) text += '／' + count.total + '回';
	label.text(text); }
var yorozuPath = '/reward_vendor/reward_vendor.php';
async function refreshYorozuCount() { if (dailyPageStopped || dailyRunStarted || !g_options[OPT_FEATURE_07] ||
		!q$('#status_resources_point').length) return;
	try { var html = await dailyAjax({ url: yorozuPath, dataType: 'html', cache: false, timeout: 15000 });
		if (!dailyPageStopped && !dailyRunStarted) { updateYorozuCount(readYorozuCount(parseDailyHtml(html), null)); }
	} catch (error) { if (!dailyPageStopped) dailyLog('ヨロズダスの残り回数表示を取得できませんでした'); } }
function yorozuStatus(message) { var node = document.getElementById("daily-yorozu-status"); if (!node) { node = document.createElement("div"); node.id = "daily-yorozu-status"; node.style.cssText = "color:white;background:#333;padding:3px"; (document.getElementById("Auto_Daily_Quest")?.parentElement || document.body).appendChild(node); } node.textContent = "ヨロズ " + VERSION + "：" + message; dailyLog(node.textContent); }
var yorozuTask = null, yorozuTimer = null, yorozuRequested = false;
function yorozudas(callback) { if (!yorozuTask) clearTimeout(yorozuTimer); yorozuStatus(dailyPageStopped ? "画面移動により停止中" : "実行要求");
 if (yorozuTask) { yorozuRequested = true; return yorozuTask.then(function(done) { if (done && !dailyPageStopped && callback) callback(); }); }
 yorozuRequested = false; yorozuTask = drawYorozudas().then(function(done) { yorozuTask = null;
  if (done && !dailyPageStopped && g_options[OPT_RECEIVE_01] && location.pathname === "/village.php") { var delay = yorozuRequested ? 1000 : 15000; yorozuTimer = setTimeout(function() { yorozudas(); }, delay); yorozuStatus("次回確認 " + new Date(Date.now() + delay).toLocaleTimeString("ja-JP")); } if (done && !dailyPageStopped && callback) { try { callback(); } catch (error) { dailyLog("抽選後の処理エラー：" + error.message); } }
  return done;
 }, function(error) { yorozuTask = null; dailyLog("ヨロズダス実行エラー：" + error.message); }); return yorozuTask; }
async function drawYorozudas() { var previous = null, retries = 0;
	try { while (!dailyPageStopped) {
if (document.hidden) { yorozuStatus("タブ表示待ち"); await new Promise(function(resolve) { setTimeout(resolve, 1000); }); continue; }
			var html = await dailyAjax({ url: yorozuPath, dataType: 'html', cache: false, timeout: 15000 });
			if (dailyPageStopped) return;
			var page = parseDailyHtml(html);
			var count = readYorozuCount(page, previous && previous.total); yorozuStatus("残り " + (count?.remaining ?? "読取不可") + "回／前回 " + (previous?.remaining ?? "初回"));
			updateYorozuCount(count);
			if (previous && (!count || count.remaining === previous.remaining) && retries < 2) {
				retries++; await new Promise(function(resolve) { setTimeout(resolve, 1000); }); continue; }
			if ((previous && (!count || count.remaining !== previous.remaining - 1)) || (g_options[OPT_RECEIVE_01] && !count)) {
				yorozuStatus('残数確認で停止：前回 ' + (previous?.remaining ?? '?') + '、今回 ' + (count?.remaining ?? '?')); return; }
			if (!g_options[OPT_RECEIVE_01] || (count && count.remaining === 0)) { yorozuStatus('確認終了：残り ' + (count?.remaining ?? '?') + '回'); break; }
			if (!page.querySelector('form input[value="ヨロズダスを引く"]:not(:disabled)')) { yorozuStatus('抽選ボタンなし：残り ' + count.remaining + '回'); break; }
			previous = count; retries = 0;
			var result = await dailyAjax({ url: yorozuPath, method: 'POST', dataType: 'html', timeout: 15000,
				data: { send: 'send', got_type: 0 } });
			var reward = parseDailyHtml(result).querySelector('table.getBushodas td p strong');
			if (reward) console.log(SERVER + '取得アイテム:' + reward.textContent.trim()); }
	} catch (error) { if (!dailyPageStopped) { updateYorozuCount(null);
			console.log('[ヨロズダス] 通信結果を確認できなかったため抽選を停止しました。'); }
		yorozuStatus("通信失敗：" + (error?.status || error?.message || "診断ログを確認"));
		return; }
	return !dailyPageStopped; }
function getLoginBonusPriority(item, rewardRow) { var name = item.normalize('NFKC').replace(/\s+/g, '');
	var isDuel = /デュエル/.test(name);
	if (/(?:拠点建設|研究).*即(?:時)?完了/.test(name)) return 1;
	if (/南蛮/.test(name) && /(?:^|\D)20%/.test(name)) return 2;
	if (/自動(?:建設|建築)/.test(name)) return 3;
	if (/デッキコスト\+?1(?:\.0)?拡張\(1日\)/.test(name) &&
		/[×xX*]5(?!\d)/.test(rewardRow.normalize('NFKC').replace(/\s+/g, ''))) return 4;
	if (!isDuel && /攻撃力.*?(?<!\d)10%/.test(name)) return 5;
	if (!isDuel && /防御力/.test(name)) return 6;
	if (!isDuel && /移動速度/.test(name)) return 7;
	if (isDuel && /(?:^|\D)10%/.test(name)) return 8;
	return 9; }
function selectLoginBonus(htmldoc, header) { var routeName = ['', '徒路', '街路', '山路', '海路', '隘路'];
	var hm = (q$(header).prop("id") || '').match(/header_(\d+)/);
	if (!hm) return;
	var currentNo = parseInt(hm[1], 10); var routeList = [];
	q$("div[id^=route_]", htmldoc).each(function(){ var m = (q$(this).prop("id") || '').match(/^route_(\d+)$/);
		if (!m || q$(".route-info-disabled-overlay", this).length) return;
		var reward = q$("li.route-item.next", this).first(); var item = reward.find(".bonus-item-name").first().text().trim();
		routeList.push({ no: parseInt(m[1], 10), item: item, priority: getLoginBonusPriority(item, reward.text()) }); });
	if (!routeList.length) { console.log('[洛陽への路] 選択可能なルートが見つかりません。');
		return; }
	var next = routeList.sort(function(a, b) { return a.priority - b.priority || b.no - a.no;
	})[0];
	console.log('[洛陽への路] ' + currentNo + ':' + routeName[currentNo] + ' -> ' + next.no + ':' + routeName[next.no] + ' ／ 次の報酬: ' + (next.item || '表示なし') + ' ／ ' + (next.priority === 9 ? '最下段' : '優先順位' + next.priority));
	if (currentNo !== next.no) { httpPOST('/reward/login_bonus/', {type:'change_route', id:next.no}, function(){
			console.log('[洛陽への路] ルートを切り替えました。'); }); } }
function pathForLoginBonus() { return "/reward/login_bonus/"; }
function receiveLoginBonus()
{ httpGET('/reward/login_bonus/',function(y){ var htmldoc = parseDailyHtml(y); var header = q$("#header_1", htmldoc)[0];
		if (!header) header = q$("#header_2", htmldoc)[0];
		if (!header) header = q$("#header_3", htmldoc)[0];
		if (!header) header = q$("#header_4", htmldoc)[0];
		if (!header) header = q$("#header_5", htmldoc)[0];
		if (!header) { dailyLog("ログイン報酬：ルート見出しを検出できません"); header = htmldoc; }
		var totalDays = q$(".total-login-days > p > .num", header).eq(0).text().trim(); console.log(`通算ログイン日数: ${totalDays}`);
		var routeDays = q$(".current-login-days > p > .num", header).eq(0).text().trim();
		console.log(`ルートログイン日数: ${routeDays}`);
		var button = q$("[class*=total-login-days] [class*=btn-receive-reward]", header).eq(0);
		var buttonClass = button.attr("class") || "";
		var isEnabled = button.length > 0 && buttonClass.indexOf("disabled") < 0 && !button.prop("disabled") && button.attr("aria-disabled") !== "true";
		if (g_options[OPT_FEATURE_04] && isEnabled) { var c = { 'type': 'receive_total_login_bonus' };
			httpPOST('/reward/login_bonus/', c, function(x){ dailyLog("通算ログイン報酬：受領要求を送信"); httpGET(pathForLoginBonus(), function(html) { var after = parseDailyHtml(html); var next = q$("[class*=total-login-days] [class*=btn-receive-reward]", after).eq(0); dailyLog(next.length && (next.attr("class") || "").indexOf("disabled") < 0 ? "通算ログイン報酬：受領結果未確認" : "通算ログイン報酬：受領可能ボタンの消失を確認"); }); }); }
		if (g_options[OPT_FEATURE_04] && !isEnabled) dailyLog(button.length ? "通算ログイン報酬：現在は受領不可" : "通算ログイン報酬：ボタン未検出"); if (g_options[OPT_FEATURE_06] && header !== htmldoc) { selectLoginBonus(htmldoc, header); } }); }
var pendingQuestRewards = new Map(); async function receiveRewardsImpl(check, path, callback) { var received = false;
 async function read(url, options) { return parseDailyHtml(await dailyAjax(Object.assign({url: url, dataType: "html", cache: false, timeout: 15000}, options))); }
 try { for (var count = 0; count < 20 && !dailyPageStopped; count++) {
  var page = await read(check); if (dailyPageStopped) return; var table = page.querySelector("table[summary=報酬]");
  var signature = (page.querySelector("#gray02Wrapper") || table || page).textContent; if (pendingQuestRewards.has(path)) { if (pendingQuestRewards.get(path) === signature) { dailyLog("報酬の反映待ち。次回に再確認"); break; } pendingQuestRewards.delete(path); received = true; }
  if (!table || !fameRewardButtons(page, false).length) break;
  if (!g_options[OPT_RECEIVE_02] && /木材|石|鉄|食料|食糧/.test(table.textContent.replace(/(?:木|石|鉄|食糧|食料)(?:材)?資源[^\n]*?UP[^\n]*/g, ""))) break;
  pendingQuestRewards.set(path, signature); var sent = await claimFameRewardInBackground("/quest/index.php", read, check, page);
  if (!sent) { pendingQuestRewards.delete(path); throw new Error("報酬ボタンの送信先を取得できません"); }
  dailyLog("報酬の受領要求を送信。反映を確認中"); await new Promise(function(resolve) { setTimeout(resolve, 1000); });
 } } catch(error) { if (!dailyPageStopped) dailyLog("報酬確認エラー：" + (error.message || error.status)); }
 if (!dailyPageStopped) callback(received); }
function receiveRewards(onComplete) { var receive = function() { if (g_options[OPT_RECEIVE_03]) moveFromInbox(); };
	var check1 = '/quest/index.php?quest_type=0'; var path1 = '/quest/index.php?c=1';
	var check2 = '/quest/index.php?quest_type=2'; var path2 = '/quest/index.php?c=1&quest_type=2';
	receiveRewardsImpl(check1, path1, function(it1) { receiveRewardsImpl(check2, path2, function(it2) {
			var received = it1 || it2; if (typeof onComplete === "function") onComplete();
			if (g_options[OPT_RECEIVE_01] || g_options[OPT_FEATURE_07]) { yorozudas(receive);
			} else if (received || g_options[OPT_RECEIVE_03]) { receive(); } }); }); }
function hasFameReward(text) { return /名声\s*(?:[+×x:]\s*)?\d+/.test(text.normalize('NFKC')); }
var fameQuestOrder = [ '他の君主を探そう', '天下統一への第一歩', '武将を育てよう 其二', '幻のスキルを探せ 其伍', '幻のスキルを探せ 其二', '幻のスキルを探せ 其三',
	'幻のスキルを探せ 其四', '一戦入魂（覇王）', '謀反の一撃 其一', '生産力の強化 其三', '投石機の研究', '矛槍兵の研究', '弩兵の研究', '近衛騎兵の研究'
].map(normalizeFameQuestName);
function normalizeFameQuestName(name) { return name.normalize('NFKC').replace(/\s+/g, ''); }
function isFameQuestDetail(url, origin) { return url.origin === origin && url.pathname === '/quest/index.php' &&
		url.searchParams.get('action') === 'show_quest' &&
		/^\d+$/.test(url.searchParams.get('disp_id') || '') &&
		(url.searchParams.get('quest_type') || '0') === '0' &&
		!url.searchParams.has('c'); }
function fameQuestRank(title, link) { var label = normalizeFameQuestName(link ? link.textContent : '');
	var rank = fameQuestOrder.indexOf(label);
	if (rank >= 0 || !title) return rank;
	var cellText = normalizeFameQuestName(title.textContent);
	return fameQuestOrder.findIndex(function(name) { return cellText.startsWith(name); }); }
function coordinateQuestDetail(link, activeId) {
	var url = new URL(link && link.getAttribute('href') || '/quest/index.php', location.origin);
	if (isFameQuestDetail(url, location.origin)) return url;
	if (!['402', '111'].includes(activeId)) return null;
	return new URL('/quest/index.php?list=1&p=1&mode=0&action=show_quest&disp_mode=0&quest_type=0&selected_tab=1&filter_reward=-1&disp_id=' + activeId, location.origin);
}
async function runFameQuests() { var path = '/quest/index.php'; var filter = '-1';
	function listUrl(number, rewardFilter = filter) {
		return path + '?list=1&mode=0&selected_tab=1&filter_reward=' + encodeURIComponent(rewardFilter) + '&p=' + number; }
	async function read(url, options) { return parseDailyHtml(await dailyAjax(Object.assign({
			url: url, dataType: 'html', cache: false, timeout: 15000
		}, options))); }
	var attempted = new Set(); var backgroundClaimPending = false; var status = document.createElement('div');
	status.setAttribute('role', 'status'); var settingsLink = document.getElementById('Auto_Daily_Quest');
	if (settingsLink) settingsLink.after(status);
	function report(message) { status.textContent = message; dailyLog(message); }
	report('名声クエスト一覧を確認中'); var lastAccepted = null; var checksRemaining = 3; try { var first = await read(listUrl(1));
		var option = Array.from(first.querySelectorAll('select[name="filter_reward"] option')).find(function(item) {
			return item.textContent.trim() === '名声'; });
		if (option) filter = option.value;
		while (!dailyPageStopped) { var pending = new Set();
			var candidates = []; var coordinateDetails = []; var reward = false;
			for (var rewardFilter of new Set(['-1', filter])) { var pages = new Set([1, 2]);
				var seenRows = new Set();
				for (var number of pages) { var page = await read(listUrl(number, rewardFilter));
					if (dailyPageStopped || !g_options[OPT_FAME_ONLY]) return;
					if (!page.querySelector('#questB3_table')) { if (number > 1) continue;
						throw new Error('クエスト一覧がありません'); }
					var rows = Array.from(page.querySelectorAll('#questB3_table tr'));
					var fingerprint = rows.map(function(row) { return row.textContent.trim();
					}).join('|');
					if (!fingerprint || seenRows.has(fingerprint)) continue;
					seenRows.add(fingerprint);
					if (number < 100 && rows.filter(function(row) { return row.cells.length >= 3 && row.cells[0].tagName === 'TD'; }).length >= 10) {
						pages.add(number + 1); }
					var rewards = page.querySelectorAll('table[summary="報酬"]');
					if (rewardFilter === '-1' && number === 1 && rewards.length === 1 &&
						isFameRewardTable(rewards[0])) { reward = true; }
					rows.forEach(function(row) { var active = row.innerHTML.match(/cancelQuest\(\s*(\d+)/);
						if (active) pending.add(active[1]);
						if (rewardFilter !== filter) return;
						var take = row.innerHTML.match(/takeQuest\(\s*(\d+)/);
						if ((!active && (!take || attempted.has(take[1]))) || !Array.from(row.cells).some(function(cell) {
							return !cell.querySelector('a, button, input') && hasFameReward(cell.textContent);
						})) return;
						var title = row.cells[1]; var link = title && Array.from(title.querySelectorAll('a')).find(function(anchor) {
							return fameQuestOrder.includes(normalizeFameQuestName(anchor.textContent)) ||
								isFameQuestDetail(new URL(anchor.getAttribute('href') || '', location.origin + path), location.origin); });
						if (!link && title) link = title.querySelector('a');
						var rank = fameQuestRank(title, link);
						if (active) { if (rank >= 0 && rank < 2) { var detail = coordinateQuestDetail(link, active[1]);
								if (detail) { coordinateDetails.push({ id: active[1], rank: rank, url: detail.href }); } }
							return; }
						candidates.push({ id: take[1], title: link ? link.textContent.trim() : take[1], page: number, rank: rank < 0 ? fameQuestOrder.length : rank });
					}); page.querySelectorAll('a[href]').forEach(function(link) {
						var url = new URL(link.getAttribute('href'), location.origin + path);
						var next = Number(url.searchParams.get('p'));
						if (url.origin === location.origin && url.pathname === path &&
							url.searchParams.get('list') === '1' && !url.searchParams.has('action') &&
							!url.searchParams.has('c') && Number.isSafeInteger(next) && next > 0) pages.add(next); }); } }
			if (dailyPageStopped || !g_options[OPT_FAME_ONLY]) return;
			if (lastAccepted) { if (pending.has(lastAccepted.id) || reward) report('名声クエストの受注を確認：' + lastAccepted.title);
				else report('名声クエストの受注を確認できません：' + lastAccepted.title); lastAccepted = null; }
			if (reward) { if (backgroundClaimPending) { report('名声報酬の受領を一覧で確認できません');
					stopDailyRequests();
					return; }
				if (await claimFameRewardInBackground(path, read)) { backgroundClaimPending = true;
					continue; }
				if (dailyPageStopped) return;
				rememberFameCity(); report('名声報酬の達成画面を開きます'); stopDailyRequests(); location.assign(path + '?c=1&quest_type=0');
				return; }
			backgroundClaimPending = false;
			var detail = coordinateDetails.sort(function(a, b) { return a.rank - b.rank; }).find(function(entry) {
				var visitedAt = Number(sessionStorage.getItem('bro3_fame_v29_detail_' + entry.id));
				return !visitedAt || Date.now() - visitedAt >= 60000; });
			if (detail) { sessionStorage.setItem('bro3_fame_v29_detail_' + detail.id, String(Date.now()));
				rememberFameCity(); report('受注済みの座標クエストを開きます'); stopDailyRequests(); location.assign(detail.url);
				return; }
			var candidate = candidates.sort(function(a, b) { return a.rank - b.rank; })[0];
			if (candidate && pending.size < 5) { attempted.add(candidate.id);
				lastAccepted = candidate; report('名声クエストを受注中：' + candidate.title);
				await read(listUrl(candidate.page) + '&action=take_quest&id=' + candidate.id); checksRemaining = 3; continue; }
			if (!pending.size || checksRemaining === 0) { if (!status.textContent.includes('受注を確認できません')) {
					report(pending.size >= 5 ? '受注枠が満杯です（5件）' :
						'名声クエストの確認完了。受注中：' + pending.size + '件'); }
				return; }
			checksRemaining--; await new Promise(function(resolve) { setTimeout(resolve, 2000); }); }
		if (!dailyPageStopped) dailyLog('名声クエストの確認を終了');
	} catch (error) { if (!dailyPageStopped) report('名声クエストを停止：' + error.message); } }
function checkAttentionQuest(htmldoc, callback){ if (typeof htmldoc === "string") htmldoc = parseDailyHtml(htmldoc);
	var attention_quest = xpath('//div[@id="questB3_table"]/table/tbody/tr[contains(@class, "attention")]', htmldoc);
	var regexp = /cancelQuest\((\d+),\s*\d+,\s*\d+\)/; var quest_list = [];
	for (var i = 0; i < attention_quest.snapshotLength; i++){
		if (xpath('td/a[contains(text(), "繰り返し")]', attention_quest.snapshotItem(i)).snapshotLength){
			var quest_id = attention_quest.snapshotItem(i).innerHTML.match(regexp);
			if ( quest_id ){ quest_list.push(quest_id[1]); } } }
	if (callback) { callback(quest_list); } }
function acceptAttentionQuestImpl(tabIndex, callback) {
	httpGET(`/quest/index.php?list=1&p=1&mode=0&selected_tab=${tabIndex}`,function(y){ var htmldoc = parseDailyHtml(y);
		var attention_quest = xpath('//div[@id="questB3_table"]/table/tbody/tr[contains(@class, "attention")]', htmldoc);
		var regexp = /takeQuest\((\d+),\s*\d+,\s*\d+\)/; var quest_list = [];
		for (var i = 0; i < attention_quest.snapshotLength; i++){
			if (xpath('td/a[contains(text(), "繰り返し")]', attention_quest.snapshotItem(i)).snapshotLength){
				var quest_id = attention_quest.snapshotItem(i).innerHTML.match(regexp);
				if (quest_id){ quest_list.push(quest_id[1]); } } }
		if (quest_list.length === 0) { checkAttentionQuest(htmldoc, callback);
			return; }
		var count = 0;
		for (var i = 0; i < quest_list.length; i++){ var query = 'action=take_quest&id=' + quest_list[i];
			httpGET('/quest/index.php?'+query,function(x){ count++;
				if (count == quest_list.length) { checkAttentionQuest(x, callback); } }); } }); }
function acceptAttentionQuest(callback) { if (DONATE_SHOGATSU_RICE <= 0) { acceptAttentionQuestImpl(7, callback);
		return; }
	acceptAttentionQuestImpl(8, function(x){ acceptAttentionQuestImpl(7, function(y){ array_merge(x, y);
			callback(x); }); }); }
function getTrainingList(url, callback) { httpGET(url, function(y){ var htmldoc = parseDailyHtml(y);
		var stay = []; var in_accept = [];
		q$('#questB3_table table tbody tr.quest-tr', htmldoc).each(function(){ var item = q$(this).html();
			if (q$(this).hasClass('in_accept')) { var m = item.match(/cancelQuest\((\d+),\s*\d+,\s*\d+\)/);
				if (m !== null && m.length >= 2) { in_accept.push(m[1]); }
			} else if (q$(this).hasClass('finished') === false) { var m = item.match(/takeQuest\((\d+),\s*\d+,\s*\d+\)/);
				if (m !== null && m.length >= 2) { stay.push(m[1]); } } });
		if (callback) { callback(stay, in_accept); } }); }
function acceptTrainingQuest(callback) {
	var url1 = '/quest/index.php?list=1&mode=2&action=apply_condition&disp_mode=0&scroll_pos=0&quest_type=2&selected_tab=2&sort_1st_item=&sort_1st_order=asc&filter_category=-1&p=1';
	var url2 = '/quest/index.php?list=1&mode=2&action=apply_condition&disp_mode=0&scroll_pos=0&quest_type=2&selected_tab=3&sort_1st_item=&sort_1st_order=asc&filter_category=-1&p=1';
	var url3 = '/quest/index.php?list=1&mode=2&action=apply_condition&disp_mode=0&scroll_pos=0&quest_type=2&selected_tab=4&sort_1st_item=&sort_1st_order=asc&filter_category=-1&p=1';
	getTrainingList(url1, function(s1, a1) { getTrainingList(url2, function(s2, a2) {
			getTrainingList(url3, function(s3, a3) { var stay = s1.concat(s3.reverse());
				var in_accept = a1.concat(a2).concat(a3); var canAcceptCount = 10 - in_accept.length;
				if (canAcceptCount <= 0) { if (callback) { callback(); }
					return; }
				var quest_list = stay.slice(0, canAcceptCount); var count = 0;
				for (var i = 0; i < quest_list.length; i++){
					httpGET(`/quest/index.php?action=take_quest&id=${quest_list[i]}`,function(x){ count++;
						if (count == quest_list.length) { if (callback) { callback(); } } }); } }); }); }); }
function confirmFameCoordinates() { if (dailyPageStopped || !g_options[OPT_FAME_ONLY] ||
	!isFameQuestDetail(new URL(location.href), location.origin)) return;
	var heading = normalizeFameQuestName(document.body.textContent); var ruler = heading.includes(fameQuestOrder[0]);
	var npc = heading.includes(fameQuestOrder[1]);
	if (ruler === npc) return;
	var expected = ruler ? '10000' : '0'; var key = 'bro3_fame_coordinate_pending';
	if (sessionStorage.getItem(key)) return;
	var choices = Array.from(document.forms).map(function(form) { var action = new URL(form.action, location.href);
		if (action.origin !== location.origin || !action.pathname.startsWith('/quest/')) return null;
		var coordinates = Array.from(form.querySelectorAll('input:not(:disabled)')).filter(function(input) {
			return input.type === 'text' || input.type === 'number'; });
		var confirm = Array.from(form.querySelectorAll('input:not(:disabled), button:not(:disabled)')).find(function(control) {
			return (control.value || control.textContent).trim() === '確認'; });
		return coordinates.length === 2 && confirm ? { fields: coordinates, button: confirm } : null;
	}).filter(Boolean);
	if (choices.length !== 1) return;
	var choice = choices[0]; var checks = 0;
	if (choice.fields.some(function(field) { return field.readOnly; })) return;
	choice.fields.forEach(function(field) {
		field.value = expected;
		field.dispatchEvent(new window.Event('input', { bubbles: true }));
		field.dispatchEvent(new window.Event('change', { bubbles: true }));
	});
	dailyLog('名声クエストの座標を自動入力：' + (ruler ? fameQuestOrder[0] : fameQuestOrder[1]) +
		' X=' + expected + ' Y=' + expected);
	function check() { if (dailyPageStopped || !g_options[OPT_FAME_ONLY]) return;
		if (choice.button.isConnected && !choice.button.disabled && choice.fields.every(function(field) {
			return field.value.trim() === expected;
		})) { sessionStorage.setItem(key, String(Date.now())); dailyLog('名声クエストの座標を確認');
			watchFameQuestAction(choice.button, false);
			return; }
		if (++checks < 20) setTimeout(check, 250); }
	setTimeout(check, 250); }
function isFameRewardTable(table) { return Array.from(table.rows).some(function(row) {
		var cells = Array.from(row.cells);
		return cells.some(function(cell, index) { return hasFameReward(cell.textContent) ||
				(index + 1 < cells.length &&
					(cell.textContent.trim() === '名声' || cell.querySelector('img[alt="名声"]')) &&
					/^\d+$/.test(cells[index + 1].textContent.trim().normalize('NFKC'))); }); }); }
function fameRewardButtons(root, visible) {
	var matches = Array.from(root.querySelectorAll('a, button, [role="button"], input[type="submit"], input[type="button"], input[type="image"]'))
		.filter(function(button) { if (button.disabled || button.getAttribute('aria-disabled') === 'true' ||
				(visible && !button.getClientRects().length)) return false;
			var labels = [button.textContent, button.value, button.getAttribute('alt'), button.getAttribute('aria-label'), button.title];
			button.querySelectorAll('img').forEach(function(image) { labels.push(image.alt, image.title); });
			return labels.some(function(label) { return label && normalizeFameQuestName(label) === '報酬を受け取る'; });
		}); return matches.filter(function(button) {
			return !matches.some(function(other) { return button !== other && button.contains(other); });
		}); }
function rememberFameCity() { if (location.pathname === '/village.php') {
		sessionStorage.setItem('bro3_fame_return_city', location.href); } }
async function claimFameRewardInBackground(path, read, ordinaryRewardUrl, initialPage) {
	var rewardUrl = new URL(ordinaryRewardUrl || path + '?quest_type=0', location.origin);
	var page = initialPage || await read(rewardUrl.href);
	if (dailyPageStopped) return false;
	var tables = Array.from(page.querySelectorAll('table')).filter(function(table) { return isFameRewardTable(table); });
	var buttons = fameRewardButtons(page, false);
	if ((!ordinaryRewardUrl && tables.length !== 1) || buttons.length !== 1) return false;
	var button = buttons[0];
	if (button.hasAttribute('onclick') || button.type !== 'submit' && button.tagName !== 'A') return false;
	var form = button.form;
	if (form && form.hasAttribute('onsubmit')) return false;
	var target = form ? button.getAttribute('formaction') || form.getAttribute('action') || rewardUrl.href :
		button.getAttribute('href');
	if (!target) return false;
	var url = new URL(target, rewardUrl);
	if (url.origin !== location.origin || url.pathname !== path) return false;
	var method = form ? (button.getAttribute('formmethod') || form.method).toLowerCase() : 'get';
	if (method !== 'get' && method !== 'post') return false;
	var options = {};
	if (form) { var data = new URLSearchParams(new FormData(form));
		if (button.name) data.append(button.name, button.value);
		if (method === 'get') url.search = data.toString();
		else options = { method: 'POST', data: data.toString() }; }
	if (method === 'get' && url.href === rewardUrl.href) return false;
	await read(url.href, options);
	return true; }
function claimVisibleFameReward() { if (dailyPageStopped) return 'stopped';
	var tables = Array.from(document.querySelectorAll('table')).filter(isFameRewardTable);
	var reward = tables.filter(function(table) {
		return !tables.some(function(other) { return table !== other && table.contains(other); }); });
	if (reward.length !== 1) return '名声報酬欄の候補：' + reward.length + '件';
	var buttons = fameRewardButtons(document, true);
	if (buttons.length !== 1) return '受け取りボタン候補：' + buttons.length + '件';
	if (fameClaimClicked) return 'claimed';
	fameClaimClicked = true; sessionStorage.setItem('bro3_fame_coordinate_pending', String(Date.now()));
	dailyLog('達成画面の名声報酬を受け取る'); watchFameQuestAction(buttons[0], true);
	return 'claimed'; }
var fameActionInProgress = false; var fameClaimClicked = false;
function watchFameQuestAction(control, claiming) { fameActionInProgress = true;
	var attempts = 0; var initialUrl = location.href; var initialContent = document.body.textContent; control.click();
	function check() { if (dailyPageStopped || !g_options[OPT_FAME_ONLY]) return;
		var changed = location.href !== initialUrl || !control.isConnected ||
			!control.getClientRects().length;
		if (!claiming && claimVisibleFameReward() === 'claimed') return;
		if (changed && (location.href !== initialUrl || document.body.textContent !== initialContent)) {
			var list = document.querySelector('#questB3_table');
			var rewardPage = new URLSearchParams(location.search).get('c') === '1';
			if (list && (claiming || !rewardPage)) { fameActionInProgress = false;
				fameClaimClicked = false; resumePendingFameQuest();
				return; } }
		if (++attempts < 40) setTimeout(check, 250);
		else { fameActionInProgress = false; showFameRewardStatus('名声クエスト：操作後の画面更新を確認できません'); } }
	setTimeout(check, 250); }
function showFameRewardStatus(message) { dailyLog(message); var link = document.getElementById('Auto_Daily_Quest');
	if (link) link.after(Object.assign(document.createElement('div'), { textContent: message })); }
function resumeFameQuestPage() { var params = new URLSearchParams(location.search);
	if (params.get('c') === '1' && (params.get('quest_type') || '0') === '0' || normalizeFameQuestName(document.body.textContent).includes('クエスト達成!')) { var attempts = 0;
		function checkReward() { var result = claimVisibleFameReward();
			if (result === 'claimed' || result === 'stopped') return;
			if (++attempts < 12) { setTimeout(checkReward, 250);
				return; }
			showFameRewardStatus('名声報酬を受領できません：' + result); }
		checkReward();
		return; }
	if (claimVisibleFameReward() === 'claimed') return;
	resumePendingFameQuest(); }
async function runFameAndRewards() { await runFameQuests();
	if (dailyPageStopped) return;
	var city = sessionStorage.getItem('bro3_fame_return_city');
	if (city && location.pathname === '/quest/index.php' && document.querySelector('#questB3_table') &&
		!new URLSearchParams(location.search).has('c') &&
		!isFameQuestDetail(new URL(location.href), location.origin)) { var url = new URL(city, location.origin);
		sessionStorage.removeItem('bro3_fame_return_city');
		if (url.origin === location.origin && url.pathname === '/village.php') {
			sessionStorage.setItem('bro3_fame_returned', '1'); location.assign(url.href);
			return; } }
	receiveRewards(); }
function resumePendingFameQuest() { var key = 'bro3_fame_coordinate_pending';
	var pending = Number(sessionStorage.getItem(key)); sessionStorage.removeItem(key);
	if (pending && Date.now() - pending < 60000) { runFameAndRewards();
		return; }
	var params = new URLSearchParams(location.search);
	if (document.querySelector('#questB3_table') && !params.has('c') &&
		!isFameQuestDetail(new URL(location.href), location.origin) && !dailyRunStarted) { dailyRunStarted = true;
		runFameAndRewards();
		return; }
	confirmFameCoordinates(); }
var dailyRunStarted = false; var dailyStartDelay = 5000; ( function() { loadSettings(); addOpenSettingLink();
	console.log(SERVER+'*** bro3_quest ***');
	if (location.pathname == "/village.php") { var base = document.querySelector('#basepoint .xy');
		var coordinates = base && base.textContent.match(/\(\s*-?\d+\s*,\s*-?\d+\s*\)/);
		dailyLog('都市を表示' + (coordinates ? ' ' + coordinates[0] : '')); watchDailyNavigation(); refreshYorozuCount();
		if (sessionStorage.getItem('bro3_fame_returned')) { sessionStorage.removeItem('bro3_fame_returned');
			receiveRewards(); } else { sessionStorage.removeItem('bro3_fame_return_city');
			setTimeout(runDailyQuest, dailyStartDelay); }
	} else if (location.pathname.startsWith("/quest/") && g_options[OPT_FAME_ONLY]) { watchDailyNavigation();
		resumeFameQuestPage(); }
})(); function runDailyQuest() {
	if (dailyRunStarted || dailyPageStopped || document.hidden || location.pathname !== "/village.php") return;
	dailyRunStarted = true; dailyLog('都市画面でデイリーを自動開始');
	if (g_options[OPT_FEATURE_03]) openAllReports();
if (g_options[OPT_RECEIVE_01] || g_options[OPT_FEATURE_07]) yorozudas();
	if (g_options[OPT_FEATURE_04] || g_options[OPT_FEATURE_06]) { receiveLoginBonus(); }
	if (g_options[OPT_FAME_ONLY]) { runFameAndRewards();
		return; }
	if (g_options[OPT_FEATURE_05]) { acceptTrainingQuest(); }
	if (g_options[OPT_RECEIVE_03]) { moveFromInbox(); }
	if (g_options[OPT_FEATURE_02]) { joryoku(); }
 runRepeatQuests(); }
var repeatQuestRunning = false;
function repeatQuestRewards() { if (dailyPageStopped || g_options[OPT_FAME_ONLY]) { repeatQuestRunning = false; return; } receiveRewards(function() { dailyLog("繰り返しクエストの報酬確認完了。15秒後に再確認"); repeatQuestRunning = false; if (!dailyPageStopped && !g_options[OPT_FAME_ONLY]) setTimeout(runRepeatQuests, 15000); }); }
function runRepeatQuests() { if (repeatQuestRunning || dailyPageStopped || g_options[OPT_FAME_ONLY] || location.pathname !== "/village.php") return; if (document.hidden) { setTimeout(runRepeatQuests, 15000); return; } repeatQuestRunning = true; dailyLog("繰り返しクエストの確認開始");
	acceptAttentionQuest(function(quest_list){ for (var i = 0; i < quest_list.length; i++){
			var quest_id = parseInt(quest_list[i],10);
			if (quest_id == ID_SHOGATSU && DONATE_SHOGATSU_RICE > 0) { postDonate(DONATE_SHOGATSU_RICE, repeatQuestRewards);
				return; }
			if (quest_id == ID_DONATE && g_options[OPT_QUEST_01]){ postDonate(500, repeatQuestRewards);
				return; }
			if (quest_id == ID_DUEL && g_options[OPT_QUEST_02]){ duel(function(worked){repeatQuestRewards();});
				return; } }
		repeatQuestRewards(); }); }
function addOpenSettingLink() { var openLink = d.createElement("a"); openLink.id = "Auto_Daily_Quest";
		openLink.href = "javascript:void(0);"; openLink.style.marginTop = "0px"; openLink.style.marginLeft = "0px";
		openLink.textContent = " [自動デイリークエ]"; openLink.title = "自動デイリーの設定を開く"; openLink.style.font = "10px 'ＭＳ ゴシック'";
		openLink.style.color = "#FFFFFF"; openLink.style.cursor = "pointer";
		openLink.addEventListener("click", function() { openSettingBox(); }, true);
	var sidebar_list = xpath('//*[@class="sideBox"]', d);
	if (sidebar_list.snapshotLength) { sidebar_list.snapshotItem(0).appendChild(openLink); } }
function openSettingBox() { closeSettingBox(); loadSettings();
	var COLOR_FRAME = "#333333"; var COLOR_BASE	= "#654634"; var COLOR_TITLE = "#FFCC00"; var COLOR_BACK	= "#FFF2BB";
	var FONTSTYLE = "bold 10px 'ＭＳ ゴシック'"; var popupLeft = getVALUE("popup_left", 150);
	var popupTop  = getVALUE("popup_top", 150);
	if (popupLeft < 0) popupLeft = 0;
	if (popupTop < 0) popupTop = 0;
	var ADContainer = d.createElement("div"); ADContainer.id = "ADContainer"; ADContainer.style.position = "absolute";
		ADContainer.style.color = COLOR_BASE; ADContainer.style.backgroundColor = COLOR_FRAME; ADContainer.style.opacity= 1.0;
		ADContainer.style.border = "solid 2px black"; ADContainer.style.left = popupLeft + "px";
		ADContainer.style.top = popupTop + "px"; ADContainer.style.font = FONTSTYLE; ADContainer.style.padding = "2px";
		ADContainer.style.MozBorderRadius = "4px";
		ADContainer.style.zIndex = 9999;
		ADContainer.style.width = "550px";
	d.body.appendChild(ADContainer);
	$e(ADContainer, "mousedown", function(event){ if( event.target != $("ADContainer")) {return false;}
		g_MD="ADContainer";
		g_MX=event.pageX-parseInt(this.style.left,10);
		g_MY=event.pageY-parseInt(this.style.top,10);
		event.preventDefault(); });
	$e(d, "mousemove", function(event){ if(g_MD != "ADContainer") return true;
		var ADContainer = $("ADContainer");
		if( !ADContainer ) return true;
		var popupLeft = event.pageX - g_MX; var popupTop  = event.pageY - g_MY;
		ADContainer.style.left = popupLeft + "px";
		ADContainer.style.top = popupTop + "px";
		setVALUE("popup_left", popupLeft);
		setVALUE("popup_top", popupTop); });
	$e(d, "mouseup", function(event){g_MD="";});
	var title = d.createElement("span");
		title.style.color = "#FFFFFF";
		title.style.font = 'bold 120% "ＭＳ ゴシック"';
		title.style.margin = "2px";
		title.innerHTML = "Auto Daily Quest ";
	ADContainer.appendChild(title);
	var version = d.createElement("span");
		version.style.color = COLOR_TITLE;
		version.style.margin = "2px";
		version.innerHTML = " Ver." + VERSION;
	ADContainer.appendChild(version);
	var Setting_Box = d.createElement("table");
		Setting_Box.style.margin = "0px 4px 4px 0px";
		Setting_Box.style.border ="solid 2px black";
		Setting_Box.style.width = "100%";
	var tr100 = d.createElement("tr");
		tr100.style.border = "solid 1px black";
		tr100.style.backgroundColor = COLOR_TITLE;
	var td100 = d.createElement("td");
		td100.colSpan = "1";
		ccreateText(td100, "■ 繰り返しクエスト自動化 ■");
	var tr200 = d.createElement("tr");
		tr200.style.border = "solid 1px black";
		tr200.style.backgroundColor = COLOR_BACK;
	var td200 = d.createElement("td");
		td200.style.padding = "2px";
		td200.style.verticalAlign = "top";
		ccreateCheckBox(td200, OPT_FAME_ONLY, " 開幕用：名声クエストのみ", "都市画面で、名声が報酬の通常クエストを受注し、達成済みの名声報酬を受領します。");
		ccreateCheckBox(td200, OPT_QUEST_01, " [繰り返しクエスト] 自動寄付糧500", "繰り返しクエスト用に同盟へ糧500の寄付を自動で行ないます。");
		ccreateCheckBox(td200, OPT_QUEST_02, " [繰り返しクエスト] 自動デュエル", "繰り返しクエスト用デュエルを1回だけ自動で行ないます。");
			ccreateText(td200, "　");
			ccreateText(td200, "報酬受領", true);
			ccreateText(td200, "※ クエスト報酬のうち、資源以外は自動で受け取ります。");
		ccreateCheckBox(td200, OPT_RECEIVE_01, " 自動でヨロズダスをひく", "クエスト報酬がヨロズダスだった場合、自動でヨロズダスをひきます。");
		ccreateCheckBox(td200, OPT_RECEIVE_02, " クエスト報酬が資源でも自動で受け取る", "クエスト報酬が資源だったときも自動で受け取ります。");
		ccreateCheckBox(td200, OPT_RECEIVE_03, " アイテム受信箱から便利アイテムへ移動", "受信箱内のアイテムを自動で便利アイテムへ移動します。");
			ccreateText(td200, "　");
			ccreateText(td200, "その他の機能", true);
		ccreateCheckBox(td200, OPT_FEATURE_02, " 自動助力", "同盟施設に祈祷所がある場合、自動で助力を行ないます。");
		ccreateCheckBox(td200, OPT_FEATURE_03, " 全ての報告書を既読にする", "報告書タブにあるボタンを自動で押します。");
		ccreateCheckBox(td200, OPT_FEATURE_04, " 洛陽への路 通算ログイン報酬を受取る", "洛陽への路の通算ログイン報酬を自動で受け取ります。");
		ccreateCheckBox(td200, OPT_FEATURE_05, " 育成クエスト自動受注", "育成クエスト（勝戦の計、攻戦の計）を自動で受注します。");
		ccreateCheckBox(td200, OPT_FEATURE_07, " ヨロズダスの残り回数を資源表示の下部に表示", "現在引けるヨロズダスの内容を資源表示の下部に表示します。");
			ccreateText(td200, "　");
		ccreateCheckBox(td200, OPT_FEATURE_06, " [β機能] 洛陽への路のルートを自動で切り替える", "次の報酬を優先順に比較します。\n1. 拠点建設・研究即完了\n2. 南蛮20％アップ\n3. 自動建築\n4. デッキコスト1拡張(1日)×5\n5. 攻撃力10％アップ\n6. 防御力\n7. 移動速度\n8. デュエル10％アップ\n同順位または該当なしの場合は、選択できる一番下のルートを選びます。");
			ccreateText(td200, "　");
			ccreateText(td200, "　");
	Setting_Box.appendChild(tr100);
	tr100.appendChild(td100);
	Setting_Box.appendChild(tr200);
	tr200.appendChild(td200);
	ADContainer.appendChild(Setting_Box);
	var ButtonBox = d.createElement("div");
		ButtonBox.style.border ="solid 0px";
		ButtonBox.style.margin = "2px";
		ButtonBox.style.padding = "0px";
	ADContainer.appendChild(ButtonBox);
	ccreateText(ButtonBox, "都市画面で保存済みの設定に従って自動実行します。変更は次に都市を開いたときに反映されます。");
	var Button2 = d.createElement("span");
		ccreateButton(Button2, "保存して閉じる", "設定内容を保存してウィンドウを閉じます。", 120, function() { saveSettingBox();
			closeSettingBox();
			if (g_options[OPT_FEATURE_07]) refreshYorozuCount();
			else updateYorozuCount(null); });
	ButtonBox.append(Button2);
	var Button3 = d.createElement("span");
		ccreateButton(Button3, "キャンセル", "設定内容を破棄してウィンドウを閉じます。", 88, function() { closeSettingBox(); });
	ButtonBox.appendChild(Button3);
	if (!g_options[OPT_FAME_ONLY]) { var cancelButton = d.createElement('span');
		ccreateButton(cancelButton, '名声クエスト解除', '受注済みの名声クエストを解除します。', 120, cancelAcceptedFameQuests);
		ButtonBox.appendChild(cancelButton); }
	var diagnosticButton = d.createElement('span');
	ccreateButton(diagnosticButton, '診断ログを表示', '直近の通信と画面移動を表示します。', 120, function() {
		var log = ButtonBox.querySelector('textarea');
		if (!log) { log = d.createElement('textarea');
			log.readOnly = true;
			log.rows = 12;
			log.style.width = '98%';
			ButtonBox.appendChild(log); }
		log.value = GM_getValue(dailyLogKey, []).join('\n') || '記録がありません。';
		log.focus();
		log.select(); });
	ButtonBox.appendChild(diagnosticButton);
	var labelLink = d.createElement(isY ? 'button' : 'a');
	labelLink.textContent = 'ラベル名一括管理';
	if (isY) {
		labelLink.type = 'button';
		labelLink.addEventListener('click', function(event) {
			event.preventDefault();
			stopDailyRequests();
			location.assign('/card/tab_edit.php');
		});
	} else {
		labelLink.href = '/card/tab_edit.php';
		labelLink.target = '_blank';
		labelLink.rel = 'noopener';
	}
	labelLink.style.marginLeft = '8px';
	ButtonBox.appendChild(labelLink); }
function closeSettingBox() { q$('#ADContainer').remove(); }
function getDefaultOptions() { var settings = {};
	settings[OPT_FAME_ONLY] = false;
	settings[OPT_QUEST_01]		= true;
	settings[OPT_QUEST_02]		= true;
	settings[OPT_RECEIVE_01]	= true;
	settings[OPT_RECEIVE_02]	= true;
	settings[OPT_RECEIVE_03]	= true;
	settings[OPT_FEATURE_02]	= true;
	settings[OPT_FEATURE_03]	= true;
	settings[OPT_FEATURE_04]	= true;
	settings[OPT_FEATURE_05]	= true;
	settings[OPT_FEATURE_06]	= false;
	settings[OPT_FEATURE_07]	= true;
	return settings; }
function acceptedFameQuestIds(page) {
	return Array.from(page.querySelectorAll('#questB3_table tr')).flatMap(function(row) {
		var active = row.innerHTML.match(/cancelQuest\(\s*(\d+)\s*,/); var reward = row.cells[2];
		return active && reward && hasFameReward(reward.textContent) ? [active[1]] : []; }); }
var fameCancellationRunning = false;
async function cancelAcceptedFameQuests() {
	if (fameCancellationRunning || g_options[OPT_FAME_ONLY]) return;
	fameCancellationRunning = true;
	var approved, question = '受注済みの名声クエストを解除しますか？\n解除結果が表示されるまで、画面移動や再読み込みをしないでください。';
	try {
		approved = isY ? await new Promise(function(resolve) { window.confirm(question, resolve); }) : window.confirm(question);
	} catch (error) { fameCancellationRunning = false; dailyLog('解除確認を開けません：' + error.message); return; }
	if (!approved || (isY && dailyPageStopped) || g_options[OPT_FAME_ONLY]) { fameCancellationRunning = false; return; }
	var status = document.createElement('div');
	status.setAttribute('role', 'status');
	status.textContent = '受注済みの名声クエストを確認中。解除結果が表示されるまで、画面移動や再読み込みをしないでください。';
	var settingsLink = document.getElementById('Auto_Daily_Quest');
	if (settingsLink) settingsLink.after(status);
	var controller = new AbortController();
	function abort() { controller.abort(); }
	window.addEventListener('pagehide', abort, { once: true });
	async function request(url) {
		if (controller.signal.aborted) throw new Error('解除を中止しました');
		if (!isY) {
			var response = await fetch(url, { credentials: 'same-origin', cache: 'no-store',
				signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15000)]) });
			if (!response.ok) throw new Error('HTTP ' + response.status);
			return response.text();
		}
		var request = q$.ajax({ url: new URL(url, location.href).href, method: 'GET', dataType: 'text', timeout: 15000 });
		function cancel() { request.abort(); }
		controller.signal.addEventListener('abort', cancel, { once: true });
		try { return await request; }
		finally { controller.signal.removeEventListener('abort', cancel); }
	}
	var list = '/quest/index.php?list=1&mode=0&quest_type=0&selected_tab=1&filter_reward=-1&p=';
	async function scan() { var entries = new Map();
		var seen = new Set();
		for (var number = 1; number <= 100 && !controller.signal.aborted; number++) { var url = list + number;
			var html = await request(url); var page = parseDailyHtml(html); var table = page.querySelector('#questB3_table');
			if (!table) throw new Error('クエスト一覧を確認できません');
			var key = table.innerHTML;
			if (seen.has(key)) break;
			seen.add(key);
			acceptedFameQuestIds(page).forEach(function(id) { entries.set(id, url); });
			if (page.querySelectorAll('#questB3_table tr td:first-child').length < 10 && number >= 2) break; }
		return entries; }
	try { var targets = await scan();
		dailyLog('名声クエスト解除 v2.0.37：対象 ' + targets.size + '件');
		for (var [id, url] of targets) { if (controller.signal.aborted || g_options[OPT_FAME_ONLY]) return;
			var frame;
			try { frame = await loadCancellationFrame(url, controller.signal);
				if (controller.signal.aborted || g_options[OPT_FAME_ONLY]) return;
				var questPage = frame.contentDocument;
				if (!questPage || !questPage.querySelector('#questB3_table')) {
					throw new Error('解除用の画面にクエスト一覧が表示されません（ID ' + id + '）'); }
				if (!acceptedFameQuestIds(questPage).includes(id)) { dailyLog('解除用画面に対象がありません：ID ' + id);
					continue; }
				var button = Array.from(questPage.querySelectorAll('#questB3_table [onclick], #questB3_table a[href]')).find(function(control) {
					var operation = (control.getAttribute('onclick') || '') + ' ' + (control.getAttribute('href') || '');
					var match = operation.match(/\bcancelQuest\(\s*(\d+)\s*,/);
					return match && match[1] === id && !control.disabled; });
				if (!button) throw new Error('ゲームのキャンセルボタンを確認できません（ID ' + id + '）');
				status.textContent = '名声クエストを解除中。ゲーム側の確認が出た場合は内容をご確認ください。';
				dailyLog('ゲームのキャンセルボタンを操作：ID ' + id);
				button.click();
				var confirmed = false;
				for (var attempt = 0; attempt < 8 && !controller.signal.aborted; attempt++) {
					await new Promise(function(resolve) { setTimeout(resolve, 500); });
					var updated = parseDailyHtml(await request(url));
					if (updated.querySelector('#questB3_table') && !acceptedFameQuestIds(updated).includes(id)) { confirmed = true;
						break; } }
				if (!confirmed && !controller.signal.aborted) { dailyLog('キャンセル操作後も受注中：ID ' + id);
					break; }
			} finally { if (frame) frame.remove(); } }
		if (controller.signal.aborted || g_options[OPT_FAME_ONLY]) return;
		var remaining = targets.size ? await scan() : new Map();
		if (controller.signal.aborted) return;
		var failed = Array.from(targets.keys()).filter(function(id) { return remaining.has(id); }).length;
		var message = '名声クエストの解除を確認：' + (targets.size - failed) + '件';
		if (failed) message += '。解除を確認できなかったもの：' + failed + '件';
		dailyLog(message);
		status.textContent = message;
		window.alert(message);
	} catch (error) { if (!controller.signal.aborted) { dailyLog('名声クエストの解除結果を確認できません：' + error.message);
			status.textContent = '解除結果を確認できません：' + error.message;
			window.alert(status.textContent); }
	} finally { fameCancellationRunning = false;
		window.removeEventListener('pagehide', abort); } }
function saveSettingBox() { var fameWasEnabled = g_options[OPT_FAME_ONLY];
	q$("#ADContainer input[type=checkbox]").each(function() { g_options[this.id] = this.checked; });
	GM_setValue(SAVENAME + '_options', JSON.stringify(g_options));
	if (fameWasEnabled && !g_options[OPT_FAME_ONLY]) { cancelAcceptedFameQuests(); } }
function loadSettings() { var obj = GM_getValue(SAVENAME + '_options', null);
	if (obj === null) { g_options = migrateSettings(getDefaultOptions());
		return; }
	var saved = JSON.parse(obj);
	g_options = getDefaultOptions();
	Object.keys(g_options).forEach(function(key) { if (typeof saved[key] === 'boolean') g_options[key] = saved[key]; }); }
function migrateSettings(options) { var src = getVALUE("", "");
	if (src !== "") { var Temp1= src.split(DELIMIT1);
		var Temp = Temp1[0].split(DELIMIT2);
		options[OPT_QUEST_01]		= forIntAsBool(Temp[0]);
		options[OPT_QUEST_02]		= forIntAsBool(Temp[1]);
		options[OPT_RECEIVE_01]		= forIntAsBool(Temp[3]);
		options[OPT_RECEIVE_02]		= forIntAsBool(Temp[4]);
		options[OPT_RECEIVE_03]		= forIntAsBool(Temp[5]);
		options[OPT_FEATURE_02]		= forIntAsBool(Temp[7]);
		if (Temp.length > 8) { options[OPT_FEATURE_03] = forIntAsBool(Temp[8]); }
		if (Temp.length > 9) { options[OPT_FEATURE_04] = forIntAsBool(Temp[9]); }
		if (Temp.length > 10) { options[OPT_FEATURE_05] = forIntAsBool(Temp[10]); } }
	return options; }
function ccreateText(container, text, caption = false)
{ var dv = q$("<div />", { style: 'padding: 2px; margin-bottom: 2px' });
	var lb = q$("<label />", { style: 'vertical-align: middle;'
	}).append(text);
	if (caption) { dv.css({ 'background-color': '#FFE000',
			'border': 'solid 1px black',
			'border-left': 'solid 8px black' });
		lb.css('padding-left', '4px'); }
	q$(container).append(dv.append(lb)); }
function ccreateButton(container, text, title, width, func)
{ var btn = q$("<input />", { type: 'button',
		value: text,
		style: `padding: 0px; width: ${width}px; height; 20px; vertical-align: middle`,
		title: title,
		on: { click: func } });
	q$(container).append(" ").append(btn).append(" "); }
function ccreateCheckBox(container, key, text, title)
{ var dv = q$("<div />", { style: 'padding: 1px; padding-left: 2px',
		title: title });
	var cb = q$("<input />", { type: 'checkbox',
		style: 'vertical-align: middle',
		id: key,
		value: 1 });
	if (g_options[key]) { cb.prop('checked', true); }
	var lb = q$("<label />", { for: key,
		style: 'vertical-align: middle'
	}).append(text);
	q$(container).append(dv.append(cb).append(lb));
	return dv; }
function forIntAsBool(value) { return Boolean(parseInt(value, 10)); }
function array_merge(dest, src) { Array.prototype.push.apply(dest, src); } }

    }
})();



75
