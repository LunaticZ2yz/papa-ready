/* ==========================================================================
   准爸爸助手 · 通用模块
   Store / Pregnancy / Nav / Markdown / Util
   ========================================================================== */

(function (global) {
  'use strict';

  // ---------- Store: LocalStorage 封装 ----------
  const PREFIX = 'ppr.';

  const Store = {
    keys: {
      user: PREFIX + 'user',
      checklistMom: PREFIX + 'checklist.hospitalMom',
      checklistBaby: PREFIX + 'checklist.hospitalBaby',
      checklistNewborn: PREFIX + 'checklist.newborn',
      favorites: PREFIX + 'favorites',
      searchHistory: PREFIX + 'searchHistory',
      viewHistory: PREFIX + 'viewHistory',
      checkups: PREFIX + 'checkups',
      prefs: PREFIX + 'prefs',
      lastVisit: PREFIX + 'lastVisit'
    },

    get(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        if (raw === null) return fallback;
        return JSON.parse(raw);
      } catch (e) {
        console.warn('Store.get error', key, e);
        return fallback;
      }
    },

    set(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
      } catch (e) {
        console.warn('Store.set error', key, e);
        return false;
      }
    },

    remove(key) {
      try { localStorage.removeItem(key); } catch (e) {}
    },

    // 高层助手
    getUser() { return this.get(this.keys.user, null); },
    setUser(u) { return this.set(this.keys.user, u); },
    getPrefs() { return this.get(this.keys.prefs, { fontSize: 'normal', theme: 'light' }); },
    setPrefs(p) { return this.set(this.keys.prefs, p); },

    getChecklist(type) {
      return this.get(this.keys['checklist' + type] || (PREFIX + 'checklist.' + type), {});
    },
    setChecklist(type, obj) {
      return this.set(this.keys['checklist' + type] || (PREFIX + 'checklist.' + type), obj);
    },

    pushSearchHistory(query) {
      if (!query || !query.trim()) return;
      const list = this.get(this.keys.searchHistory, []);
      const filtered = list.filter(x => x.query !== query);
      filtered.unshift({ query: query.trim(), timestamp: Date.now() });
      this.set(this.keys.searchHistory, filtered.slice(0, 10));
    },

    pushViewHistory(qaId) {
      const list = this.get(this.keys.viewHistory, []);
      const filtered = list.filter(x => x !== qaId);
      filtered.unshift(qaId);
      this.set(this.keys.viewHistory, filtered.slice(0, 10));
    },

    toggleFavorite(qaId) {
      const list = this.get(this.keys.favorites, []);
      const idx = list.indexOf(qaId);
      if (idx >= 0) list.splice(idx, 1);
      else list.push(qaId);
      this.set(this.keys.favorites, list);
      return idx < 0; // 是否新增
    },

    isFavorite(qaId) {
      return this.get(this.keys.favorites, []).indexOf(qaId) >= 0;
    },

    exportAll() {
      const dump = {};
      Object.values(this.keys).forEach(k => {
        const v = this.get(k, undefined);
        if (v !== undefined) dump[k] = v;
      });
      return { version: '1.0', exportedAt: new Date().toISOString(), data: dump };
    },

    importAll(payload) {
      if (!payload || !payload.data) return false;
      Object.entries(payload.data).forEach(([k, v]) => this.set(k, v));
      return true;
    },

    clearAll() {
      Object.values(this.keys).forEach(k => this.remove(k));
    }
  };

  // ---------- Pregnancy: 孕周计算 ----------
  const Pregnancy = {
    /**
     * 根据 LMP 返回 {weeks, days, dueDate, daysToDue, stage}
     */
    calc(lmpDate) {
      if (!lmpDate) return null;
      const lmp = new Date(lmpDate);
      if (isNaN(lmp.getTime())) return null;

      const today = new Date();
      const diffMs = today - lmp;
      const diffDays = Math.floor(diffMs / 86400000);
      const weeks = Math.floor(diffDays / 7);
      const days = diffDays % 7;
      const dueDate = new Date(lmp.getTime() + 280 * 86400000);
      const daysToDue = Math.floor((dueDate - today) / 86400000);
      const stage = weeks < 14 ? 'early' : weeks < 28 ? 'mid' : weeks < 42 ? 'late' : 'newborn';
      return { weeks, days, dueDate, daysToDue, stage, lmp };
    },

    /**
     * 由预产期反推 LMP (减 280 天)
     */
    lmpFromDue(dueDate) {
      if (!dueDate) return null;
      const d = new Date(dueDate);
      if (isNaN(d.getTime())) return null;
      const lmp = new Date(d.getTime() - 280 * 86400000);
      return lmp.toISOString().slice(0, 10);
    },

    formatDate(d) {
      if (!d) return '';
      const dt = (d instanceof Date) ? d : new Date(d);
      if (isNaN(dt.getTime())) return '';
      return dt.getFullYear() + '-' +
             String(dt.getMonth() + 1).padStart(2, '0') + '-' +
             String(dt.getDate()).padStart(2, '0');
    }
  };

  // ---------- Nav: 顶部状态条 + 底部 Tab ----------
  const Nav = {
    renderTopBar(el, opts) {
      if (!el) return;
      const user = Store.getUser();
      if (!user || !user.lmpDate) {
        // 未填预产期，不渲染
        return;
      }
      const p = Pregnancy.calc(user.lmpDate);
      if (!p) return;

      const stageText = { early: '孕早期', mid: '孕中期', late: '孕晚期', newborn: '新生儿期' }[p.stage] || '';
      const title = (opts && opts.subject ? opts.subject : '老婆现在') +
                    ` ${p.weeks} 周 +${p.days} 天 · ${stageText}`;
      let sub;
      if (p.daysToDue >= 0) {
        sub = `距离预产期 ${p.daysToDue} 天 · 预产期 ${Pregnancy.formatDate(p.dueDate)}`;
      } else {
        sub = `预产期 ${Pregnancy.formatDate(p.dueDate)} 已过 ${-p.daysToDue} 天`;
      }

      el.innerHTML = `
        <div class="top-bar-inner">
          <div class="top-bar-title">${title}</div>
          <div class="top-bar-sub">${sub}</div>
        </div>
      `;
      el.classList.add('top-bar');
    },

    renderTabBar(el, currentPage) {
      if (!el) return;
      const tabs = [
        { id: 'index', href: 'index.html', icon: '🏠', label: '首页' },
        { id: 'browse', href: 'browse.html', icon: '📚', label: '百科' },
        { id: 'checklist', href: 'checklist.html', icon: '📋', label: '清单' },
        { id: 'emergency', href: 'emergency.html', icon: '🚨', label: '紧急' },
        { id: 'settings', href: 'settings.html', icon: '⚙️', label: '我的' }
      ];
      el.innerHTML = tabs.map(t => `
        <a href="${t.href}" class="tab-item ${t.id === currentPage ? 'active' : ''}">
          <span class="ico">${t.icon}</span>
          <span>${t.label}</span>
        </a>
      `).join('');
      el.classList.add('tab-bar');
    }
  };

  // ---------- Markdown: 轻量渲染 ----------
  const Markdown = {
    render(md) {
      if (!md) return '';
      // 转义 HTML
      let s = md.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      // 标题
      s = s.replace(/^### (.*)$/gm, '<h4>$1</h4>');
      s = s.replace(/^## (.*)$/gm, '<h3>$1</h3>');
      s = s.replace(/^# (.*)$/gm, '<h2>$1</h2>');
      // 粗体 / 斜体
      s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
      s = s.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1<em>$2</em>');
      // 列表
      s = s.replace(/^- (.*)$/gm, '<li>$1</li>');
      s = s.replace(/(<li>[\s\S]*?<\/li>)(?=\s*(?!<li>))/g, '<ul>$1</ul>');
      // 段落
      const blocks = s.split(/\n{2,}/);
      return blocks.map(b => {
        b = b.trim();
        if (!b) return '';
        if (/^<(h[2-4]|ul|ol|p)/.test(b)) return b;
        return '<p>' + b.replace(/\n/g, '<br>') + '</p>';
      }).join('\n');
    }
  };

  // ---------- Util ----------
  const Util = {
    debounce(fn, ms) {
      let t;
      return function (...args) {
        clearTimeout(t);
        t = setTimeout(() => fn.apply(this, args), ms);
      };
    },

    qs(sel, root) { return (root || document).querySelector(sel); },
    qsa(sel, root) { return Array.from((root || document).querySelectorAll(sel)); },

    el(tag, attrs, children) {
      const e = document.createElement(tag);
      if (attrs) Object.entries(attrs).forEach(([k, v]) => {
        if (k === 'class') e.className = v;
        else if (k === 'html') e.innerHTML = v;
        else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
        else e.setAttribute(k, v);
      });
      if (children) {
        (Array.isArray(children) ? children : [children]).forEach(c => {
          if (c == null) return;
          e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
        });
      }
      return e;
    },

    truncate(s, n) {
      if (!s) return '';
      return s.length > n ? s.slice(0, n) + '…' : s;
    },

    escapeHtml(s) {
      if (s == null) return '';
      return String(s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    },

    getQueryParam(name) {
      const u = new URL(location.href);
      return u.searchParams.get(name);
    },

    download(filename, content, mime) {
      const blob = new Blob([content], { type: mime || 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = filename;
      document.body.appendChild(a); a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    },

    /**
     * 应用字号偏好到 <html data-font-size="...">
     */
    applyFontSize() {
      const prefs = Store.getPrefs();
      document.documentElement.setAttribute('data-font-size', prefs.fontSize || 'normal');
    },

    /**
     * 加载 JSON（带相对路径解析）
     */
    async loadJSON(path) {
      const res = await fetch(path);
      if (!res.ok) throw new Error('fetch ' + path + ' failed: ' + res.status);
      return res.json();
    }
  };

  // ---------- 引导：未填预产期 → 跳 settings ----------
  const Guide = {
    /**
     * 在 index.html 调用：若用户未填 lmp/dueDate，弹引导，确认后跳转
     */
    checkOnHome() {
      const user = Store.getUser();
      if (!user || !user.lmpDate) {
        // 简单跳转，避免阻塞渲染
        const wantSetup = !sessionStorage.getItem('ppr.skipGuide');
        if (wantSetup) {
          // 用 modal 询问
          showFirstTimeGuide();
        }
      }
    }
  };

  function showFirstTimeGuide() {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay show';
    overlay.innerHTML = `
      <div class="modal">
        <h2 style="margin-top:0;">欢迎 👋</h2>
        <p>填写老婆的末次月经日期或预产期，应用就能：</p>
        <ul>
          <li>显示当前孕周</li>
          <li>推送本周该做的事</li>
          <li>本地保存清单勾选</li>
        </ul>
        <p class="muted" style="font-size:13px;">所有数据只保存在你的手机上，不上传任何服务器。</p>
        <div class="btn-row" style="margin-top:16px;">
          <button class="btn btn-ghost" id="guide-skip">稍后</button>
          <button class="btn btn-primary" id="guide-setup">去填写</button>
        </div>
      </div>
    `;
    document.body.appendChild(overlay);
    overlay.querySelector('#guide-skip').addEventListener('click', () => {
      sessionStorage.setItem('ppr.skipGuide', '1');
      overlay.remove();
    });
    overlay.querySelector('#guide-setup').addEventListener('click', () => {
      location.href = 'settings.html?firstrun=1';
    });
  }

  // ---------- 暴露 ----------
  global.PPR = { Store, Pregnancy, Nav, Markdown, Util, Guide };

  // 自动应用字号偏好
  document.addEventListener('DOMContentLoaded', () => {
    Util.applyFontSize();
    // 记录上次访问
    Store.set(Store.keys.lastVisit, Date.now());
  });

})(window);
