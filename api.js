var APIClient = (function () {
  var currentAbort = null;

  function abort() {
    if (currentAbort) {
      currentAbort.abort();
      currentAbort = null;
    }
  }

  async function streamChat(messages, onChunk, onDone, onError) {
    var provider = AppConfig.getActiveProvider();
    if (!provider || !provider.apiKey) {
      onError('请先在设置中配置 API Key');
      return;
    }

    abort();
    currentAbort = new AbortController();

    try {
      if (provider.type === 'anthropic') {
        await streamAnthropic(provider, messages, onChunk, onDone, onError);
      } else {
        await streamOpenAI(provider, messages, onChunk, onDone, onError);
      }
    } catch (e) {
      if (e.name === 'AbortError') {
        onDone();
        return;
      }
      onError(e.message || '请求失败');
    }
  }

  async function streamOpenAI(provider, messages, onChunk, onDone, onError) {
    var url = provider.baseUrl.replace(/\/+$/, '') + '/chat/completions';

    var body = {
      model: provider.model,
      messages: messages,
      stream: true,
      temperature: 0.8,
      max_tokens: 8192,
    };

    var resp = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + provider.apiKey,
      },
      body: JSON.stringify(body),
      signal: currentAbort.signal,
    });

    if (!resp.ok) {
      var errText = await resp.text();
      var errMsg = 'API错误 (' + resp.status + ')';
      try {
        var errJson = JSON.parse(errText);
        errMsg = errJson.error?.message || errMsg;
      } catch (e) {}
      throw new Error(errMsg);
    }

    var reader = resp.body.getReader();
    var decoder = new TextDecoder();
    var buffer = '';

    while (true) {
      var result = await reader.read();
      if (result.done) break;

      buffer += decoder.decode(result.value, { stream: true });
      var lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (var i = 0; i < lines.length; i++) {
        var line = lines[i].trim();
        if (!line || line === 'data: [DONE]') continue;
        if (!line.startsWith('data: ')) continue;

        try {
          var json = JSON.parse(line.slice(6));
          var delta = json.choices && json.choices[0] && json.choices[0].delta;
          if (delta && delta.content) {
            onChunk(delta.content);
          }
        } catch (e) {}
      }
    }

    onDone();
  }

  async function streamAnthropic(provider, messages, onChunk, onDone, onError) {
    var url = provider.baseUrl.replace(/\/+$/, '') + '/messages';

    var systemMsg = '';
    var chatMessages = [];
    for (var i = 0; i < messages.length; i++) {
      if (messages[i].role === 'system') {
        systemMsg = messages[i].content;
      } else {
        chatMessages.push(messages[i]);
      }
    }

    var body = {
      model: provider.model,
      messages: chatMessages,
      stream: true,
      max_tokens: 8192,
    };
    if (systemMsg) body.system = systemMsg;

    var resp = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': provider.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(body),
      signal: currentAbort.signal,
    });

    if (!resp.ok) {
      var errText = await resp.text();
      var errMsg = 'API错误 (' + resp.status + ')';
      try {
        var errJson = JSON.parse(errText);
        errMsg = errJson.error?.message || errMsg;
      } catch (e) {}
      throw new Error(errMsg);
    }

    var reader = resp.body.getReader();
    var decoder = new TextDecoder();
    var buffer = '';

    while (true) {
      var result = await reader.read();
      if (result.done) break;

      buffer += decoder.decode(result.value, { stream: true });
      var lines = buffer.split('\n');
      buffer = lines.pop() || '';

      for (var i = 0; i < lines.length; i++) {
        var line = lines[i].trim();
        if (!line.startsWith('data: ')) continue;

        try {
          var json = JSON.parse(line.slice(6));
          if (json.type === 'content_block_delta' && json.delta && json.delta.text) {
            onChunk(json.delta.text);
          }
        } catch (e) {}
      }
    }

    onDone();
  }

  return {
    streamChat: streamChat,
    abort: abort,
  };
})();
