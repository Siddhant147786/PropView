export async function api(path, method = "GET", body) {
  const form = body instanceof FormData;
  const response = await fetch("/api/" + path, {
    method,
    credentials: "include",
    headers: body && !form ? { "Content-Type": "application/json" } : {},
    body: form ? body : JSON.stringify(body),
  });
  if (response.status === 204) return;
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw Object.assign(
      new Error(
        data.message || "Could not reach PropView. Check the API server.",
      ),
      { status: response.status },
    );
  return data;
}

export const types = ["Apartment", "Villa", "House", "Plot", "Flat", "Studio"];
export function money(n) {
  if (n >= 10000000) return "₹" + (n / 10000000).toFixed(2) + " Cr";
  if (n >= 100000) return "₹" + +(n / 100000).toFixed(2) + " L";
  return "₹" + n.toLocaleString("en-IN");
}

export const examples = [
  ["Sunrise Park", "HSR Layout", 12400000, 2, 1180],
  ["The Courtyard", "Whitefield", 11000000, 2, 1090],
  ["Lakeview Homes", "Hebbal", 8600000, 2, 1020],
  ["Orchard Court", "Koramangala", 16200000, 3, 1530],
].map(([title, locality, price, bedrooms, areaSqFt], index) => ({
  title,
  location: { city: "Bengaluru", locality },
  price,
  bedrooms,
  areaSqFt,
  example: true,
  propertyType: "Apartment",
  listingType: "sale",
  images: [],
  _id: "example-" + index,
}));

export function searchParams(form) {
  const [minPrice, maxPrice] = form.budget.split("-");
  const fields = {
    q: form.q.trim(),
    minPrice,
    maxPrice,
    propertyType: form.type,
    listingType: form.mode,
  };
  return Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value),
  );
}

export function exampleMatches(params) {
  return examples.filter(
    (p) =>
      p.listingType === params.listingType &&
      (!params.propertyType || p.propertyType === params.propertyType) &&
      (!params.minPrice || p.price >= +params.minPrice) &&
      (!params.maxPrice || p.price <= +params.maxPrice) &&
      [p.title, p.location.locality, p.location.city].some((v) =>
        v.toLowerCase().includes((params.q || "").toLowerCase()),
      ),
  );
}
