// "Baca dulu": opens a Book's sample pages. The 3D book is fetched only when a reader opens one; the plain view needs
// nothing but the pictures, and takes over whenever 3D can't run or isn't wanted.
import { trackBook } from "../lib/analytics";
import type { OpenBook } from "./book3d";

interface BookData {
  slug: string;
  title: string;
  href: string;
  mood: string;
  price: number;
  priceText: string;
  amount: string;
  orderText: string;
  cover?: string;
  pages: Array<{ src: string; width: number; height: number; text: string }>;
}

const dialog = document.querySelector<HTMLDialogElement>("#baca");
if (dialog) setUp(dialog);

function setUp(dialog: HTMLDialogElement) {
  const $ = <T extends HTMLElement>(name: string) => dialog.querySelector<T>(`[data-baca-${name}]`)!;
  const title = $("title");
  const count = $("count");
  const spoken = $("spoken");
  const stage = $("stage");
  const plain = $<HTMLOListElement>("plain");
  const loading = $("loading");
  const end = $("end");
  const previous = $<HTMLButtonElement>("previous");
  const next = $<HTMLButtonElement>("next");
  const mode = $<HTMLButtonElement>("mode");
  const orders = dialog.querySelectorAll<HTMLAnchorElement>("[data-baca-order]");
  const prices = dialog.querySelectorAll<HTMLElement>("[data-baca-price]");

  let data: BookData | null = null;
  let view: OpenBook | null = null;
  let page = 0;
  let opening = 0;
  let finished = false;
  let watcher: IntersectionObserver | null = null;
  /** true once the reader has asked for the plain view, for the rest of the visit */
  let prefersPlain = false;

  const bookmark = (slug: string) => `baca:${slug}`;
  const remembered = (slug: string): number => {
    try {
      return Number(sessionStorage.getItem(bookmark(slug)) ?? 0) || 0;
    } catch {
      return 0;
    }
  };

  function can3d(): boolean {
    const device = navigator as Navigator & {
      deviceMemory?: number;
      connection?: { saveData?: boolean; effectiveType?: string };
    };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
    // a whole page is too small to read on a phone held sideways
    if (innerHeight < 500) return false;
    if ((device.deviceMemory ?? 8) <= 2 || device.connection?.saveData) return false;
    if (/2g|3g/.test(device.connection?.effectiveType ?? "")) return false;
    return Boolean(document.createElement("canvas").getContext("webgl2"));
  }

  function report(first: number, last: number, atEnd: boolean) {
    if (!data) return;
    const total = data.pages.length;
    page = atEnd ? total : first;
    const label = first === last ? `Halaman ${first + 1} daripada ${total}` : `Halaman ${first + 1}-${last + 1} daripada ${total}`;
    count.textContent = atEnd ? "Tamat" : label;
    spoken.textContent = atEnd
      ? `Tamat contoh halaman. ${data.title}, ${data.priceText} termasuk pos ke Semenanjung.`
      : [label, ...data.pages.slice(first, last + 1).map((p) => p.text)].filter(Boolean).join(". ");
    previous.disabled = !atEnd && first === 0;
    next.disabled = atEnd;
    try {
      sessionStorage.setItem(bookmark(data.slug), String(atEnd ? 0 : first));
    } catch {
      // the bookmark is a convenience
    }
    if (atEnd && !finished) {
      finished = true;
      trackBook("preview_finish", data);
    }
  }

  function showEnd(visible: boolean) {
    end.toggleAttribute("data-shown", visible);
    end.inert = !visible;
    dialog.toggleAttribute("data-ended", visible);
  }

  function closeView() {
    view?.close();
    view = null;
    watcher?.disconnect();
    watcher = null;
    loading.hidden = true;
    showEnd(false);
  }

  async function show3d() {
    if (!data) return;
    closeView();
    const ticket = ++opening;
    dialog.dataset.view = "3d";
    mode.textContent = "Paparan biasa";
    const slow = setTimeout(() => (loading.hidden = false), 350);
    try {
      const { openBook } = await import("./book3d");
      clearTimeout(slow);
      // closed, or switched to the plain view, while the code was on its way
      if (ticket !== opening || !data) return;
      const { pages } = data;
      const spread = stage.clientWidth >= 820 && stage.clientWidth > stage.clientHeight * 1.2;
      const colours = getComputedStyle(dialog);
      view = openBook(stage, {
        cover: data.cover,
        board: colours.getPropertyValue("--board").trim(),
        endpaper: colours.getPropertyValue("--price").trim(),
        pages: pages.map((p) => p.src),
        ratio: pages[0].height / pages[0].width,
        spread,
        start: page,
        onChange: (state) => {
          report(state.first, state.last, state.end);
          showEnd(state.end);
        },
        onLayout: ({ left, top, width, height }) =>
          Object.assign(end.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` }),
        onLoading: (busy) => (loading.hidden = !busy),
        onError: showPlain,
      });
    } catch (error) {
      clearTimeout(slow);
      console.error("[baca] the 3D book could not open", error);
      if (ticket === opening) showPlain();
    }
  }

  function showPlain() {
    if (!data) return;
    const from = page;
    opening++;
    closeView();
    dialog.dataset.view = "plain";
    mode.textContent = "Paparan buku";
    mode.hidden = !can3d();
    const total = data.pages.length;
    plain.replaceChildren(
      ...data.pages.map((p, i) => {
        const item = document.createElement("li");
        const image = Object.assign(new Image(p.width, p.height), {
          loading: i === from ? "eager" : "lazy",
          src: p.src,
          alt: p.text || `Halaman ${i + 1} daripada ${total}`,
        });
        item.append(image);
        return item;
      }),
      Object.assign(document.createElement("li"), { className: "baca__plain-end" }),
    );
    plain.lastElementChild!.append(end.firstElementChild!.cloneNode(true));
    bindOrders(plain);
    const items = [...plain.children];
    watcher = new IntersectionObserver(
      (entries) => {
        const seen = entries.filter((e) => e.isIntersecting).at(-1);
        if (!seen) return;
        const i = items.indexOf(seen.target);
        report(Math.min(i, total - 1), Math.min(i, total - 1), i === total);
        dialog.toggleAttribute("data-ended", i === total);
      },
      { root: plain, rootMargin: "-45% 0px -45% 0px" },
    );
    items.forEach((item) => watcher!.observe(item));
    report(Math.min(from, total - 1), Math.min(from, total - 1), from === total);
    items[from]?.scrollIntoView();
  }

  function step(by: 1 | -1) {
    if (dialog.dataset.view === "plain") {
      const smooth = !matchMedia("(prefers-reduced-motion: reduce)").matches;
      plain.children[page + by]?.scrollIntoView({ behavior: smooth ? "smooth" : "auto" });
    } else if (by === 1) view?.next();
    else view?.previous();
  }

  function open(slug: string, at?: number) {
    const source = document.querySelector(`script[data-baca="${CSS.escape(slug)}"]`);
    if (!source || dialog.open) return;
    data = JSON.parse(source.textContent!) as BookData;
    finished = false;
    page = Math.min(at ?? remembered(slug), data.pages.length - 1);
    dialog.dataset.mood = data.mood;
    title.textContent = data.title;
    prices.forEach((el) => (el.textContent = data!.amount));
    orders.forEach((el) => {
      el.href = `${data!.href}#tempah`;
      el.textContent = data!.orderText;
    });
    dialog.showModal();
    // so a phone's Back button closes the preview instead of leaving the page
    history.pushState({ baca: slug }, "");
    trackBook("preview_open", data);
    mode.hidden = !can3d();
    if (prefersPlain || !can3d()) showPlain();
    else void show3d();
  }

  function bindOrders(root: ParentNode) {
    root.querySelectorAll<HTMLAnchorElement>("[data-baca-order]").forEach((link) =>
      link.addEventListener("click", (event) => {
        if (!data) return;
        trackBook("preview_order_click", data);
        const here = location.pathname.replace(/\/$/, "") === data.href;
        const form = document.querySelector("#tempah");
        if (!here || !form) {
          event.preventDefault();
          // takes the place of the preview's own entry, so Back returns to the page and not to an empty step
          location.replace(link.href);
          return;
        }
        event.preventDefault();
        history.replaceState(null, "", "#tempah");
        dialog.close();
        form.scrollIntoView();
        document.querySelector<HTMLElement>("#tempah-h")?.focus({ preventScroll: true });
      }),
    );
  }

  bindOrders(dialog);
  previous.addEventListener("click", () => step(-1));
  next.addEventListener("click", () => step(1));
  mode.addEventListener("click", () => {
    if (dialog.dataset.view === "plain") {
      prefersPlain = false;
      void show3d();
    } else {
      prefersPlain = true;
      showPlain();
    }
  });
  $("close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("keydown", (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "ArrowRight" || event.key === "PageDown") step(1);
    else if (event.key === "ArrowLeft" || event.key === "PageUp") step(-1);
    else return;
    event.preventDefault();
  });
  dialog.addEventListener("close", () => {
    opening++;
    closeView();
    plain.replaceChildren();
    data = null;
    if ((history.state as { baca?: string } | null)?.baca) history.back();
  });
  addEventListener("popstate", () => dialog.open && dialog.close());

  document.querySelectorAll<HTMLElement>("[data-baca-open]").forEach((button) =>
    button.addEventListener("click", () => {
      const at = button.dataset.bacaPage;
      open(button.dataset.bacaOpen!, at === undefined ? undefined : Number(at));
    }),
  );
}
