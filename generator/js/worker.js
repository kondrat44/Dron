importScripts("core.js" + self.location.search);
self.onmessage = (e) => {
  const { base, monday, opt } = e.data;
  try { self.postMessage({ done: Gen.solve(base, monday, opt, (p) => self.postMessage({ p })) }); }
  catch (x) { self.postMessage({ error: String((x && x.message) || x) }); }
};
