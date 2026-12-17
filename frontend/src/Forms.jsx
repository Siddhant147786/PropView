import React, { useEffect, useRef, useState } from "react";
import { X, Trash2, Sparkles } from "lucide-react";
import { api, money, types } from "./api";
import { Photo, Card } from "./Explore";

export function Modal({ title, close, children }) {
  const ref = useRef();
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="p-6">
        <div className="flex items-center justify-between gap-4 mb-5">
          <h2>{title}</h2>
          <button aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function Auth({ done }) {
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const body = Object.fromEntries(new FormData(e.currentTarget));
    try {
      if (register) await api("auth/register", "POST", body);
      done((await api("auth/login", "POST", body)).user);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="stack">
      <label>
        Username
        <input name="username" required autoComplete="username" />
      </label>
      <label>
        Password
        <input
          type="password"
          name="password"
          minLength={8}
          required
          autoComplete={register ? "new-password" : "current-password"}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy}>
        {register ? "Create account" : "Sign in"}
      </button>
      <button
        type="button"
        onClick={() => {
          setRegister(!register);
          setError("");
        }}
      >
        {register
          ? "Already registered? Sign in"
          : "New to PropView? Create account"}
      </button>
      {import.meta.env.VITE_GOOGLE_LOGIN === "true" && (
        <a className="secondary" href="/api/auth/google">
          Continue with Google
        </a>
      )}
    </form>
  );
}

let maps;
function loadPlaces() {
  if (!maps)
    maps = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src =
        "https://maps.googleapis.com/maps/api/js?libraries=places&key=" +
        encodeURIComponent(import.meta.env.VITE_GOOGLE_MAPS_KEY);
      script.onload = () => resolve(window.google?.maps?.places);
      script.onerror = reject;
      document.head.append(script);
    });
  return maps;
}

