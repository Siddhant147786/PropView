// Search uses exact, case-insensitive matches for structured fields.
export function badRequest(message) {
  return Object.assign(new Error(message), { status: 400 });
}

export function number(value, name, max = Number.MAX_SAFE_INTEGER, integer = false) {
  if (!["string", "number"].includes(typeof value) || !String(value).trim() ||
      !Number.isFinite(Number(value)) || Number(value) < 0 || Number(value) > max ||
      (integer && !Number.isInteger(Number(value)))) {
    throw badRequest("Invalid " + name);
  }
  return Number(value);
}

export function filters(query) {
  const filter = {};
  for (const key of ["city", "locality", "state", "propertyType", "listingType", "q", "placeId"]) {
    if (query[key] === undefined) continue;
    if (typeof query[key] !== "string" || !query[key].trim() || query[key].length > 120) {
      throw badRequest("Invalid " + key);
    }
    const value = query[key].trim();
    const escaped = RegExp.escape(value);
    if (key === "q") {
      filter.$or = ["title", "location.city", "location.locality", "location.address"]
        .map(field => ({ [field]: new RegExp(escaped, "i") }));
    } else if (key === "listingType") {
      if (!["rent", "sale"].includes(value)) throw badRequest("Invalid listingType");
      filter.listingType = value;
    } else if (key === "placeId") {
      filter["location.placeId"] = value;
    } else {
      const field = key === "propertyType" ? key : "location." + key;
      filter[field] = new RegExp("^" + escaped + "$", "i");
    }
  }
  if (query.bedrooms !== undefined) filter.bedrooms = number(query.bedrooms, "bedrooms", 100, true);
  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    const min = number(query.minPrice ?? 0, "minPrice");
    const max = number(query.maxPrice ?? Number.MAX_SAFE_INTEGER, "maxPrice");
    if (min > max) throw badRequest("Minimum price exceeds maximum.");
    filter.price = { $gte: min, $lte: max };
  }
  return filter;
}

export function listingFields(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw badRequest("Expected a listing.");
  const fields = {};
  for (const key of ["title", "propertyType", "listingType"]) {
    if (!(key in body)) continue;
    if (typeof body[key] !== "string" || body[key].length > 160) throw badRequest("Invalid " + key);
    fields[key] = body[key];
  }
  for (const key of ["price", "areaSqFt", "bedrooms"]) {
    if (key in body) fields[key] = number(body[key], key, key === "bedrooms" ? 100 : Number.MAX_SAFE_INTEGER, key === "bedrooms");
  }
  if ("amenities" in body) {
    if (!Array.isArray(body.amenities) || body.amenities.length > 50 ||
        body.amenities.some(item => typeof item !== "string" || item.length > 80)) throw badRequest("Invalid amenities");
    fields.amenities = body.amenities;
  }
  if ("location" in body) {
    const location = body.location;
    if (!location || typeof location !== "object" || Array.isArray(location)) throw badRequest("Invalid location");
    fields.location = {};
    for (const key of ["address", "city", "state", "locality", "pincode", "placeId"]) {
      if (!(key in location)) continue;
      if (typeof location[key] !== "string" || location[key].length > 500) throw badRequest("Invalid " + key);
      fields.location[key] = location[key];
    }
    if ("latitude" in location || "longitude" in location) {
      for (const key of ["latitude", "longitude"]) {
        const value = location[key];
        if (!Number.isFinite(value) || Math.abs(value) > (key === "latitude" ? 90 : 180)) throw badRequest("Invalid " + key);
        fields.location[key] = value;
      }
    }
  }
  if (!Object.keys(fields).length) throw badRequest("No editable fields.");
  return fields;
}
