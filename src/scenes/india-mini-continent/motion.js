/* Shared deterministic timeline registration for india-mini-continent scenes. */
window.registerScene = function (id, duration, build) {
  const tl = gsap.timeline({ paused: true });
  const bar = document.getElementById("bar-" + id.split("-").pop());
  if (bar) tl.fromTo(bar, { scaleX: 0 }, { scaleX: 1, duration: duration, ease: "none" }, 0);
  build(tl);
  window.__timelines = window.__timelines || {};
  window.__timelines[id] = tl;
  tl.seek(0);
};