export function Places({ onChoose, localSearch = false }) {
  const host = useRef();
  const [failed, setFailed] = useState(false);
  const [term, setTerm] = useState("");
  const [matches, setMatches] = useState([]);
  useEffect(() => {
    if (!localSearch) return;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const result = await api(
          "properties?limit=50&q=" + encodeURIComponent(term.trim()),
        );
        const locations = result.properties.flatMap(({ location }) => [
          location.city,
          location.locality,
        ]);
        const options = [...new Set(locations)].filter(
          (name) =>
            name && name.toLowerCase().includes(term.trim().toLowerCase()),
        );
        if (active) setMatches(options.slice(0, 8));
      } catch {
        if (active) setMatches([]);
      }
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [term, localSearch]);
  const callback = useRef(onChoose);
  callback.current = onChoose;
  useEffect(() => {
    if (!import.meta.env.VITE_GOOGLE_MAPS_KEY) return;
    let active = true;
    const el = host.current;
    loadPlaces()
      .then((places) => {
        if (!active) return;
        const widget = new places.PlaceAutocompleteElement({
          includedRegionCodes: ["in"],
        });
        widget.addEventListener("gmp-error", () => active && setFailed(true));
        widget.addEventListener("gmp-select", ({ placePrediction }) => {
          callback.current(
            placePrediction.mainText?.text ||
              placePrediction.text.text.split(",")[0],
            placePrediction.placeId,
          );
        });
        el.replaceChildren(widget);
      })
      .catch(() => active && setFailed(true));
    return () => {
      active = false;
      el.replaceChildren();
    };
  }, []);
  return (
    <div className="stack">
      <div ref={host} hidden={failed} />
      {failed && (
        <small role="status">
          Google suggestions unavailable.{" "}
          {localSearch
            ? "Search the listed areas below."
            : "Enter the address manually above."}
        </small>
      )}
      {localSearch && (
        <>
          <label>
            Search listed areas
            <input
              type="search"
              placeholder="Type a city or locality"
              value={term}
              onChange={(e) => setTerm(e.target.value)}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            {matches.map((name) => (
              <button
                className="secondary"
                key={name}
                type="button"
                onClick={() => onChoose(name)}
              >
                {name}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

export function Editor({ property, done, changed }) {
  const [p, setP] = useState(property);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [place, setPlace] = useState(p?.location.placeId || "");
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const data = new FormData(e.currentTarget);
    const {
      address,
      city,
      locality,
      state,
      pincode,
      amenities,
      photos,
      ...fields
    } = Object.fromEntries(data);
    const files = data.getAll("photos").filter((f) => f.size);
    if (
      files.length + (p?.images.length || 0) > 10 ||
      files.some((f) => f.size > 5 * 1024 * 1024)
    ) {
      setError("Use up to ten photos, each 5 MB or smaller.");
      setBusy(false);
      return;
    }
    for (const k of ["bedrooms", "areaSqFt"]) if (!fields[k]) delete fields[k];
    let saved;
    try {
      const body = {
        ...fields,
        location: {
          ...p?.location,
          address,
          city,
          locality,
          state,
          pincode,
          placeId: place,
        },
        amenities: amenities
          .split(",")
          .map((x) => x.trim())
          .filter(Boolean),
      };
      saved = (
        await api(
          p ? "properties/" + p._id : "properties",
          p ? "PUT" : "POST",
          body,
        )
      ).property;
      for (const file of files) {
        const upload = new FormData();
        upload.append("image", file);
        const { url } = await api(
          "properties/" + saved._id + "/images",
          "POST",
          upload,
        );
        saved.images.push(url);
      }
      done(saved);
    } catch (err) {
      if (saved) {
        setP(saved);
        changed();
        // Keep the listing details for a retry and clear only the file picker.
        e.target.elements.photos.value = "";
        setError(
          "Listing saved. Check uploaded photos before retrying. " +
            err.message,
        );
      } else setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  async function removeImage(url) {
    try {
      await api(
        "properties/" + p._id + "/images/" + url.split("/").pop(),
        "DELETE",
      );
      setP({ ...p, images: p.images.filter((value) => value !== url) });
      changed();
    } catch (err) {
      setError(err.message);
    }
  }
  const input = (name, label, required = false, num = false) => (
    <label key={name}>
      {label}
      <input
        name={name}
        type={num ? "number" : "text"}
        min={num ? 0 : undefined}
        required={required}
        defaultValue={p?.[name] ?? p?.location[name] ?? ""}
      />
    </label>
  );
  return (
    <form className="stack" onSubmit={submit}>
      {input("title", "Property title", true)}
      <div className="pair">
        <label>
          Listing type
          <select name="listingType" defaultValue={p?.listingType}>
            <option value="sale">For sale</option>
            <option value="rent">For rent</option>
          </select>
        </label>
        <label>
          Property type
          <select name="propertyType" defaultValue={p?.propertyType}>
            {types.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
      </div>
      {input("price", "Price in ₹ (monthly for rent)", true, true)}
      <div className="pair">
        {input("bedrooms", "Bedrooms", false, true)}
        {input("areaSqFt", "Area in sq ft", false, true)}
      </div>
      {input("address", "Public street address", true)}
      <div className="pair">
        {input("locality", "Locality")}
        {input("city", "City", true)}
        {input("state", "State")}
        {input("pincode", "PIN code")}
      </div>
      {import.meta.env.VITE_GOOGLE_MAPS_KEY && (
        <div>
          Link a Google place (optional)
          <Places onChoose={(_, id) => setPlace(id)} />
          {place && (
            <button type="button" onClick={() => setPlace("")}>
              Remove linked place
            </button>
          )}
        </div>
      )}
      <label>
        Amenities, separated by commas
        <input name="amenities" defaultValue={p?.amenities.join(", ")} />
      </label>
      <div className="flex gap-2 flex-wrap">
        {p?.images.map((url) => (
          <button
            type="button"
            key={url}
            disabled={busy}
            onClick={() => removeImage(url)}
            aria-label="Remove photo"
          >
            <img className="w-16 h-14 object-cover" src={url} alt="" />
            <Trash2 size={16} />
          </button>
        ))}
      </div>
      <label>
        Photos · JPEG, PNG or WebP
        <input
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp"
          name="photos"
        />
      </label>
      {error && <p role="alert">{error}</p>}
      <button className="primary" disabled={busy}>
        {busy ? "Saving…" : p ? "Save changes" : "Publish listing"}
      </button>
    </form>
  );
}

export function Detail({ p, user, edit, removed }) {
  const [index, setIndex] = useState(0);
  const [error, setError] = useState("");
  async function remove() {
    if (!confirm("Delete this property and its photos?")) return;
    try {
      await api("properties/" + p._id, "DELETE");
      removed();
    } catch (err) {
      setError(err.message);
    }
  }
  return (
    <div className="stack">
      <div className="gallery">
        <Photo property={p} index={index} />
      </div>
      {p.images.length > 1 && (
        <div className="flex gap-2 flex-wrap">
          {p.images.map((url, i) => (
            <button key={url} onClick={() => setIndex(i)}>
              <img
                className="w-16 h-12 object-cover"
                src={url}
                alt={"Photo " + (i + 1)}
              />
            </button>
          ))}
        </div>
      )}
      {p.example && <small>Example listing · for demonstration only</small>}
      <h2>
        {money(p.price)}
        {p.listingType === "rent" && " / month"}
      </h2>
      <p>
        {[
          p.propertyType,
          p.bedrooms != null && p.bedrooms + " BHK",
          p.areaSqFt && p.areaSqFt + " sq ft",
        ]
          .filter(Boolean)
          .join(" · ")}
      </p>
      <p>
        {[
          p.location.address,
          p.location.locality,
          p.location.city,
          p.location.state,
          p.location.pincode,
        ]
          .filter(Boolean)
          .join(", ")}
      </p>
      <p>{p.amenities?.join(" · ")}</p>
      {user && user.id === p.owner && (
        <div className="pair">
          <button className="primary" onClick={edit}>
            Edit listing
          </button>
          <button className="secondary" onClick={remove}>
            Delete listing
          </button>
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}

export function Guide({ filters, open }) {
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      setResult(
        await api("propguide", "POST", {
          question: e.target.question.value,
          filters,
        }),
      );
    } catch (err) {
      setResult({ answer: err.message });
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="stack" onSubmit={submit}>
      <p>
        Ask about listings matching your current search. Leave out personal
        information.
      </p>
      <textarea
        name="question"
        maxLength={600}
        required
        placeholder="Which homes fit my budget?"
      />
      <button className="primary" disabled={busy}>
        <Sparkles size={16} />
        {busy ? "Thinking…" : "Ask AI"}
      </button>
      <p className="whitespace-pre-wrap">{result?.answer}</p>
      {result?.listings?.map((p) => (
        <Card key={p._id} property={p} open={open} />
      ))}
    </form>
  );
}
