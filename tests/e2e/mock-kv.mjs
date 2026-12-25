/** Stand-in for the production key-value store: the few Upstash Redis REST commands the app uses. */

/** @type {Map<string, { value: string, expiresAt: number }>} */
const store = new Map();

/** @param {string} key */
const get = (key) => {
  const entry = store.get(key);
  return entry && entry.expiresAt > Date.now() ? entry.value : null;
};

/** @param {(string | number)[]} command */
function run([name, ...args]) {
  switch (String(name).toUpperCase()) {
    case 'GET': return get(String(args[0]));
    case 'MGET': return args.map((key) => get(String(key)));
    case 'SET': {
      const option = (/** @type {string} */ name) => args.findIndex((a, i) => i > 1 && String(a).toUpperCase() === name);
      if (option('NX') > 0 && get(String(args[0])) !== null) return null;
      const ex = option('EX');
      const px = option('PX');
      store.set(String(args[0]), {
        value: String(args[1]),
        expiresAt: ex > 0 ? Date.now() + Number(args[ex + 1]) * 1000 : px > 0 ? Date.now() + Number(args[px + 1]) : Infinity,
      });
      return 'OK';
    }
    case 'INCR': {
      const key = String(args[0]);
      const value = Number(get(key) ?? 0) + 1;
      store.set(key, { value: String(value), expiresAt: get(key) === null ? Infinity : store.get(key)?.expiresAt ?? Infinity });
      return value;
    }
    default: throw new Error(`Not mocked: ${name}`);
  }
}

/** The client asks for base64, except for a plain OK. @param {unknown} result @returns {unknown} */
const encode = (result) =>
  Array.isArray(result) ? result.map(encode)
    : typeof result === 'string' && result !== 'OK' ? Buffer.from(result).toString('base64')
      : result;

/** @param {any} body One command, or a list of them (a pipeline) @param {boolean} base64 */
export function handleKv(body, base64) {
  const answer = (/** @type {any} */ command) => {
    const result = run(command);
    return { result: base64 ? encode(result) : result };
  };
  return Array.isArray(body[0]) ? body.map(answer) : answer(body);
}
