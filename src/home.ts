// Homepage of this fork. It replaces main.ts, which stays as is to keep upstream merges clean.
import customBangs from "../scripts/custom-bangs.json";
import "./home.css";
import { findBang, matchBang } from "./resolve.ts";

type Bang = { trigger: string; label: string; text: string };

/** The bang being typed at the end of the search. */
const TYPED_BANG = /!([^\s!]+)$/;
const MAX_SUGGESTIONS = 16;
/** How many bangs the full list adds at a time. */
const PAGE_SIZE = 100;

function render() {
  const app = document.querySelector<HTMLDivElement>("#app")!;
  app.innerHTML = `
    <main>
      <h1><span class="marker">!unduck</span></h1>

      <form action="/" role="search">
        <div class="field">
          <div class="field-highlight" aria-hidden="true"></div>
          <input name="q" type="text" aria-label="Recherche" aria-describedby="destination"
            placeholder="!lbc vélo de voyage" required autocomplete="off" autocapitalize="off" spellcheck="false" />
        </div>
        <button type="submit">Rechercher</button>
      </form>
      <p id="destination" aria-live="polite"></p>

      <ul class="bangs" aria-label="Quelques bangs"></ul>
      <details>
        <summary>Tous les bangs</summary>
        <input class="filter" type="search" aria-label="Chercher un bang" placeholder="Nom, site ou raccourci"
          autocomplete="off" autocapitalize="off" spellcheck="false" />
        <p class="count" aria-live="polite">Chargement…</p>
        <ul class="all"></ul>
      </details>

      <section>
        <h2>Chercher depuis la barre d’adresse</h2>
        <p>Ajoutez cette URL comme moteur de recherche dans votre navigateur.</p>
        <div class="engine">
          <code></code>
          <button type="button">Copier</button>
        </div>
        <dl>
          <dt>Firefox</dt>
          <dd>Faites un clic droit dans la barre d’adresse, puis choisissez « Ajouter ». Sélectionnez ensuite Unduck dans Paramètres, Recherche.</dd>
          <dt>Chrome, Edge, Brave</dt>
          <dd>Dans les paramètres, ouvrez la gestion des moteurs de recherche. Ajoutez l’URL ci-dessus, puis définissez Unduck par défaut.</dd>
          <dt>Safari</dt>
          <dd>Safari n’accepte pas d’autre moteur que les siens sans extension.</dd>
        </dl>
      </section>
    </main>
    <footer>
      <a href="https://github.com/mathieutu/unduck">Code source</a>
      <a href="https://github.com/T3-Content/unduck">Une idée de Theo</a>
      <a href="https://mathieutu.dev">mathieutu.dev</a>
    </footer>
  `;

  const input = app.querySelector<HTMLInputElement>("input")!;
  const table = fetch("/bangs.txt").then((response) =>
    response.ok ? response.text() : Promise.reject(new Error(`HTTP ${response.status}`)),
  );
  const bangs = table.then(parseBangs);
  const selectBang = setupSearch(app, input, table, bangs);
  setupBangList(app, bangs, selectBang);
  setupCopy(app);
  input.focus();
}

/** Same order as the table: custom bangs, then the most popular ones. */
function parseBangs(table: string): Bang[] {
  const names = new Map(customBangs.map(({ t, s }) => [t, s]));
  return table
    .trim()
    .split("\n")
    .map((line) => {
      const [trigger, domain] = line.split("\t");
      const site = domain.replace(/^www\./, "");
      const name = names.get(trigger);
      const label = name ? `${name}, ${site}` : site;
      return { trigger, label, text: normalize(`!${trigger} ${label}`) };
    });
}

