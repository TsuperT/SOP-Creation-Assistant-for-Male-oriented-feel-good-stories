(function () {
  var currentModule = 'planner';
  var editingCharId = null;

  var SOP_SYSTEM_PROMPT = '你是一位专业的男频网文创作顾问，精通番茄/起点等平台的爆款创作方法论。你的核心知识体系基于以下SOP规范：\n\n' +
    '【分卷三绑定规则】每卷必须绑定「目标节点+能力体系+地图范围」，形成阶梯式成长闭环。\n' +
    '【高潮节奏】每14章1次主高潮，提前7章小高潮铺垫，每章末尾必须有微高潮钩子。\n' +
    '【装逼打脸规则】必须有围观群体+反派公开示弱的羞辱闭环。\n' +
    '【四大铁律】①高潮伏笔前置（提前3章）②成长资质匹配 ③矛盾溯源校验 ④人设一致性。\n' +
    '【红线警示】①未做全本分卷规划 ②单章无微高潮 ③装逼无围观/无羞辱闭环 ④无伏笔/无成长条件。\n\n' +
    '你必须严格按SOP规范输出内容，使用结构化的格式（表格、编号列表等），确保每一项建议都可落地执行。';

  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $$(sel, ctx) { return Array.from((ctx || document).querySelectorAll(sel)); }

  function showLoading(text) {
    $('#loading-text').textContent = text || 'AI 正在生成中...';
    $('#loading-overlay').style.display = 'flex';
  }

  function hideLoading() {
    $('#loading-overlay').style.display = 'none';
  }

  function streamToElement(el, messages, onComplete, extraText) {
    el.innerHTML = '';
    el.classList.add('streaming-cursor');
    showLoading();

    var fullText = '';

    APIClient.streamChat(
      messages,
      function onChunk(chunk) {
        fullText += chunk;
        el.innerHTML = renderMarkdown(fullText);
        el.scrollTop = el.scrollHeight;
      },
      function onDone() {
        el.classList.remove('streaming-cursor');
        hideLoading();
        if (onComplete) onComplete(fullText);
      },
      function onError(err) {
        el.classList.remove('streaming-cursor');
        el.innerHTML = '<p class="md-p"><span class="st-fail">❌ 错误：' + escapeHtml(err) + '</span></p>';
        hideLoading();
      }
    );
  }

  function testApiConnection() {
    var provider = AppConfig.getActiveProvider();
    if (!provider || !provider.apiKey) {
      alert('请先配置 API Key');
      return;
    }

    var statusEl = $('#status-connection');
    statusEl.textContent = '测试中...';
    statusEl.className = 'status-value testing';

    var testMessages = [
      { role: 'user', content: 'Hello' }
    ];

    APIClient.streamChat(
      testMessages,
      function onChunk() {},
      function onDone() {
        statusEl.textContent = '连接成功';
        statusEl.className = 'status-value success';
      },
      function onError(err) {
        statusEl.textContent = '连接失败: ' + err;
        statusEl.className = 'status-value error';
      }
    );
  }

  function escapeHtml(text) {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function inlineFmt(text) {
    text = text.replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>');
    text = text.replace(/\*(.*?)\*/g, '<em>$1</em>');
    text = text.replace(/`([^`]+)`/g, '<code class="md-code">$1</code>');
    text = text.replace(/【([^】]+)】/g, '<span class="md-tag">【$1】</span>');
    text = text.replace(/✅/g, '<span class="st-pass">✅</span>');
    text = text.replace(/⚠️/g, '<span class="st-warn">⚠️</span>');
    text = text.replace(/🔴/g, '<span class="st-fail">🔴</span>');
    return text;
  }

  function buildTable(rows) {
    if (!rows.length) return '';
    var h = '<div class="md-table-wrap"><table class="md-table"><thead><tr>';
    rows[0].forEach(function (c) { h += '<th>' + inlineFmt(c) + '</th>'; });
    h += '</tr></thead>';
    if (rows.length > 1) {
      h += '<tbody>';
      for (var i = 1; i < rows.length; i++) {
        h += '<tr>';
        rows[i].forEach(function (c) { h += '<td>' + inlineFmt(c) + '</td>'; });
        h += '</tr>';
      }
      h += '</tbody>';
    }
    h += '</table></div>';
    return h;
  }

  function renderMarkdown(text) {
    if (!text) return '';
    var lines = text.split('\n');
    var result = [];
    var inTable = false, tableRows = [];
    var inList = false, listType = '';
    var prevEmpty = false;

    function closeOpen() {
      if (inTable) { result.push(buildTable(tableRows)); tableRows = []; inTable = false; }
      if (inList) { result.push('</' + listType + '>'); inList = false; }
    }

    for (var i = 0; i < lines.length; i++) {
      var trimmed = lines[i].trim();

      if (!trimmed) {
        closeOpen();
        if (!prevEmpty) { result.push('<div class="md-gap"></div>'); prevEmpty = true; }
        continue;
      }
      prevEmpty = false;

      var hm = trimmed.match(/^(#{1,4})\s+(.+)$/);
      if (hm) {
        closeOpen();
        var lv = hm[1].length;
        result.push('<h' + (lv + 1) + ' class="md-h md-h' + lv + '">' + inlineFmt(hm[2]) + '</h' + (lv + 1) + '>');
        continue;
      }

      if (/^[-*_]{3,}\s*$/.test(trimmed)) {
        closeOpen();
        result.push('<hr class="md-hr">');
        continue;
      }

      if (/^\|.*\|$/.test(trimmed)) {
        if (/^\|[\s\-:|]+\|$/.test(trimmed)) continue;
        if (!inTable) { closeOpen(); inTable = true; }
        tableRows.push(trimmed.split('|').slice(1, -1).map(function (c) { return c.trim(); }));
        continue;
      }
      if (inTable) closeOpen();

      if (/^\d+[.)、]\s/.test(trimmed)) {
        if (!inList || listType !== 'ol') { closeOpen(); result.push('<ol class="md-ol">'); inList = true; listType = 'ol'; }
        result.push('<li>' + inlineFmt(trimmed.replace(/^\d+[.)、]\s+/, '')) + '</li>');
        continue;
      }

      if (/^[-*+]\s/.test(trimmed)) {
        if (!inList || listType !== 'ul') { closeOpen(); result.push('<ul class="md-ul">'); inList = true; listType = 'ul'; }
        result.push('<li>' + inlineFmt(trimmed.replace(/^[-*+]\s+/, '')) + '</li>');
        continue;
      }

      closeOpen();
      result.push('<p class="md-p">' + inlineFmt(trimmed) + '</p>');
    }
    closeOpen();
    return result.join('\n');
  }

  // ===== 导航 =====
  function switchModule(name) {
    currentModule = name;
    $$('.nav-item').forEach(function (item) {
      item.classList.toggle('active', item.dataset.module === name);
    });
    $$('.module-panel').forEach(function (panel) {
      panel.classList.toggle('show', panel.dataset.panel === name);
    });
    var activeItem = $('.nav-item[data-module="' + name + '"]');
    if (activeItem) {
      $('#page-title').textContent = activeItem.textContent.trim();
    }
    if (name === 'dashboard') refreshDashboard();
    if (name === 'character') renderCharacterList();
    closeSidebar();
  }

  function openSidebar() {
    $('#sidebar').classList.add('open');
    var overlay = $('#sidebar-overlay');
    overlay.classList.add('active');
    requestAnimationFrame(function () {
      overlay.classList.add('visible');
    });
  }

  function closeSidebar() {
    $('#sidebar').classList.remove('open');
    var overlay = $('#sidebar-overlay');
    overlay.classList.remove('visible');
    setTimeout(function () {
      overlay.classList.remove('active');
    }, 300);
  }

  function isSidebarOpen() {
    return $('#sidebar').classList.contains('open');
  }

  // ===== 设置弹窗 =====
  function openSettings() {
    var grid = $('#provider-grid');
    grid.innerHTML = '';
    var providers = AppConfig.getProviders();
    var activeId = AppConfig.getActiveProviderId();

    providers.forEach(function (p) {
      var card = document.createElement('div');
      card.className = 'p-card' + (p.id === activeId ? ' sel' : '');
      card.innerHTML = '<div class="p-name">' + p.name + '</div>';
      card.addEventListener('click', function () {
        $$('.p-card').forEach(function (c) { c.classList.remove('sel'); });
        card.classList.add('sel');
        AppConfig.setActiveProvider(p.id);
        loadProviderSettings(p.id);
        updateCurrentStatus();
      });
      grid.appendChild(card);
    });

    loadProviderSettings(activeId);
    updateCurrentStatus();
    $('#settings-modal').style.display = 'flex';
  }

  function loadProviderSettings(id) {
    var p = AppConfig.getProviders().find(function (x) { return x.id === id; });
    if (!p) return;
    $('#setting-base-url').value = p.baseUrl || '';
    $('#setting-api-key').value = p.apiKey || '';
    $('#setting-model').value = p.model || '';
  }

  function saveSettings() {
    var activeId = AppConfig.getActiveProviderId();
    AppConfig.updateProvider(activeId, {
      baseUrl: $('#setting-base-url').value.trim(),
      apiKey: $('#setting-api-key').value.trim(),
      model: $('#setting-model').value.trim(),
    });
    updateCurrentStatus();
    $('#settings-modal').style.display = 'none';
  }

  function addProvider() {
    var name = prompt('请输入提供商名称：');
    if (!name) return;

    var type = prompt('请输入API类型（openai/anthropic）：', 'openai');
    if (!type) return;

    var baseUrl = prompt('请输入API Base URL：', 'https://api.example.com/v1');
    if (!baseUrl) return;

    var model = prompt('请输入默认模型名称：', 'gpt-4');
    if (!model) return;

    var newProvider = {
      name: name,
      type: type,
      baseUrl: baseUrl,
      apiKey: '',
      model: model,
    };

    AppConfig.addProvider(newProvider);
    openSettings();
  }

  function deleteProvider() {
    var activeId = AppConfig.getActiveProviderId();
    var providers = AppConfig.getProviders();
    var provider = providers.find(function (p) { return p.id === activeId; });

    if (!provider) return;

    if (providers.length <= 1) {
      alert('不能删除最后一个提供商');
      return;
    }

    if (confirm('确定要删除提供商 "' + provider.name + '" 吗？')) {
      if (AppConfig.deleteProvider(activeId)) {
        openSettings();
      }
    }
  }

  function exportConfig() {
    var configJson = AppConfig.exportConfig();
    var blob = new Blob([configJson], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'api_config_' + new Date().toLocaleDateString() + '.json';
    a.click();
    URL.revokeObjectURL(a.href);
  }

  function importConfig() {
    var input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = function (e) {
      var file = e.target.files[0];
      if (!file) return;

      var reader = new FileReader();
      reader.onload = function (e) {
        var content = e.target.result;
        if (AppConfig.importConfig(content)) {
          alert('配置导入成功！');
          openSettings();
        } else {
          alert('配置导入失败，请检查文件格式');
        }
      };
      reader.readAsText(file);
    };
    input.click();
  }

  function updateCurrentStatus() {
    var provider = AppConfig.getActiveProvider();
    var providerNameEl = $('#status-provider');
    var connectionEl = $('#status-connection');

    if (provider) {
      providerNameEl.textContent = provider.name;
    } else {
      providerNameEl.textContent = '未选择';
    }

    connectionEl.textContent = '未测试';
    connectionEl.className = 'status-value';
  }

  // ===== 模块A：分卷规划器 =====
  function generatePlan() {
    var genre = $('#p-genre').value.trim();
    var goldfinger = $('#p-goldfinger').value.trim();
    var protagonist = $('#p-protagonist').value.trim();
    var worldview = $('#p-worldview').value.trim();
    var mainline = $('#p-mainline').value.trim();
    var totalWords = parseInt($('#p-total-words').value) || 120;
    var volumeCount = parseInt($('#p-volume-count').value) || 8;

    if (!genre || !goldfinger || !protagonist) {
      alert('请至少填写：小说类型、金手指设定、主角人设');
      return;
    }

    var userMsg = '请为以下小说生成完整的分卷规划表。\n\n' +
      '【基础设定】\n' +
      '- 小说类型：' + genre + '\n' +
      '- 金手指：' + goldfinger + '\n' +
      '- 主角人设：' + protagonist + '\n' +
      '- 世界观：' + (worldview || '待定') + '\n' +
      '- 核心主线：' + (mainline || '待定') + '\n' +
      '- 预计总字数：' + totalWords + '万字\n' +
      '- 预计分卷数：' + volumeCount + '卷\n\n' +
      '请严格按以下格式输出每一卷：\n\n' +
      '【第X卷】卷名\n' +
      '1. 核心目标节点：（本卷主角要达成的核心目标，与主线强关联）\n' +
      '2. 能力体系层级：（本卷能力上限与突破节点）\n' +
      '3. 地图范围：（本卷解锁的地图/势力范围，遵循「权限/视野/势力层级逐级解锁」逻辑）\n' +
      '4. 核心反派/冲突：（本卷主要反派与矛盾）\n' +
      '5. 预计章数/字数\n' +
      '6. 主高潮节点安排（每14章1次主高潮，标注具体章节位置）\n\n' +
      '请确保：\n' +
      '- 每卷字数控制在12-15万字，章数不少于60章\n' +
      '- 地图范围不使用「新手村→城镇→皇城」的模板化设计\n' +
      '- 能力成长形成阶梯式递进，严禁提前解锁超模能力\n' +
      '- 每卷的结束为下一卷做铺垫，形成完整成长链路';

    var messages = [
      { role: 'system', content: SOP_SYSTEM_PROMPT },
      { role: 'user', content: userMsg },
    ];

    var resultCard = $('#plan-result-card');
    resultCard.style.display = 'block';
    var output = $('#plan-output');

    streamToElement(output, messages, function (text) {
      window._lastPlanOutput = text;
      window._lastPlanInput = {
        genre: genre, goldfinger: goldfinger, protagonist: protagonist,
        worldview: worldview, mainline: mainline,
        totalWords: totalWords, volumeCount: volumeCount,
      };
    });
  }

  function savePlan() {
    if (!window._lastPlanOutput) return;
    var plan = AppStorage.savePlan({
      title: (window._lastPlanInput.genre || '未命名') + ' - ' + new Date().toLocaleDateString(),
      input: window._lastPlanInput,
      output: window._lastPlanOutput,
    });
    alert('规划已保存！');
    refreshPlanHistory();
  }

  function refreshPlanHistory() {
    var plans = AppStorage.getPlans();
    var card = $('#plan-history-card');
    var list = $('#plan-history-list');
    if (plans.length === 0) {
      card.style.display = 'none';
      return;
    }
    card.style.display = 'block';
    list.innerHTML = '';
    plans.forEach(function (p) {
      var div = document.createElement('div');
      div.className = 'check-item';
      div.innerHTML =
        '<span style="flex:1;font-size:14px;">' + p.title + '</span>' +
        '<button class="btn btn-sm btn-secondary" data-id="' + p.id + '" data-action="load-plan">查看</button>' +
        '<button class="btn btn-sm btn-danger" data-id="' + p.id + '" data-action="delete-plan">删除</button>';
      list.appendChild(div);
    });
  }

  function loadPlan(id) {
    var plan = AppStorage.getPlans().find(function (p) { return p.id === id; });
    if (!plan) return;
    var resultCard = $('#plan-result-card');
    resultCard.style.display = 'block';
    $('#plan-output').innerHTML = renderMarkdown(plan.output);
    window._lastPlanOutput = plan.output;
    window._lastPlanInput = plan.input;
  }

  // ===== 模块B：节奏设计器 =====
  function generateRhythm() {
    var volumeName = $('#r-volume-name').value.trim();
    var chapterCount = parseInt($('#r-chapter-count').value) || 60;
    var goal = $('#r-volume-goal').value.trim();
    var abilityCap = $('#r-ability-cap').value.trim();
    var mapRange = $('#r-map-range').value.trim();
    var antagonist = $('#r-antagonist').value.trim();

    if (!volumeName || !goal) {
      alert('请至少填写：卷名称和本卷核心目标');
      return;
    }

    var userMsg = '请为以下小说卷设计完整的节奏编排表。\n\n' +
      '【卷信息】\n' +
      '- 卷名：' + volumeName + '\n' +
      '- 总章数：' + chapterCount + '章\n' +
      '- 核心目标：' + goal + '\n' +
      '- 能力上限：' + (abilityCap || '待定') + '\n' +
      '- 地图范围：' + (mapRange || '待定') + '\n' +
      '- 核心反派/冲突：' + (antagonist || '待定') + '\n\n' +
      '请严格按以下规则输出：\n\n' +
      '1. 先输出一个总览表，列出所有主高潮和小高潮的章节位置：\n' +
      '   - 每14章设置1次主高潮（如第14、28、42、56章附近）\n' +
      '   - 每次主高潮前7章设置小高潮铺垫（如第7、21、35、49章附近）\n\n' +
      '2. 然后输出详细的章节节奏表（表格格式），每章包含：\n' +
      '   | 章节 | 类型 | 节奏标签 | 微高潮钩子设计 | 伏笔/铺垫 |\n' +
      '   类型包括：铺垫/递进/小高潮/爆发/主高潮/过渡/微高潮\n\n' +
      '3. 最后输出每个主高潮的详细设计：\n' +
      '   - 爆发的具体内容\n' +
      '   - 收获元素（安全保障/声望/宝物/能力突破/人脉/地盘，至少1项）\n' +
      '   - 前置伏笔清单\n' +
      '   - 观众群体设定\n' +
      '   - 反派示弱方式';

    var messages = [
      { role: 'system', content: SOP_SYSTEM_PROMPT },
      { role: 'user', content: userMsg },
    ];

    var resultCard = $('#rhythm-result-card');
    resultCard.style.display = 'block';

    var visual = $('#rhythm-visual');
    renderRhythmChart(visual, chapterCount);

    var output = $('#rhythm-output');
    streamToElement(output, messages, function (text) {
      window._lastRhythmOutput = text;
      window._lastRhythmInput = {
        volumeName: volumeName, chapterCount: chapterCount,
        goal: goal, abilityCap: abilityCap,
        mapRange: mapRange, antagonist: antagonist,
      };
    });
  }

  function renderRhythmChart(container, totalChapters) {
    var html = '<div class="rhythm-chart">';
    for (var i = 1; i <= Math.min(totalChapters, 80); i++) {
      var cls = 'setup';
      var height = 20 + Math.random() * 30;
      if (i % 14 === 0) {
        cls = 'main-climax';
        height = 90 + Math.random() * 10;
      } else if (i % 14 === 7) {
        cls = 'mini-climax';
        height = 60 + Math.random() * 15;
      } else if (i % 3 === 0) {
        cls = 'micro-hook';
        height = 30 + Math.random() * 20;
      }
      html += '<div class="rhythm-bar ' + cls + '" style="height:' + height + 'px;" title="第' + i + '章"></div>';
    }
    html += '</div>';
    html += '<div class="rhythm-legend">' +
      '<div class="legend-item"><div class="legend-dot" style="background:#ef4444;"></div>主高潮</div>' +
      '<div class="legend-item"><div class="legend-dot" style="background:#f59e0b;"></div>小高潮</div>' +
      '<div class="legend-item"><div class="legend-dot" style="background:#3b82f6;"></div>微高潮</div>' +
      '<div class="legend-item"><div class="legend-dot" style="background:var(--bg-light);"></div>铺垫/过渡</div>' +
      '</div>';
    container.innerHTML = html;
  }

  function saveRhythm() {
    if (!window._lastRhythmOutput) return;
    AppStorage.saveRhythm({
      title: (window._lastRhythmInput.volumeName || '未命名'),
      input: window._lastRhythmInput,
      output: window._lastRhythmOutput,
    });
    alert('节奏设计已保存！');
  }

  // ===== 模块C：场景搭建 =====
  function generateScene() {
    var name = $('#s-scene-name').value.trim();
    var type = $('#s-scene-type').value;
    var bg = $('#s-scene-bg').value.trim();
    var heroStatus = $('#s-hero-status').value.trim();
    var villain = $('#s-villain').value.trim();
    var audience = $('#s-audience').value.trim();
    var foreshadow = $('#s-foreshadow').value.trim();
    var humiliation = $('#s-humiliation').value;

    if (!name || !villain) {
      alert('请至少填写：场景名称和反派设定');
      return;
    }

    var checklist = [
      { id: 'audience', label: '围观群体设定', pass: !!audience },
      { id: 'foreshadow', label: '前置伏笔', pass: !!foreshadow },
      { id: 'humiliation', label: '反派羞辱闭环', pass: !!humiliation },
      { id: 'herostatus', label: '主角底牌/状态', pass: !!heroStatus },
    ];

    renderSceneChecklist(checklist);

    var typeMap = {
      fight: '战斗打脸', reveal: '身份曝光',
      auction: '拍卖/比试', revenge: '复仇逆袭', other: '其他',
    };
    var humiliationMap = {
      kneel: '当众下跪求饶', confess: '当众认怂认错',
      'social-death': '社会性死亡', expel: '被驱逐/废除资格', other: '其他',
    };

    var userMsg = '请按SOP规范设计一个完整的装逼打脸场景。\n\n' +
      '【场景信息】\n' +
      '- 场景名称：' + name + '\n' +
      '- 场景类型：' + typeMap[type] + '\n' +
      '- 背景：' + (bg || '待定') + '\n' +
      '- 主角状态与底牌：' + (heroStatus || '待定') + '\n' +
      '- 反派设定：' + villain + '\n' +
      '- 围观群体：' + (audience || '需要设计') + '\n' +
      '- 前置伏笔：' + (foreshadow || '需要设计') + '\n' +
      '- 羞辱闭环方式：' + humiliationMap[humiliation] + '\n\n' +
      '请按以下结构输出：\n\n' +
      '## 一、场景前铺垫（伏笔与期待建设）\n' +
      '- 前置伏笔清单（至少3章前埋下的伏笔）\n' +
      '- 读者期待方向\n\n' +
      '## 二、冲突引爆设计\n' +
      '- 反派挑衅方式（具体的对白/行为）\n' +
      '- 围观群体反应（分层级：看好戏的/担忧的/中立评判的）\n' +
      '- 矛盾升级节奏（至少3层递进）\n\n' +
      '## 三、打脸爆发设计\n' +
      '- 主角底牌揭晓方式\n' +
      '- 战斗/碾压过程（分步骤，每步都写围观者反应）\n' +
      '- 信息差反转点\n\n' +
      '## 四、反派羞辱闭环\n' +
      '- 反派公开示弱的具体表现\n' +
      '- 围观群体的态度转变\n' +
      '- 社会影响/后续连锁反应\n\n' +
      '## 五、收尾与下一钩子\n' +
      '- 主角收获（声望/资源/人脉等）\n' +
      '- 埋下的新伏笔/钩子';

    var messages = [
      { role: 'system', content: SOP_SYSTEM_PROMPT },
      { role: 'user', content: userMsg },
    ];

    $('#scene-result-card').style.display = 'block';
    var output = $('#scene-output');
    streamToElement(output, messages, function (text) {
      window._lastSceneOutput = text;
    });
  }

  function renderSceneChecklist(items) {
    var container = $('#scene-checklist-items');
    $('#scene-checklist').style.display = 'block';
    container.innerHTML = '';
    items.forEach(function (item) {
      var div = document.createElement('div');
      div.className = 'check-item';
      div.innerHTML =
        '<div class="check-icon ' + (item.pass ? 'pass' : 'fail') + '">' + (item.pass ? '✓' : '✗') + '</div>' +
        '<span>' + item.label + '</span>' +
        '<span style="margin-left:auto;font-size:12px;color:' + (item.pass ? 'var(--success)' : 'var(--danger)') + ';">' +
        (item.pass ? '已填写' : '缺失，建议补充') + '</span>';
      container.appendChild(div);
    });
  }

  function saveScene() {
    if (!window._lastSceneOutput) return;
    AppStorage.saveScene({
      name: $('#s-scene-name').value.trim() || '未命名场景',
      output: window._lastSceneOutput,
    });
    alert('场景已保存！');
  }

  // ===== 模块D：逻辑校验器 =====
  function runVerify() {
    var contentType = $('#v-content-type').value;
    var content = $('#v-content').value.trim();
    var context = $('#v-context').value.trim();
    var checkF = $('#v-check-foreshadow').checked;
    var checkG = $('#v-check-growth').checked;
    var checkC = $('#v-check-conflict').checked;
    var checkChar = $('#v-check-character').checked;

    if (!content) {
      alert('请粘贴待校验内容');
      return;
    }

    var typeMap = {
      outline: '大纲/规划', chapter: '单章正文',
      scene: '打脸/战斗场景', 'full-volume': '整卷内容',
    };

    var checks = [];
    if (checkF) checks.push('① 伏笔前置检查：每次大/小高潮是否提前至少3章预埋伏笔');
    if (checkG) checks.push('② 成长资质匹配：主角能力/声望/地位提升是否满足明确前置条件');
    if (checkC) checks.push('③ 矛盾溯源校验：核心冲突是否关联前期剧情，有无空降反派/冲突');
    if (checkChar) checks.push('④ 人设一致性：主角行事风格是否与人设匹配，反派/配角行为是否自洽');

    var userMsg = '请对以下内容进行严格的SOP逻辑校验。\n\n' +
      '【内容类型】' + typeMap[contentType] + '\n\n' +
      '【待校验内容】\n' + content + '\n\n' +
      (context ? '【补充背景】\n' + context + '\n\n' : '') +
      '【校验项目】\n' + checks.join('\n') + '\n\n' +
      '请按以下格式输出校验报告：\n\n' +
      '## 总评\n' +
      '- 整体评分：X/10\n' +
      '- 通过项数：X/4\n' +
      '- 风险等级：低风险/中风险/高风险\n\n' +
      '## 逐项校验\n' +
      '对每个校验项分别输出：\n' +
      '- 状态：✅通过 / ⚠️警告 / 🔴红线\n' +
      '- 具体分析（引用原文问题位置）\n' +
      '- 修改建议（给出具体的修改方案）\n\n' +
      '## 红线预警\n' +
      '列出所有触发SOP红线的问题（如有）\n\n' +
      '## 优化建议\n' +
      '按优先级排列的改进建议清单';

    var messages = [
      { role: 'system', content: SOP_SYSTEM_PROMPT + '\n\n你是一个严格的质量校验专家，必须客观评估每一项，不允许敷衍通过。发现问题必须明确指出并给出修改方案。' },
      { role: 'user', content: userMsg },
    ];

    $('#verify-result-card').style.display = 'block';
    var output = $('#verify-output');
    var scoreDiv = $('#verify-score');
    scoreDiv.innerHTML = '';

    streamToElement(output, messages, function (text) {
      renderVerifyScore(scoreDiv, text);
      AppStorage.saveVerifyReport({
        contentType: contentType,
        contentPreview: content.substring(0, 200),
        result: text,
      });
    });
  }

  function renderVerifyScore(container, text) {
    var passCount = (text.match(/✅/g) || []).length;
    var warnCount = (text.match(/⚠️/g) || []).length;
    var failCount = (text.match(/🔴/g) || []).length;

    container.innerHTML =
      '<div class="score-item ' + (passCount > 2 ? 'pass' : 'warn') + '">' +
        '<div class="score-value">' + passCount + '</div>' +
        '<div class="score-label">通过项</div>' +
      '</div>' +
      '<div class="score-item ' + (warnCount > 0 ? 'warn' : 'pass') + '">' +
        '<div class="score-value">' + warnCount + '</div>' +
        '<div class="score-label">警告项</div>' +
      '</div>' +
      '<div class="score-item ' + (failCount > 0 ? 'fail' : 'pass') + '">' +
        '<div class="score-value">' + failCount + '</div>' +
        '<div class="score-label">红线项</div>' +
      '</div>';
  }

  function saveVerifyReport() {
    alert('校验报告已在生成时自动保存');
  }

  // ===== 模块E：人设一致性 =====
  function renderCharacterList() {
    var chars = AppStorage.getCharacters();
    var grid = $('#character-list');

    if (chars.length === 0) {
      grid.innerHTML = '<div class="empty-state"><div class="empty-icon">👤</div><p>暂无角色档案，点击下方添加</p></div>';
      return;
    }

    grid.innerHTML = '';
    var roleNames = {
      protagonist: '主角', ally: '盟友/配角',
      villain: '反派', neutral: '中立角色',
    };

    chars.forEach(function (c) {
      var div = document.createElement('div');
      div.className = 'character-card';
      div.innerHTML =
        '<div class="char-name">' + c.name + '</div>' +
        '<span class="char-role ' + c.role + '">' + (roleNames[c.role] || c.role) + '</span>' +
        '<div class="char-preview">' + (c.personality || '暂无描述') + '</div>' +
        '<div class="char-actions">' +
          '<button data-id="' + c.id + '" data-action="edit-char" title="编辑">✏️</button>' +
          '<button data-id="' + c.id + '" data-action="delete-char" title="删除">🗑️</button>' +
        '</div>';
      grid.appendChild(div);
    });
  }

  function showCharacterForm(char) {
    editingCharId = char ? char.id : null;
    $('#character-form-title').textContent = char ? '编辑角色' : '添加角色';
    $('#c-name').value = char ? char.name : '';
    $('#c-role').value = char ? char.role : 'protagonist';
    $('#c-personality').value = char ? char.personality : '';
    $('#c-ability').value = char ? char.ability : '';
    $('#c-background').value = char ? char.background : '';
    $('#c-relationships').value = char ? char.relationships : '';
    $('#character-form-card').style.display = 'block';
  }

  function saveCharacter() {
    var name = $('#c-name').value.trim();
    if (!name) {
      alert('请填写角色名称');
      return;
    }
    AppStorage.saveCharacter({
      id: editingCharId || undefined,
      name: name,
      role: $('#c-role').value,
      personality: $('#c-personality').value.trim(),
      ability: $('#c-ability').value.trim(),
      background: $('#c-background').value.trim(),
      relationships: $('#c-relationships').value.trim(),
    });
    $('#character-form-card').style.display = 'none';
    editingCharId = null;
    renderCharacterList();
  }

  function deleteCharacter(id) {
    if (!confirm('确定删除该角色？')) return;
    AppStorage.deleteCharacter(id);
    renderCharacterList();
  }

  function checkCharacterConsistency() {
    var content = $('#c-check-content').value.trim();
    var chars = AppStorage.getCharacters();

    if (!content) {
      alert('请粘贴待检查内容');
      return;
    }
    if (chars.length === 0) {
      alert('请先添加角色档案');
      return;
    }

    var charProfiles = chars.map(function (c) {
      return '【' + c.name + '】\n' +
        '- 定位：' + c.role + '\n' +
        '- 性格：' + (c.personality || '未设定') + '\n' +
        '- 能力：' + (c.ability || '未设定') + '\n' +
        '- 背景/动机：' + (c.background || '未设定') + '\n' +
        '- 关系：' + (c.relationships || '未设定');
    }).join('\n\n');

    var userMsg = '请对以下新内容进行人设一致性检查。\n\n' +
      '【角色档案库】\n' + charProfiles + '\n\n' +
      '【待检查内容】\n' + content + '\n\n' +
      '请逐个角色检查：\n' +
      '1. 该角色在新内容中的行为是否与性格设定一致？\n' +
      '2. 该角色的能力表现是否与能力设定匹配？（有无突然变强/变弱）\n' +
      '3. 该角色的动机和决策是否与背景/动机自洽？\n' +
      '4. 反派是否被强制降智？配角是否沦为工具人？\n' +
      '5. 角色之间的关系表现是否与设定一致？\n\n' +
      '输出格式：\n' +
      '- 每个角色单独一段评估\n' +
      '- 状态：✅一致 / ⚠️轻微偏差 / 🔴人设崩塌\n' +
      '- 具体问题引用\n' +
      '- 修正建议\n\n' +
      '最后给出整体人设一致性评分（1-10）和总结。';

    var messages = [
      { role: 'system', content: SOP_SYSTEM_PROMPT + '\n\n你是一个严格的人设一致性审查专家。任何与角色设定不符的行为都必须指出，不允许放过任何细节。' },
      { role: 'user', content: userMsg },
    ];

    $('#character-result-card').style.display = 'block';
    var output = $('#character-output');
    streamToElement(output, messages);
  }

  // ===== 模块F：红线预警看板 =====
  function refreshDashboard() {
    var dashData = AppStorage.getDashboard();
    var checks = AppStorage.getChecklist();

    var items = [
      { key: 'planning', el: 'dash-planning', riskEl: 'dash-planning-risk' },
      { key: 'rhythm', el: 'dash-rhythm', riskEl: 'dash-rhythm-risk' },
      { key: 'audience', el: 'dash-audience', riskEl: 'dash-audience-risk' },
      { key: 'humiliation', el: 'dash-humiliation', riskEl: 'dash-humiliation-risk' },
      { key: 'foreshadow', el: 'dash-foreshadow', riskEl: 'dash-foreshadow-risk' },
      { key: 'growth', el: 'dash-growth', riskEl: 'dash-growth-risk' },
      { key: 'character', el: 'dash-character', riskEl: 'dash-character-risk' },
    ];

    items.forEach(function (item) {
      var data = dashData[item.key];
      var el = $('#' + item.el);
      var riskEl = $('#' + item.riskEl);
      if (data) {
        el.textContent = data.status;
        riskEl.textContent = data.level;
        riskEl.className = 'dash-risk ' + data.riskClass;
      }
    });

    renderMasterChecklist(checks);
  }

  function renderMasterChecklist(savedChecks) {
    var container = $('#master-checklist');
    var groups = [
      {
        title: '📐 全本分卷规划',
        items: [
          { id: 'c1', text: '全本分卷数量、每卷字数/章节数是否达标（单卷12-15万字、≥60章、单章≥2000字）' },
          { id: 'c2', text: '每卷是否完成核心目标节点设定，且与主线强绑定' },
          { id: 'c3', text: '每卷是否完成对应能力体系层级、地图范围与势力设定' },
        ],
      },
      {
        title: '📈 卷内节奏设计',
        items: [
          { id: 'c4', text: '每14章是否设置1次主高潮，提前7章设置小高潮铺垫' },
          { id: 'c5', text: '主高潮是否设置明确的收获元素' },
          { id: 'c6', text: '每章末尾是否植入微高潮/爽点钩子' },
        ],
      },
      {
        title: '⚔️ 装逼场景设计',
        items: [
          { id: 'c7', text: '重要战斗/打脸高潮是否预设对应层级的围观群体' },
          { id: 'c8', text: '高潮收尾是否设计反派公开示弱/社死的羞辱桥段' },
        ],
      },
      {
        title: '🔍 剧情逻辑校验',
        items: [
          { id: 'c9', text: '本次大/小高潮是否提前预埋对应伏笔' },
          { id: 'c10', text: '主角能力/声望/地位提升是否满足前置条件' },
          { id: 'c11', text: '核心矛盾触发是否关联前期剧情，无空降冲突' },
        ],
      },
      {
        title: '👤 人设适配校验',
        items: [
          { id: 'c12', text: '主角行事风格是否与人设、金手指设定匹配' },
          { id: 'c13', text: '反派/配角行为逻辑是否自洽，无强制降智' },
          { id: 'c14', text: '能力成长是否与当前卷地图、反派层级匹配' },
        ],
      },
    ];

    container.innerHTML = '';
    groups.forEach(function (group) {
      var div = document.createElement('div');
      div.className = 'checklist-group';
      var html = '<h4>' + group.title + '</h4>';
      group.items.forEach(function (item) {
        var checked = savedChecks[item.id] ? 'checked' : '';
        html += '<div class="check-row">' +
          '<input type="checkbox" id="' + item.id + '" ' + checked + '>' +
          '<label for="' + item.id + '">' + item.text + '</label>' +
          '</div>';
      });
      div.innerHTML = html;
      container.appendChild(div);
    });
  }

  function saveChecklistState() {
    var data = {};
    $$('#master-checklist input[type="checkbox"]').forEach(function (cb) {
      data[cb.id] = cb.checked;
    });
    AppStorage.saveChecklist(data);
  }

  function resetChecklist() {
    if (!confirm('确定重置所有检查项？')) return;
    AppStorage.saveChecklist({});
    refreshDashboard();
  }

  function runAIDashboard() {
    var chars = AppStorage.getCharacters();
    var plans = AppStorage.getPlans();
    var checks = AppStorage.getChecklist();

    var checkedItems = [];
    var uncheckedItems = [];
    $$('#master-checklist .check-row label').forEach(function (label) {
      var cb = label.previousElementSibling;
      if (cb && cb.checked) {
        checkedItems.push(label.textContent);
      } else {
        uncheckedItems.push(label.textContent);
      }
    });

    var userMsg = '请基于以下信息进行SOP综合评估。\n\n' +
      '【已确认的检查项】\n' +
      (checkedItems.length > 0 ? checkedItems.join('\n') : '无') + '\n\n' +
      '【未确认的检查项】\n' +
      (uncheckedItems.length > 0 ? uncheckedItems.join('\n') : '无') + '\n\n' +
      '【已保存的分卷规划数】' + plans.length + '\n' +
      '【角色档案数】' + chars.length + '\n\n' +
      '请输出：\n' +
      '1. 整体健康度评分（1-10分）\n' +
      '2. 各模块状态评估（分卷规划/节奏设计/场景设计/逻辑校验/人设）\n' +
      '3. 最高优先级的3个待解决问题\n' +
      '4. 具体的下一步行动建议\n' +
      '5. 红线风险汇总';

    var messages = [
      { role: 'system', content: SOP_SYSTEM_PROMPT + '\n\n你是一个严格的项目质量评估专家，必须基于实际数据给出客观评估。' },
      { role: 'user', content: userMsg },
    ];

    $('#dashboard-ai-card').style.display = 'block';
    var output = $('#dashboard-ai-output');
    streamToElement(output, messages, function (text) {
      var risk = {
        planning: { status: plans.length > 0 ? '已完成' : '未完成', level: plans.length > 0 ? '安全' : '危险', riskClass: plans.length > 0 ? 'safe' : 'danger' },
        character: { status: chars.length > 0 ? chars.length + '个角色' : '未建立', level: chars.length > 0 ? '安全' : '警告', riskClass: chars.length > 0 ? 'safe' : 'warning' },
      };

      var totalChecks = Object.keys(checks).length;
      var checkedCount = Object.values(checks).filter(Boolean).length;
      ['rhythm', 'audience', 'humiliation', 'foreshadow', 'growth'].forEach(function (k) {
        risk[k] = {
          status: totalChecks > 0 ? '部分确认' : '未检测',
          level: checkedCount > totalChecks * 0.7 ? '安全' : checkedCount > totalChecks * 0.3 ? '警告' : '危险',
          riskClass: checkedCount > totalChecks * 0.7 ? 'safe' : checkedCount > totalChecks * 0.3 ? 'warning' : 'danger',
        };
      });

      Object.assign(risk, {
        planning: risk.planning,
        character: risk.character,
      });

      var dashData = AppStorage.getDashboard();
      Object.keys(risk).forEach(function (k) {
        dashData[k] = risk[k];
      });
      AppStorage.saveDashboard(dashData);
      refreshDashboard();
    });
  }

  // ===== 事件绑定 =====
  function init() {
    // 导航
    $$('.nav-item').forEach(function (item) {
      item.addEventListener('click', function () {
        switchModule(item.dataset.module);
      });
    });

    // 菜单切换
    $('#menu-toggle').addEventListener('click', function () {
      if (isSidebarOpen()) {
        closeSidebar();
      } else {
        openSidebar();
      }
    });

    // 遮罩层点击关闭侧边栏
    $('#sidebar-overlay').addEventListener('click', closeSidebar);

    // ESC 键关闭侧边栏
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && isSidebarOpen()) {
        closeSidebar();
      }
    });

    // 设置
    $('#btn-settings').addEventListener('click', openSettings);
    $('#btn-close-settings').addEventListener('click', function () {
      $('#settings-modal').style.display = 'none';
    });
    $('#btn-save-settings').addEventListener('click', saveSettings);
    $('#btn-test-connection').addEventListener('click', testApiConnection);
    $('#btn-add-provider').addEventListener('click', addProvider);
    $('#btn-delete-provider').addEventListener('click', deleteProvider);
    $('#btn-export-config').addEventListener('click', exportConfig);
    $('#btn-import-config').addEventListener('click', importConfig);
    $('#settings-modal').addEventListener('click', function (e) {
      if (e.target === this) this.style.display = 'none';
    });

    // 取消生成
    $('#btn-cancel-gen').addEventListener('click', function () {
      APIClient.abort();
      hideLoading();
    });

    // 模块A
    $('#btn-generate-plan').addEventListener('click', generatePlan);
    $('#btn-clear-plan').addEventListener('click', function () {
      $('#p-genre').value = '';
      $('#p-goldfinger').value = '';
      $('#p-protagonist').value = '';
      $('#p-worldview').value = '';
      $('#p-mainline').value = '';
      $('#plan-result-card').style.display = 'none';
    });
    $('#btn-save-plan').addEventListener('click', savePlan);

    // 规划历史操作委托
    $('#plan-history-list').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-action]');
      if (!btn) return;
      var action = btn.dataset.action;
      var id = btn.dataset.id;
      if (action === 'load-plan') loadPlan(id);
      if (action === 'delete-plan') {
        if (confirm('确定删除？')) {
          AppStorage.deletePlan(id);
          refreshPlanHistory();
        }
      }
    });

    // 模块B
    $('#btn-generate-rhythm').addEventListener('click', generateRhythm);
    $('#btn-save-rhythm').addEventListener('click', saveRhythm);

    // 模块C
    $('#btn-generate-scene').addEventListener('click', generateScene);
    $('#btn-save-scene').addEventListener('click', saveScene);

    // 模块D
    $('#btn-verify').addEventListener('click', runVerify);
    $('#btn-save-verify').addEventListener('click', saveVerifyReport);

    // 字数统计
    $('#v-content').addEventListener('input', function () {
      $('#v-word-count').textContent = this.value.length + ' 字';
    });

    // 模块E
    $('#btn-add-character').addEventListener('click', function () {
      showCharacterForm(null);
    });
    $('#btn-save-character').addEventListener('click', saveCharacter);
    $('#btn-cancel-character').addEventListener('click', function () {
      $('#character-form-card').style.display = 'none';
      editingCharId = null;
    });
    $('#btn-check-character').addEventListener('click', checkCharacterConsistency);
    $('#btn-import-characters').addEventListener('click', function () {
      var input = prompt('请粘贴角色设定文本，AI将自动提取角色信息：\n（每个角色用空行分隔，格式：角色名|定位|性格|能力|背景|关系）');
      if (!input) return;
      var lines = input.split('\n').filter(function (l) { return l.trim(); });
      lines.forEach(function (line) {
        var parts = line.split('|');
        if (parts.length >= 2) {
          AppStorage.saveCharacter({
            name: parts[0].trim(),
            role: parts[1].trim() === '反派' ? 'villain' : parts[1].trim() === '主角' ? 'protagonist' : parts[1].trim() === '盟友' ? 'ally' : 'neutral',
            personality: (parts[2] || '').trim(),
            ability: (parts[3] || '').trim(),
            background: (parts[4] || '').trim(),
            relationships: (parts[5] || '').trim(),
          });
        }
      });
      renderCharacterList();
      alert('角色导入完成！');
    });

    // 角色操作委托
    $('#character-list').addEventListener('click', function (e) {
      var btn = e.target.closest('[data-action]');
      if (!btn) return;
      var action = btn.dataset.action;
      var id = btn.dataset.id;
      if (action === 'edit-char') {
        var char = AppStorage.getCharacters().find(function (c) { return c.id === id; });
        if (char) showCharacterForm(char);
      }
      if (action === 'delete-char') deleteCharacter(id);
    });

    // 模块F
    $('#btn-ai-dashboard').addEventListener('click', runAIDashboard);
    $('#btn-reset-checklist').addEventListener('click', resetChecklist);
    $('#master-checklist').addEventListener('change', function (e) {
      if (e.target.type === 'checkbox') saveChecklistState();
    });

    // 导出下拉菜单
    var exportBtn = $('#btn-export');
    var exportMenu = $('#export-dropdown-menu');
    
    exportBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      exportMenu.classList.toggle('show');
    });
    
    document.addEventListener('click', function () {
      exportMenu.classList.remove('show');
    });
    
    exportMenu.addEventListener('click', function (e) {
      e.stopPropagation();
    });
    
    // 导出选项点击事件
    $$('.export-option').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var format = this.getAttribute('data-format');
        exportContent(format);
        exportMenu.classList.remove('show');
      });
    });
    
    function exportContent(format) {
      var panel = $('.module-panel.show');
      if (!panel) return;
      var output = panel.querySelector('.ai-output');
      if (!output || !output.textContent.trim()) {
        alert('当前模块没有可导出的内容');
        return;
      }
      
      var filename = 'SOP助手_' + currentModule + '_' + new Date().toLocaleDateString();
      
      if (format === 'txt') {
        exportAsTxt(output.textContent, filename);
      } else if (format === 'markdown') {
        exportAsMarkdown(filename);
      } else if (format === 'word') {
        exportAsWord(output, filename);
      }
    }
    
    function exportAsTxt(text, filename) {
      var blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename + '.txt';
      a.click();
      URL.revokeObjectURL(a.href);
    }
    
    function exportAsMarkdown(filename) {
      var markdownText = '';
      
      if (currentModule === 'planner' && window._lastPlanOutput) {
        markdownText = window._lastPlanOutput;
      } else if (currentModule === 'rhythm' && window._lastRhythmOutput) {
        markdownText = window._lastRhythmOutput;
      } else if (currentModule === 'scene' && window._lastSceneOutput) {
        markdownText = window._lastSceneOutput;
      } else {
        var panel = $('.module-panel.show');
        var output = panel.querySelector('.ai-output');
        markdownText = output.textContent;
      }
      
      var blob = new Blob([markdownText], { type: 'text/markdown;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename + '.md';
      a.click();
      URL.revokeObjectURL(a.href);
    }
    
    function exportAsWord(outputElement, filename) {
      var htmlContent = outputElement.innerHTML;
      
      var wordHtml = `
        <html xmlns:o="urn:schemas-microsoft-com:office:office" 
              xmlns:w="urn:schemas-microsoft-com:office:word" 
              xmlns="http://www.w3.org/TR/REC-html40">
        <head>
          <meta charset="utf-8">
          <style>
            body { font-family: '微软雅黑', sans-serif; font-size: 14px; line-height: 1.8; }
            h2, h3, h4 { color: #333; }
            table { border-collapse: collapse; width: 100%; margin: 10px 0; }
            th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
            th { background-color: #f5f5f5; }
            .md-p { margin: 8px 0; }
            .md-ul, .md-ol { margin: 8px 0; padding-left: 20px; }
            .md-gap { height: 12px; }
          </style>
        </head>
        <body>${htmlContent}</body>
        </html>
      `;
      
      var blob = new Blob([wordHtml], { type: 'application/vnd.ms-word;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename + '.doc';
      a.click();
      URL.revokeObjectURL(a.href);
    }

    // 初始化
    refreshPlanHistory();
    renderCharacterList();
    refreshDashboard();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
