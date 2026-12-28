// Turns the large 3D covers with the reader: drag to spin one, move the mouse or scroll to tilt it. Works on transforms
// alone, and runs no frames while the Book is off screen or at rest.
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const DEGREES_PER_PIXEL = 0.62;

document.querySelectorAll<HTMLElement>("[data-volume]").forEach(setUp);

function setUp(cover: HTMLElement) {
  const volume = cover.querySelector<HTMLElement>(".vol")!;
  const page = cover.querySelector<HTMLElement>("[data-page]");
  const now = { x: 0, y: 0 };
  const speed = { x: 0, y: 0 };
  const goal = { x: 0, y: 0 };
  let frame = 0;
  let last = 0;
  let seen = false;
  let held: { x: number; from: number; id: number; at: number } | null = null;
  let dragged = false;

  // The Book opens at its real first sample page, fetched only once the page itself has loaded. The preview shows the
  // same file, so nothing is fetched twice.
  const saveData = (navigator as { connection?: { saveData?: boolean } }).connection?.saveData;
  if (page && !calm.matches && !saveData) {
    const fetchPage = () => {
      const image = new Image();
      image.src = page.dataset.page!;
      image.decode().then(
        () => {
          page.style.backgroundImage = `url("${image.src}")`;
          cover.toggleAttribute("data-ready", true);
        },
        () => {},
      );
    };
    if (document.readyState === "complete") fetchPage();
    else addEventListener("load", fetchPage, { once: true });
  }

  function tick(time: number) {
    frame = 0;
    // a frame that comes late, after a pause, must not throw the Book across the room
    const dt = Math.min(0.032, (time - last) / 1000 || 0.016);
    last = time;
    let moving = held !== null;
    for (const axis of ["x", "y"] as const) {
      const stiffness = held ? 420 : 70;
      const damping = held ? 38 : 11;
      speed[axis] += ((goal[axis] - now[axis]) * stiffness - speed[axis] * damping) * dt;
      now[axis] += speed[axis] * dt;
      moving ||= Math.abs(speed[axis]) > 0.05 || Math.abs(goal[axis] - now[axis]) > 0.05;
    }
    volume.style.transform = `rotateX(${now.x.toFixed(2)}deg) rotateY(${now.y.toFixed(2)}deg)`;
    if (moving && seen) frame = requestAnimationFrame(tick);
  }

  function run() {
    if (frame || !seen || calm.matches) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  }

  new IntersectionObserver(([entry]) => {
    seen = entry.isIntersecting;
    if (seen) run();
    else cancelAnimationFrame(frame), (frame = 0);
  }).observe(cover);

  // Whole turns are dropped, so letting go after two spins doesn't unwind both.
  const settle = () => {
    now.y -= Math.round(now.y / 360) * 360;
    goal.y = 0;
    goal.x = 0;
  };

  cover.addEventListener("pointerdown", (event) => {
    dragged = false;
    if (!event.isPrimary || event.button !== 0 || calm.matches) return;
    held = { x: event.clientX, from: goal.y, id: event.pointerId, at: now.y };
  });
  cover.addEventListener("pointermove", (event) => {
    if (!held || event.pointerId !== held.id) return;
    const dx = event.clientX - held.x;
    if (!dragged && Math.abs(dx) < 8) return;
    if (!dragged) {
      dragged = true;
      held.at = now.y;
      cover.setPointerCapture(held.id);
      cover.toggleAttribute("data-held", true);
    }
    goal.y = held.at + dx * DEGREES_PER_PIXEL;
    run();
  });
  const release = (event: PointerEvent) => {
    if (!held || event.pointerId !== held.id) return;
    held = null;
    cover.toggleAttribute("data-held", false);
    if (dragged) settle();
    run();
  };
  cover.addEventListener("pointerup", release);
  cover.addEventListener("pointercancel", release);
  // a spin is not a tap
  cover.addEventListener(
    "click",
    (event) => {
      if (!dragged || event.detail === 0) return;
      dragged = false;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    true,
  );

  if (matchMedia("(hover: hover)").matches) {
    addEventListener(
      "pointermove",
      (event) => {
        if (held || !seen || event.pointerType !== "mouse") return;
        const box = cover.getBoundingClientRect();
        goal.y = clamp((event.clientX - box.left - box.width / 2) / innerWidth, 0.5) * 34;
        goal.x = clamp((event.clientY - box.top - box.height / 2) / innerHeight, 0.5) * -18;
        run();
      },
      { passive: true },
    );
  } else {
    addEventListener(
      "scroll",
      () => {
        if (held || !seen) return;
        goal.y = clamp(scrollY / innerHeight, 1) * -46;
        goal.x = clamp(scrollY / innerHeight, 1) * 12;
        run();
      },
      { passive: true },
    );
  }
}

function clamp(value: number, limit: number) {
  return Math.min(limit, Math.max(-limit, value));
}
