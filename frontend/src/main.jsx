import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { House, Search, Sparkles, ArrowRight, UserRound } from "lucide-react";
import { api, examples, exampleMatches, searchParams, types } from "./api";
import { AreaMap, Card } from "./Explore";
import { Auth, Modal, Detail, Editor, Guide, Places } from "./Forms";
import "./style.css";

const initial = { q: "Bengaluru", mode: "sale", budget: "", type: "" };
const budgets = {
  sale: [
    ["-8000000", "Up to ₹80 L"],
    ["8000000-12000000", "₹80 L – ₹1.2 Cr"],
    ["12000000-20000000", "₹1.2 Cr – ₹2 Cr"],
    ["20000000-", "Above ₹2 Cr"],
  ],
  rent: [
    ["-20000", "Up to ₹20,000"],
    ["20000-40000", "₹20,000 – ₹40,000"],
    ["40000-", "Above ₹40,000"],
  ],
};
const titles = {
  login: "Welcome to PropView",
  edit: "List property",
  guide: "Ask PropGuide",
  mine: "My properties",
  account: "Your account",
  about: "About PropView",
  privacy: "Privacy",
  terms: "Terms",
  places: "Explore listed areas",
};

function App() {
  const [user, setUser] = useState(null);
  const [modal, setModal] = useState("");
  const [afterLogin, setAfterLogin] = useState("");
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState(initial);
  const [search, setSearch] = useState(null);
  const [page, setPage] = useState(1);
  const [order, setOrder] = useState("newest");
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [areas, setAreas] = useState([]);
  const [city, setCity] = useState("Bengaluru");
  const [demo, setDemo] = useState(false);
  const [mine, setMine] = useState(false);
  const refresh = () => setReload((i) => i + 1);
  const close = () => {
    setModal("");
    setAfterLogin("");
  };
  const patch = (values) => setForm((old) => ({ ...old, ...values }));
  const current = search || initial;
  const [suggestions, setSuggestions] = useState([]);
  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const data = await api(
          "locations?q=" + encodeURIComponent(form.q.trim()),
        );
        if (active) setSuggestions(data.locations);
      } catch {
        if (active) setSuggestions([]);
      }
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [form.q, reload]);
  useEffect(() => {
    api("auth/me")
      .then((r) => setUser(r.user))
      .catch(() => {});
  }, []);
  useEffect(() => {
    let cancelled = false;
    async function load() {
      setBusy(true);
      setError("");
      const params = mine ? {} : searchParams(current);
      const query = new URLSearchParams({
        ...params,
        page,
        limit: search || mine ? 12 : 3,
        sort: order,
      });
      try {
        let result = await api(
          (mine ? "properties/mine?" : "properties?") + query,
        );
        // On the overview, prefer Bengaluru and otherwise show the newest listing's city.
        if (!mine && !search && !result.total) {
          const latest = await api("properties?limit=1");
          const newest = latest.properties[0];
          if (newest) {
            const city = newest.location.city;
            const fallback = { ...initial, q: city, mode: newest.listingType };
            result = await api(
              "properties?" +
                new URLSearchParams({
                  city,
                  listingType: fallback.mode,
                  limit: 3,
                }),
            );
            if (!cancelled) setForm(fallback);
          }
        }
        if (cancelled) return;
        if (page > 1 && !result.properties.length) {
          setPage(Math.max(1, Math.ceil(result.total / 12)));
          return;
        }
        const empty =
          !mine && !result.total && !(await api("properties?limit=1")).total;
        if (cancelled) return;
        const list = empty ? exampleMatches(params) : result.properties;
        if (empty && order !== "newest")
          list.sort((a, b) =>
            order === "priceAsc" ? a.price - b.price : b.price - a.price,
          );
        const place = list[0]?.location.city || current.q || "Bengaluru";
        setCity(place);
        setDemo(empty || (list.length > 0 && list.every((p) => p.example)));
        setRows(search || mine ? list : list.slice(0, 3));
        setTotal(empty ? list.length : result.total);
        setAreas([]);
        if (empty && current.mode === "sale" && place === "Bengaluru") {
          setAreas(
            examples.map((p) => ({
              locality: p.location.locality,
              averagePrice: p.price,
            })),
          );
        } else if (!mine && list.length) {
          const stats = await api(
            "neighbourhoods?" +
              new URLSearchParams({
                city: place,
                listingType: list[0].listingType,
              }),
          );
          if (!cancelled) setAreas(stats.neighbourhoods);
        }
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setBusy(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [search, page, order, reload, mine]);
  function scroll(id) {
    requestAnimationFrame(() =>
      document.getElementById(id)?.scrollIntoView({ behavior: "smooth" }),
    );
  }
  function run(next = form) {
    setMine(false);
    setPage(1);
    setForm(next);
    setSearch({ ...next });
    scroll("explore");
  }
  function home() {
    close();
    setMine(false);
    setPage(1);
    setSearch(null);
    setForm(initial);
    setOrder("newest");
    window.scrollTo({ top: 0 });
  }
  function mode(value) {
    const next = { ...form, mode: value, budget: "" };
    setForm(next);
    setSearch(next);
    setMine(false);
    setPage(1);
  }
  function launch(name) {
    if (name === "edit") setSelected(null);
    if (!user) {
      setAfterLogin(name);
      setModal("login");
    } else setModal(name);
  }
  async function open(p) {
    try {
      setSelected(
        p._id.startsWith("example-")
          ? p
          : (await api("properties/" + p._id)).property,
      );
      setModal("detail");
    } catch (err) {
      setError(err.message);
      close();
    }
  }
  function showMine() {
    close();
    setPage(1);
    setMine(true);
    setSearch(null);
    scroll("explore");
  }
  const listTitle = mine
    ? "My properties"
    : search
      ? "Search results"
      : "Homes in " + city;
  const hasSearch = search || mine;
  const logo = (
    <button className="logo" onClick={home}>
      <House size={21} strokeWidth={2.4} />
      PropView
    </button>
  );
  return (
    <>
      <header className="wrap flex items-center justify-between">
        {logo}
        <nav className="flex items-center">
          <button
            className={form.mode === "sale" ? "chosen" : ""}
            onClick={() => {
              mode("sale");
              scroll("search");
            }}
          >
            Buy
          </button>
          <button
            className={form.mode === "rent" ? "chosen" : ""}
            onClick={() => {
              mode("rent");
              scroll("search");
            }}
          >
            Rent
          </button>
          <button
            onClick={() => {
              if (mine) home();
              scroll("explore");
            }}
          >
            Explore areas
          </button>
        </nav>
        <div className="ml-auto flex gap-3">
          <button className="secondary" onClick={() => launch("edit")}>
            List property
          </button>
          <button
            className="primary"
            onClick={() => setModal(user ? "account" : "login")}
          >
            {user && <UserRound size={16} />}
            <span className="max-w-24 truncate">
              {user?.username || "Sign in"}
            </span>
          </button>
        </div>
      </header>
      <main className="wrap">
        <section className="hero">
          <div>
            <div className="eyebrow">Find your place in India</div>
            <h1>
              Find a home.
              <br />
              Know the neighbourhood.
            </h1>
            <p>
              Search homes, explore local prices and get help from AI. <br />A
              simpler way to find your next place.
            </p>
          </div>
          <aside>
            <h3 className="flex items-center gap-3">
              <Sparkles size={22} />
              Ask PropGuide
            </h3>
            <p>
              Not sure where to start? <br />
              Ask your AI property companion.
            </p>
            <button className="example" onClick={() => launch("guide")}>
              “Find a 2 BHK near the metro
              <br />
              within ₹1.2 Cr in Bengaluru.”
            </button>
            <button className="primary" onClick={() => launch("guide")}>
              Ask AI
            </button>
          </aside>
        </section>
        <form
          id="search"
          className="panel search"
          onSubmit={(e) => {
            e.preventDefault();
            run();
          }}
        >
          <div className="tabs">
            {["sale", "rent"].map((t) => (
              <button
                type="button"
                key={t}
                onClick={() => mode(t)}
                aria-pressed={form.mode === t}
              >
                {t === "sale" ? "Buy" : "Rent"}
              </button>
            ))}
          </div>
          <div className="fields">
            <label>
              City or locality
              <div className="relative">
                <input
                  type="search"
                  placeholder="Search across India"
                  value={form.q}
                  onChange={(e) => patch({ q: e.target.value })}
                  onFocus={(e) => e.target.select()}
                  list="locations"
                />
                <datalist id="locations">
                  {[
                    ...new Set([
                      ...suggestions,
                      ...areas.map((a) => a.locality),
                    ]),
                  ].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </datalist>
              </div>
            </label>
            <label>
              Budget
              <select
                value={form.budget}
                onChange={(e) => patch({ budget: e.target.value })}
              >
                <option value="">Any budget</option>
                {budgets[form.mode].map(([v, t]) => (
                  <option key={v} value={v}>
                    {t}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Property type
              <select
                value={form.type}
                onChange={(e) => patch({ type: e.target.value })}
              >
                <option value="">All types</option>
                {types.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <button className="primary">
              <Search size={17} />
              Search homes
            </button>
          </div>
          <div className="popular flex flex-wrap items-center gap-2">
            Popular areas
            {["HSR Layout", "Whitefield", "Hebbal"].map((q) => (
              <button
                type="button"
                aria-label={q}
                key={q}
                onClick={() => run({ ...form, q })}
              >
                {q}
              </button>
            ))}
            <button type="button" aria-label="Search areas" onClick={() => setModal("places")}>
              Search areas
            </button>
          </div>
        </form>
        <section id="explore">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <h2>
              {hasSearch
                ? listTitle
                : "Explore " + city + ", one neighbourhood at a time."}
            </h2>
            {hasSearch && (
              <button className="link" onClick={home}>
                Back to overview
              </button>
            )}
          </div>
          {error ? (
            <p role="alert">
              {error}{" "}
              <button className="link" onClick={refresh}>
                Retry
              </button>
            </p>
          ) : busy ? (
            <p role="status">Loading homes…</p>
          ) : (
            <>
              <p className="sub">
                {hasSearch
                  ? total + " " + (demo ? "example " : "") + "homes found"
                  : demo
                    ? "See example price ranges on the map, then browse homes nearby."
                    : "See local asking prices on the map, then browse homes nearby."}
              </p>
              {hasSearch && (
                <select
                  className="sort"
                  aria-label="Sort listings"
                  value={order}
                  onChange={(e) => {
                    setPage(1);
                    setOrder(e.target.value);
                  }}
                >
                  <option value="newest">Newest first</option>
                  <option value="priceAsc">Price low to high</option>
                  <option value="priceDesc">Price high to low</option>
                </select>
              )}
              <div className={!hasSearch ? "explorer" : ""}>
                {!hasSearch && (
                  <AreaMap
                    areas={areas}
                    city={city}
                    mode={rows[0]?.listingType || current.mode}
                    onPick={(q) =>
                      run({
                        ...initial,
                        mode: rows[0]?.listingType || current.mode,
                        q,
                      })
                    }
                  />
                )}
                <div>
                  {!hasSearch && (
                    <>
                      <h3>{listTitle}</h3>
                      <small>
                        {demo ? "Example listings" : "Available listings"} ·{" "}
                        {(rows[0]?.listingType || current.mode) === "sale"
                          ? "Buy"
                          : "Rent"}
                      </small>
                    </>
                  )}
                  <div className={hasSearch ? "results" : "cards"}>
                    {rows.map((p) => (
                      <Card key={p._id} property={p} open={open} />
                    ))}
                  </div>
                  {!rows.length && (
                    <div className="panel p-6">
                      <p>
                        {mine
                          ? "You haven’t listed any properties yet."
                          : "No matches. Try another locality or a wider budget."}
                      </p>
                      <button
                        className="link mt-3"
                        onClick={() =>
                          mine
                            ? launch("edit")
                            : run({ ...initial, q: "", mode: form.mode })
                        }
                      >
                        {mine ? "List property" : "Show all locations"}
                      </button>
                    </div>
                  )}
                  {!hasSearch && rows.length > 0 && (
                    <button
                      className="secondary w-full"
                      onClick={() =>
                        run({ ...initial, q: city, mode: rows[0].listingType })
                      }
                    >
                      View all homes <ArrowRight size={16} />
                    </button>
                  )}
                  {hasSearch && total > 12 && (
                    <div className="flex justify-center gap-6 mt-6">
                      <button
                        disabled={page === 1}
                        onClick={() => setPage(page - 1)}
                      >
                        Previous
                      </button>
                      {page} / {Math.ceil(total / 12)}
                      <button
                        disabled={page * 12 >= total}
                        onClick={() => setPage(page + 1)}
                      >
                        Next
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </section>
      </main>
      <footer>
        <div className="wrap flex flex-wrap justify-between gap-5">
          <div>
            {logo}
            <small className="block mt-2">
              © 2026 PropView. Find your place in India.
            </small>
          </div>
          <div className="flex gap-6">
            {["about", "privacy", "terms"].map((t) => (
              <button
                key={t}
                className="capitalize"
                onClick={() => setModal(t)}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      </footer>
      {modal && (
        <Modal
          key={modal}
          title={
            modal === "detail"
              ? selected.title
              : modal === "edit" && selected
                ? "Edit property"
                : titles[modal]
          }
          close={close}
        >
          {modal === "login" && (
            <Auth
              done={(u) => {
                setUser(u);
                setModal(afterLogin);
                setAfterLogin("");
                refresh();
              }}
            />
          )}
          {modal === "account" && (
            <div className="stack">
              <p>Signed in as {user.username}</p>
              <button className="primary" onClick={showMine}>
                My properties
              </button>
              <button
                className="secondary"
                onClick={async () => {
                  try {
                    await api("auth/logout", "POST");
                    setUser(null);
                    home();
                  } catch (e) {
                    close();
                    setError(e.message);
                  }
                }}
              >
                Sign out
              </button>
            </div>
          )}
          {modal === "edit" && (
            <Editor
              property={selected}
              changed={refresh}
              done={(p) => {
                refresh();
                setSelected(p);
                setModal("detail");
              }}
            />
          )}
          {modal === "detail" && (
            <Detail
              p={selected}
              user={user}
              edit={() => setModal("edit")}
              removed={() => {
                refresh();
                close();
              }}
            />
          )}
          {modal === "guide" && (
            <Guide filters={searchParams(form)} open={open} />
          )}
          {modal === "places" && (
            <Places
              localSearch
              onChoose={(q) => {
                close();
                run({ ...form, q });
              }}
            />
          )}
          {modal === "about" && (
            <p>
              PropView helps you browse homes for sale or rent in India and
              compare asking prices by neighbourhood.
            </p>
          )}
          {modal === "privacy" && (
            <p>
              Listing addresses and photos are public. We use a cookie to keep
              you signed in. When configured, PropGuide sends your question and
              selected listing details to Google Gemini.
            </p>
          )}
          {modal === "terms" && (
            <p>
              Publish only properties and photos you have permission to share.
              Verify prices and details with the owner. Example listings and the
              illustrative map are for demonstration.
            </p>
          )}
        </Modal>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
