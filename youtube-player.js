(() => {
  const adFields = ['adPlacements', 'playerAds', 'adSlots'];

  function stripAdFields(data) {
    if (!data || typeof data !== 'object') return false;
    let changed = false;
    for (const field of adFields) {
      if (Object.hasOwn(data, field) && Reflect.deleteProperty(data, field)) changed = true;
    }
    return changed;
  }

  const initialKey = 'ytInitialPlayerResponse';
  const initial = Object.getOwnPropertyDescriptor(window, initialKey);
  if (!initial) {
    let initialResponse;
    Object.defineProperty(window, initialKey, {
      configurable: true,
      enumerable: true,
      get: () => initialResponse,
      set(value) {
        initialResponse = value;
        if (!value || typeof value !== 'object') return;
        stripAdFields(value);
        Object.defineProperty(window, initialKey, {
          value, configurable: true, enumerable: true, writable: true,
        });
      },
    });
  } else if ('value' in initial) {
    stripAdFields(initial.value);
  }

  const fetch = window.fetch;
  window.fetch = async function (...args) {
    const response = await Reflect.apply(fetch, this, args);
    if (!response.ok || !response.url) return response;
    const url = new URL(response.url);
    if (url.origin !== location.origin || url.pathname !== '/youtubei/v1/player') return response;

    const { json, text } = response;
    Object.defineProperties(response, {
      json: {
        configurable: true,
        writable: true,
        async value() {
          const data = await json.call(this);
          stripAdFields(data);
          return data;
        },
      },
      text: {
        configurable: true,
        writable: true,
        async value() {
          const body = await text.call(this);
          if (!adFields.some((field) => body.includes(`"${field}"`))) return body;
          try {
            const data = JSON.parse(body);
            return stripAdFields(data) ? JSON.stringify(data) : body;
          } catch (error) {
            if (!(error instanceof SyntaxError)) throw error;
            console.warn('Noad: ответ плеера не в формате JSON, оставлен без изменений.');
            return body;
          }
        },
      },
    });
    return response;
  };
})();
