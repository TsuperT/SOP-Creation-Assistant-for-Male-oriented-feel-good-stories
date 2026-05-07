var AppConfig = (function () {
  var STORAGE_KEY = 'sop_writer_config';

  var DEFAULT_PROVIDERS = [
    {
      id: 'deepseek',
      name: 'DeepSeek',
      type: 'openai',
      baseUrl: 'https://api.deepseek.com/v1',
      apiKey: '',
      model: 'deepseek-chat',
    },
    {
      id: 'openai',
      name: 'OpenAI',
      type: 'openai',
      baseUrl: 'https://api.openai.com/v1',
      apiKey: '',
      model: 'gpt-4o',
    },
    {
      id: 'claude',
      name: 'Claude',
      type: 'anthropic',
      baseUrl: 'https://api.anthropic.com/v1',
      apiKey: '',
      model: 'claude-sonnet-4-20250514',
    },
    {
      id: 'qwen',
      name: '通义千问',
      type: 'openai',
      baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
      apiKey: '',
      model: 'qwen-plus',
    },
  ];

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return null;
  }

  function save(data) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  }

  var config = load();
  if (!config || !config.providers) {
    config = {
      providers: JSON.parse(JSON.stringify(DEFAULT_PROVIDERS)),
      activeProviderId: 'deepseek',
    };
    save(config);
  }

  return {
    getProviders: function () {
      return config.providers;
    },
    getActiveProvider: function () {
      return config.providers.find(function (p) {
        return p.id === config.activeProviderId;
      }) || config.providers[0];
    },
    setActiveProvider: function (id) {
      config.activeProviderId = id;
      save(config);
    },
    updateProvider: function (id, updates) {
      var p = config.providers.find(function (x) {
        return x.id === id;
      });
      if (p) {
        Object.assign(p, updates);
        save(config);
      }
    },
    getActiveProviderId: function () {
      return config.activeProviderId;
    },
    addProvider: function (provider) {
      provider.id = provider.id || 'custom_' + Date.now().toString(36);
      config.providers.push(provider);
      save(config);
      return provider;
    },
    deleteProvider: function (id) {
      var idx = config.providers.findIndex(function (p) {
        return p.id === id;
      });
      if (idx >= 0 && config.providers.length > 1) {
        config.providers.splice(idx, 1);
        if (config.activeProviderId === id) {
          config.activeProviderId = config.providers[0].id;
        }
        save(config);
        return true;
      }
      return false;
    },
    exportConfig: function () {
      return JSON.stringify(config, null, 2);
    },
    importConfig: function (jsonStr) {
      try {
        var newConfig = JSON.parse(jsonStr);
        if (newConfig && newConfig.providers && newConfig.activeProviderId) {
          config = newConfig;
          save(config);
          return true;
        }
      } catch (e) {}
      return false;
    },
  };
})();