/** Returns the function that puts a bang in the search field, in place of the current one. */
function setupSearch(app: HTMLElement, input: HTMLInputElement, fullTable: Promise<string>, bangs: Promise<Bang[]>) {
  const highlight = app.querySelector<HTMLElement>(".field-highlight")!;
  const destination = app.querySelector<HTMLElement>("#destination")!;
  // Until the full table loads, only the custom bangs are known.
  let table = `\n${customBangs.map(({ t, d, u }) => [t, d, u].join("\t")).join("\n")}\n`;
  let allBangs: Bang[] = [];
  const list = app.querySelector<HTMLElement>(".bangs")!;

  // Same setting and fallback as src/redirect.ts.
  const defaultTrigger = localStorage.getItem("default-bang") ?? "ddg";
  const getDefaultName = () =>
    customBangs.find(({ t }) => t === defaultTrigger)?.s ??
    (findBang(table, defaultTrigger) ?? findBang(table, "g"))!.domain.replace(/^www\./, "");

  const update = () => {
    const query = input.value;
    const match = matchBang(query, table, allBangs.length > 0);

    highlight.textContent = query;
    if (match?.bang) {
      const mark = document.createElement("mark");
      mark.textContent = query.slice(match.start, match.end);
      highlight.replaceChildren(query.slice(0, match.start), mark, query.slice(match.end));
    }
    highlight.scrollLeft = input.scrollLeft;

    const prefix = query.match(TYPED_BANG)?.[1].toLowerCase() ?? "";
    // The exact bang goes first. The sort keeps the order of the others.
    const suggestions = prefix
      ? allBangs
          .filter(({ trigger }) => trigger.startsWith(prefix))
          .sort((a, b) => Number(b.trigger === prefix) - Number(a.trigger === prefix))
      : [];
    showBangs(suggestions);

    if (match?.bang) destination.textContent = `Direction ${match.bang.domain.replace(/^www\./, "")}`;
    else if (suggestions.length) destination.textContent = `!${prefix}… à compléter, sinon direction ${getDefaultName()}`;
    else if (match && allBangs.length) destination.textContent = `!${match.trigger} n’existe pas, direction ${getDefaultName()}`;
    else destination.textContent = `Sans bang, direction ${getDefaultName()}`;
  };

  /** Without suggestions, shows the custom bangs that have a name (`s`). */
  const showBangs = (suggestions: Bang[]) => {
    const shown = suggestions.length
      ? suggestions.slice(0, MAX_SUGGESTIONS)
      : customBangs.flatMap(({ t, s }) => (s ? [{ trigger: t, label: s }] : []));
    list.replaceChildren(...shown.map(({ trigger, label }) => createBangItem(trigger, label, selectBang)));
  };

  const selectBang = (trigger: string) => {
    const query = input.value;
    // The suggestions are for the bang being typed, even if there is another one before it.
    const typed = query.match(TYPED_BANG);
    const { start, end } = typed
      ? { start: typed.index!, end: query.length }
      : (matchBang(query, table, allBangs.length > 0) ?? { start: 0, end: 0 });
    const terms = `${query.slice(0, start).trimEnd()} ${query.slice(end).trimStart()}`.trim();
    input.value = `!${trigger} ${terms}`;
    input.focus();
    update();
  };

  input.addEventListener("input", update);
  input.addEventListener("scroll", () => (highlight.scrollLeft = input.scrollLeft));

  update();
  Promise.all([fullTable, bangs])
    .then(([text, parsed]) => {
      table = text;
      allBangs = parsed;
      update();
    })
    .catch((error) => console.warn("bangs.txt:", error));

  return selectBang;
}

function createBangItem(trigger: string, label: string, selectBang: (trigger: string) => void) {
  const button = document.createElement("button");
  button.type = "button";
  const name = document.createElement("strong");
  name.textContent = `!${trigger}`;
  button.append(name, ` ${label}`);
  button.addEventListener("click", () => selectBang(trigger));
  const item = document.createElement("li");
  item.append(button);
  return item;
}

/** Lowercase, without accents, so that "wikipedia" finds "Wikipédia". */
const normalize = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function setupBangList(app: HTMLElement, allBangs: Promise<Bang[]>, selectBang: (trigger: string) => void) {
  const details = app.querySelector("details")!;
  const filter = details.querySelector<HTMLInputElement>(".filter")!;
  const count = details.querySelector<HTMLElement>(".count")!;
  const list = details.querySelector<HTMLElement>(".all")!;

  // There are thousands of bangs, so the list loads when it opens and grows as it scrolls.
  const build = async () => {
    const { compare } = new Intl.Collator("fr", { numeric: true });
    const bangs = [...(await allBangs)].sort((a, b) => compare(a.trigger, b.trigger));
    let matches = bangs;

    const showMore = () => {
      const start = list.childElementCount;
      const page = matches.slice(start, start + PAGE_SIZE);
      list.append(...page.map(({ trigger, label }) => createBangItem(trigger, label, selectBang)));
    };
    const update = () => {
      const search = normalize(filter.value.trim());
      matches = bangs.filter(({ text }) => text.includes(search));
      list.replaceChildren();
      showMore();
      list.scrollTop = 0;
      count.textContent = matches.length
        ? `${matches.length.toLocaleString("fr")} bang${matches.length > 1 ? "s" : ""}`
        : "Aucun bang trouvé. Essayez le nom du site.";
    };
    filter.addEventListener("input", update);
    list.addEventListener("scroll", () => {
      if (list.scrollTop + 2 * list.clientHeight > list.scrollHeight) showMore();
    });
    update();
  };

  details.addEventListener(
    "toggle",
    () =>
      build().catch((error) => {
        console.warn("bangs.txt:", error);
        count.textContent = "La liste n’a pas pu être chargée. Rechargez la page.";
      }),
    { once: true },
  );
}

function setupCopy(app: HTMLElement) {
  const url = `${location.origin}/?q=%s`;
  const button = app.querySelector<HTMLButtonElement>(".engine button")!;
  app.querySelector(".engine code")!.textContent = url;
  button.addEventListener("click", async () => {
    await navigator.clipboard.writeText(url);
    button.textContent = "Copié";
    setTimeout(() => (button.textContent = "Copier"), 2000);
  });
}

// Searches are handled by the inline script (src/redirect.ts).
if (!new URLSearchParams(location.search).get("q")?.trim()) render();
