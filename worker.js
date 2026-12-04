// 背景計路線，唔好凍住個畫面
importScripts('engine.js', 'planner.js');
self.onmessage = (e) => {
  const { id } = e.data;
  try { self.postMessage({ id, ...self.ShutoPlanner.compute(e.data) }); }
  catch (err) { self.postMessage({ id, error: String(err && err.message || err) }); }
};
