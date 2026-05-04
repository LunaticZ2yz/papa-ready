/* ==========================================================================
   准爸爸助手 · 搜索引擎
   依赖：fuse.min.js (Fuse v7)、app.js (PPR.Store / PPR.Util)
   ========================================================================== */

(function (global) {
  'use strict';

  const Util = global.PPR && global.PPR.Util;
  const Store = global.PPR && global.PPR.Store;

  let _qaItems = [];
  let _synonyms = null;
  let _fuse = null;
  let _ready = false;

  const FUSE_OPTIONS = {
    keys: [
      { name: 'question', weight: 3 },
      { name: 'aliases', weight: 2 },
      { name: 'tldr', weight: 1 },
      { name: 'subcategory', weight: 1 },
      { name: 'details', weight: 0.5 }
    ],
    threshold: 0.4,
    distance: 100,
    minMatchCharLength: 2,
    includeScore: true,
    includeMatches: true,
    ignoreLocation: true,
    useExtendedSearch: false
  };

  /**
   * 初始化：加载 qa.json 和 synonyms.json，建索引。
   */
  async function init(opts) {
    opts = opts || {};
    const qaUrl = opts.qa || '../content/qa.json';
    const synUrl = opts.synonyms || '../content/synonyms.json';

    const [qaData, synData] = await Promise.all([
      fetch(qaUrl).then(r => r.json()),
      fetch(synUrl).then(r => r.json())
    ]);

    _qaItems = qaData.items || [];
    _synonyms = synData;
    _fuse = new Fuse(_qaItems, FUSE_OPTIONS);
    _ready = true;
    return { count: _qaItems.length };
  }

  function isReady() { return _ready; }

  function getAllItems() { return _qaItems.slice(); }

  function getItem(id) {
    return _qaItems.find(x => x.id === id) || null;
  }

  function getSynonyms() { return _synonyms; }

  /**
   * 查询预处理：把输入扩展为多个候选词数组。
   */
  function expandQuery(input) {
    if (!input) return [];
    const q = input.trim().toLowerCase();
    if (!q) return [];

    const candidates = new Set([q, input.trim()]);

    // 1. 拼音首字母映射（小写匹配）
    if (_synonyms && _synonyms.pinyinMap) {
      Object.entries(_synonyms.pinyinMap).forEach(([k, v]) => {
        if (q === k.toLowerCase() || q.indexOf(k.toLowerCase()) >= 0) {
          candidates.add(v);
          // 进一步把映射出的中文再走一次同义词扩展
          if (_synonyms.synonyms && _synonyms.synonyms[v]) {
            _synonyms.synonyms[v].forEach(s => candidates.add(s));
          }
        }
      });
    }

    // 2. 同义词正向扩展（输入命中主词）
    if (_synonyms && _synonyms.synonyms) {
      Object.entries(_synonyms.synonyms).forEach(([key, list]) => {
        if (input.indexOf(key) >= 0) {
          candidates.add(key);
          list.forEach(s => candidates.add(s));
        }
        // 反向：输入是某个同义词，归并到主词
        list.forEach(s => {
          if (input.indexOf(s) >= 0) {
            candidates.add(key);
            list.forEach(s2 => candidates.add(s2));
          }
        });
      });
    }

    // 3. 类别口语化替换
    if (_synonyms && _synonyms.categoryAliases) {
      Object.entries(_synonyms.categoryAliases).forEach(([k, v]) => {
        if (input.indexOf(k) >= 0) {
          candidates.add(input.replace(k, v));
          candidates.add(v);
        }
      });
    }

    return Array.from(candidates).filter(Boolean);
  }

  /**
   * 主查询：返回最多 limit 条结果，按 score 升序，去重。
   * 返回结构：[{ item, score, matches }]
   */
  function query(input, limit) {
    limit = limit || 10;
    if (!_ready) return [];
    if (!input || !input.trim()) return [];

    const queries = expandQuery(input);
    const seen = new Map(); // id → bestResult

    queries.forEach(q => {
      const results = _fuse.search(q);
      results.forEach(r => {
        const id = r.item.id;
        if (!seen.has(id) || seen.get(id).score > r.score) {
          seen.set(id, r);
        }
      });
    });

    const merged = Array.from(seen.values()).sort((a, b) => a.score - b.score);
    return merged.slice(0, limit);
  }

  /**
   * 高频问题（首页用）
   */
  function getHighFrequency() {
    return (_synonyms && _synonyms.highFrequencyQuestions) || [];
  }

  /**
   * 写入搜索历史（封装）
   */
  function recordHistory(input) {
    if (Store) Store.pushSearchHistory(input);
  }

  global.PPR = global.PPR || {};
  global.PPR.Search = {
    init,
    query,
    expandQuery,
    isReady,
    getAllItems,
    getItem,
    getSynonyms,
    getHighFrequency,
    recordHistory
  };

})(window);
