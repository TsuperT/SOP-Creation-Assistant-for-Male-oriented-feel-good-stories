var AppStorage = (function () {
  var KEYS = {
    plans: 'sop_plans',
    rhythms: 'sop_rhythms',
    scenes: 'sop_scenes',
    characters: 'sop_characters',
    checklist: 'sop_checklist',
    verifyReports: 'sop_verify_reports',
    dashboard: 'sop_dashboard',
  };

  function get(key) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : [];
    } catch (e) {
      return [];
    }
  }

  function set(key, data) {
    localStorage.setItem(key, JSON.stringify(data));
  }

  function genId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2, 6);
  }

  return {
    // ===== 分卷规划 =====
    getPlans: function () { return get(KEYS.plans); },
    savePlan: function (plan) {
      var list = get(KEYS.plans);
      plan.id = plan.id || genId();
      plan.createdAt = plan.createdAt || new Date().toISOString();
      plan.updatedAt = new Date().toISOString();
      var idx = list.findIndex(function (p) { return p.id === plan.id; });
      if (idx >= 0) {
        list[idx] = plan;
      } else {
        list.unshift(plan);
      }
      set(KEYS.plans, list);
      return plan;
    },
    deletePlan: function (id) {
      var list = get(KEYS.plans).filter(function (p) { return p.id !== id; });
      set(KEYS.plans, list);
    },

    // ===== 节奏设计 =====
    getRhythms: function () { return get(KEYS.rhythms); },
    saveRhythm: function (rhythm) {
      var list = get(KEYS.rhythms);
      rhythm.id = rhythm.id || genId();
      rhythm.createdAt = rhythm.createdAt || new Date().toISOString();
      var idx = list.findIndex(function (r) { return r.id === rhythm.id; });
      if (idx >= 0) {
        list[idx] = rhythm;
      } else {
        list.unshift(rhythm);
      }
      set(KEYS.rhythms, list);
      return rhythm;
    },

    // ===== 场景 =====
    getScenes: function () { return get(KEYS.scenes); },
    saveScene: function (scene) {
      var list = get(KEYS.scenes);
      scene.id = scene.id || genId();
      scene.createdAt = scene.createdAt || new Date().toISOString();
      var idx = list.findIndex(function (s) { return s.id === scene.id; });
      if (idx >= 0) {
        list[idx] = scene;
      } else {
        list.unshift(scene);
      }
      set(KEYS.scenes, list);
      return scene;
    },

    // ===== 角色档案 =====
    getCharacters: function () { return get(KEYS.characters); },
    saveCharacter: function (char) {
      var list = get(KEYS.characters);
      char.id = char.id || genId();
      var idx = list.findIndex(function (c) { return c.id === char.id; });
      if (idx >= 0) {
        list[idx] = char;
      } else {
        list.push(char);
      }
      set(KEYS.characters, list);
      return char;
    },
    deleteCharacter: function (id) {
      var list = get(KEYS.characters).filter(function (c) { return c.id !== id; });
      set(KEYS.characters, list);
    },

    // ===== 校验报告 =====
    getVerifyReports: function () { return get(KEYS.verifyReports); },
    saveVerifyReport: function (report) {
      var list = get(KEYS.verifyReports);
      report.id = report.id || genId();
      report.createdAt = new Date().toISOString();
      list.unshift(report);
      if (list.length > 50) list = list.slice(0, 50);
      set(KEYS.verifyReports, list);
      return report;
    },

    // ===== 检查清单 =====
    getChecklist: function () {
      try {
        var raw = localStorage.getItem(KEYS.checklist);
        return raw ? JSON.parse(raw) : {};
      } catch (e) { return {}; }
    },
    saveChecklist: function (data) {
      set(KEYS.checklist, data);
    },

    // ===== 仪表盘状态 =====
    getDashboard: function () {
      try {
        var raw = localStorage.getItem(KEYS.dashboard);
        return raw ? JSON.parse(raw) : {};
      } catch (e) { return {}; }
    },
    saveDashboard: function (data) {
      set(KEYS.dashboard, data);
    },

    genId: genId,
  };
})();
