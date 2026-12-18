const root = document.documentElement;
const theme = document.querySelector("#theme");
const menu = document.querySelector("#menu");
const links = document.querySelector("#links");
root.classList.add("enhanced");
theme.hidden = menu.hidden = false;

function setTheme(light) {
  root.dataset.theme = light ? "light" : "dark";
  theme.setAttribute("aria-pressed", String(light));
  document.querySelector('meta[name="theme-color"]').content = light
    ? "#f8fbfb"
    : "#090e14";
}
try {
  setTheme(localStorage.getItem("cp-theme") === "light");
} catch {
  setTheme(false);
}
theme.onclick = () => {
  setTheme(root.dataset.theme !== "light");
  try {
    localStorage.setItem("cp-theme", root.dataset.theme);
  } catch {
    /* Private mode */
  }
};

function toggleMenu(open) {
  links.classList.toggle("open", open);
  menu.setAttribute("aria-expanded", String(open));
}
const compact = window.matchMedia("(max-width: 1000px)");
compact.addEventListener("change", () => toggleMenu(false));
menu.onclick = () => {
  toggleMenu(!links.classList.contains("open"));
  if (links.classList.contains("open")) links.querySelector("a").focus();
};
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && links.classList.contains("open")) {
    toggleMenu(false);
    if (compact.matches) menu.focus();
  }
});
document.addEventListener("click", (event) => {
  if (!menu.contains(event.target)) toggleMenu(false);
});
document.addEventListener("focusin", (event) => {
  if (!links.contains(event.target) && event.target !== menu) toggleMenu(false);
});

const tabs = document.querySelector("#tabs");
const panels = [...document.querySelectorAll(".examples article")];
tabs.hidden = false;
tabs.setAttribute("role", "tablist");
function activate(index) {
  const view = Number(panels[index].dataset.view || 0);
  document
    .querySelectorAll(".examples .views > *")
    .forEach((node, i) => node.classList.toggle("active", i === view));
  panels.forEach((panel, i) => {
    panel.hidden = i !== index;
    const tab = tabs.children[i];
    tab.setAttribute("aria-selected", String(i === index));
    tab.tabIndex = i === index ? 0 : -1;
  });
}
panels.forEach((panel, i) => {
  const tab = document.createElement("button");
  tab.textContent = panel.querySelector("h3").textContent;
  panel.tabIndex = 0;
  panel.setAttribute("role", "tabpanel");
  tab.id = "tab-" + i;
  panel.setAttribute("aria-labelledby", tab.id);
  tab.setAttribute("role", "tab");
  tab.setAttribute("aria-controls", panel.id);
  tab.onclick = () => selectTab(i);
  tab.onkeydown = (event) => {
    const count = panels.length;
    const next = {
      ArrowRight: (i + 1) % count,
      ArrowLeft: (i + count - 1) % count,
      Home: 0,
      End: count - 1,
    }[event.key];
    if (Number.isInteger(next)) {
      event.preventDefault();
      selectTab(next);
      tabs.children[next].focus();
    }
  };
  tabs.append(tab);
});
function selectTab(index) {
  activate(index);
  if (location.hash.startsWith("#example-")) {
    history.replaceState(history.state, "", "#" + panels[index].id);
  }
}

// Keep plain fragment links usable before enhancement and on history navigation.
function revealLinkedPanel() {
  const index = panels.findIndex((panel) => "#" + panel.id === location.hash);
  if (index < 0) return;
  activate(index);
  tabs.children[index].focus({ preventScroll: true });
  tabs.scrollIntoView({ block: "start" });
}
activate(0);
window.addEventListener("hashchange", revealLinkedPanel);
window.addEventListener("load", revealLinkedPanel);
for (const link of document.querySelectorAll('a[href^="#example-"]')) {
  link.addEventListener("click", (event) => {
    if (
      link.hash === location.hash &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.shiftKey &&
      !event.altKey
    ) {
      event.preventDefault();
      revealLinkedPanel();
    }
  });
}

function addCopyButton(block, code, label = "Copy") {
  const button = document.createElement("button");
  button.textContent = label;
  button.setAttribute("aria-live", "polite");
  let timer;
  button.onclick = async () => {
    try {
      const text = code.matches("pre")
        ? [...code.children].map((line) => line.textContent).join("\n") + "\n"
        : code.textContent;
      await navigator.clipboard.writeText(text);
      button.textContent = "Copied";
    } catch {
      window.getSelection().selectAllChildren(code);
      button.textContent = "Select & copy";
    }
    clearTimeout(timer);
    timer = setTimeout(() => {
      button.textContent = label;
    }, 2400);
  };
  block.append(button);
}

for (const block of document.querySelectorAll(".copy")) {
  addCopyButton(block, block.querySelector("code"));
}
addCopyButton(
  document.querySelector(".sketch-bar"),
  document.querySelector("#blink-sketch pre"),
  "Copy sketch",
);

const sections = [...document.querySelectorAll("main > section")];
const sectionLinks = sections.map((section) =>
  document.querySelector('header a[href="#' + section.id + '"]'),
);
const heroActions = document.querySelector(".pitch .actions");
let activeLink;
function highlight() {
  const current = sections.findLastIndex(
    (section) => section.getBoundingClientRect().top <= 145,
  );
  root.classList.toggle(
    "scrolled",
    heroActions.getBoundingClientRect().bottom < 72,
  );
  const nextLink = sectionLinks[current];
  if (nextLink !== activeLink) {
    activeLink?.removeAttribute("aria-current");
    nextLink?.setAttribute("aria-current", "location");
    activeLink = nextLink;
  }
}
window.addEventListener("scroll", highlight, { passive: true });
window.addEventListener("resize", highlight);
highlight();
if ("IntersectionObserver" in window) {
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries)
      if (entry.isIntersecting) {
        entry.target.classList.add("reveal");
        observer.unobserve(entry.target);
      }
  });
  document
    .querySelectorAll(".cards article, section h2")
    .forEach((node) => observer.observe(node));
}

// Restore the last position in this tab without starting playback.
const video = document.querySelector("#blink-video");
const positionKey = "cp-blink-debug-position";
function savePosition() {
  try {
    if (video.ended || video.currentTime < 1)
      sessionStorage.removeItem(positionKey);
    else sessionStorage.setItem(positionKey, String(video.currentTime));
  } catch {
    /* Native controls still work when storage is disabled. */
  }
}
try {
  const position = Number(sessionStorage.getItem(positionKey));
  if (position >= 1 && position < 30) {
    video.preload = "metadata";
    video.currentTime = position;
  }
} catch {
  /* Storage is optional. */
}
for (const event of ["pause", "seeked", "ended"]) {
  video.addEventListener(event, savePosition);
}
window.addEventListener("pagehide", savePosition);
