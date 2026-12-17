// Keep native wheel, touchpad, keyboard and focus scrolling. Only replace the rail.
export function scrollRail(view) {
  if (!view) return;
  const host = view.parentElement,
    track = document.createElement("div");
  track.className = "scroll-rail";
  track.setAttribute("aria-hidden", "true");
  const thumb = document.createElement("i");
  track.append(thumb);
  host.append(track);
  let extent = 0,
    travel = 0,
    grab = null;
  function paint() {
    thumb.style.transform =
      "translateY(" + (extent ? (view.scrollTop * travel) / extent : 0) + "px)";
  }
  function resize() {
    const h = view.clientHeight;
    extent = Math.max(0, view.scrollHeight - h);
    track.hidden = extent < 2;
    if (track.hidden) return;
    const size = Math.max(
      Math.min(30, h / 2),
      Math.floor((h * h) / view.scrollHeight),
    );
    travel = h - size;
    track.style.top = view.offsetTop + "px";
    track.style.left =
      Math.min(view.offsetLeft + view.clientWidth, host.clientWidth - 13) +
      "px";
    track.style.height = h + "px";
    thumb.style.height = size + "px";
    paint();
  }
  function seek(e) {
    if (grab === null || !travel) return;
    view.scrollTop =
      ((e.clientY - track.getBoundingClientRect().top - grab) * extent) /
      travel;
  }
  track.onpointerdown = (e) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    e.preventDefault();
    track.setPointerCapture(e.pointerId);
    grab =
      e.target === thumb
        ? e.clientY - thumb.getBoundingClientRect().top
        : thumb.clientHeight / 2;
    seek(e);
  };
  track.onpointermove = seek;
  track.onlostpointercapture = () => (grab = null);
  track.onwheel = (e) => {
    view.scrollTop += e.deltaY * (e.deltaMode === 1 ? 16 : 1);
    e.preventDefault();
  };
  view.classList.add("rail-view");
  view.addEventListener("scroll", paint);
  const observer = new ResizeObserver(resize);
  for (const el of [host, view, ...view.children]) observer.observe(el);
  return () => {
    observer.disconnect();
    view.removeEventListener("scroll", paint);
    track.remove();
  };
}
