const taggedCaches: Map<
  string,
  Set<WeakRef<Map<unknown, unknown>>>
> = new Map();

function registerCache(cache: Map<unknown, unknown>, tags?: string[]) {
  if (!tags) return;
  for (const tag of tags) {
    let set = taggedCaches.get(tag);
    if (!set) {
      set = new Set();
      taggedCaches.set(tag, set);
    }
    set.add(new WeakRef(cache));
  }
}

export function clearMemoized(tags: string[]) {
  for (const tag of tags) {
    const set = taggedCaches.get(tag);
    if (!set) continue;
    for (const ref of set) {
      const cache = ref.deref();
      if (cache) cache.clear();
      else set.delete(ref);
    }
  }
}

function getOrCreate<This extends WeakKey, V>(
  instances: WeakMap<This, Map<string, V>>,
  self: This,
  tags?: string[],
) {
  let cache = instances.get(self);
  if (!cache) {
    cache = new Map();
    instances.set(self, cache);
    registerCache(cache, tags);
  }
  return cache;
}

export function memoize(options?: { tags?: string[] }) {
  return (
    _target: object,
    _key: string | symbol,
    descriptor: PropertyDescriptor,
  ) => {
    if (descriptor.get) {
      const getter = descriptor.get;
      const instances = new WeakMap<object, Map<string, unknown>>();
      descriptor.get = function (this: object) {
        const cache = getOrCreate(instances, this, options?.tags);
        if (cache.has("")) return cache.get("");
        const value = getter.call(this);
        cache.set("", value);
        return value;
      };
      return;
    }

    const method = descriptor.value as (...args: unknown[]) => unknown;
    const instances = new WeakMap<object, Map<string, unknown>>();
    descriptor.value = function (this: object, ...args: unknown[]) {
      const cache = getOrCreate(instances, this, options?.tags);
      const key = JSON.stringify(args);
      if (cache.has(key)) return cache.get(key);
      const value = method.call(this, ...args);
      cache.set(key, value);
      return value;
    };
  };
}

export function memoizeExpiring(ms: number) {
  return (
    _target: object,
    _key: string | symbol,
    descriptor: PropertyDescriptor,
  ) => {
    const method = descriptor.value as (...args: unknown[]) => unknown;
    const instances = new WeakMap<
      object,
      Map<string, { value: unknown; expires: number }>
    >();
    descriptor.value = function (this: object, ...args: unknown[]) {
      const cache = getOrCreate(instances, this);
      const key = JSON.stringify(args);
      const cached = cache.get(key);
      if (cached && cached.expires > Date.now()) return cached.value;
      const value = method.call(this, ...args);
      cache.set(key, { value, expires: Date.now() + ms });
      return value;
    };
  };
}
