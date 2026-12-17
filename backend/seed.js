import mongoose from "mongoose";
import bcrypt from "bcrypt";
import { randomUUID, createHash } from "node:crypto";
import Property from "./models/Property.js";
import User from "./models/User.js";

// Fictional examples. Sale prices in lakh, rents in thousands of rupees.
const areas = [
  ["HSR Layout", "560102", 124, 38, ["Sunrise Park", "Fern Grove", "The Verandah", "Oriole House", "Cedar Nest"]],
  ["Whitefield", "560066", 110, 32, ["The Courtyard", "Orchid Square", "Willow Lane", "Copperleaf", "Birch Court"]],
  ["Hebbal", "560024", 86, 28, ["Lakeview Homes", "Silver Oak", "Lotus Row", "The Terraces", "Palm Studio"]],
  ["Koramangala", "560034", 162, 48, ["Orchard Court", "Amber Gardens", "Sandalwood House", "Elm Heights", "The Nook"]],
  ["Indiranagar", "560038", 185, 53, ["Canopy Walk", "Garden Mews", "Juniper Villa", "Bloom Court", "Olive Loft"]],
  ["Electronic City", "560100", 72, 23, ["Rainbow Enclave", "Bluebell Place", "Maple Villas", "Aspen Rise", "Ivy Corner"]],
];

const layouts = [
  ["sale", "Apartment", 2, 1180, 1],
  ["sale", "Apartment", 1, 760, 0.69],
  ["sale", "Villa", 3, 2100, 1.85],
  ["rent", "Apartment", 2, 1050, 1],
  ["rent", "Studio", 1, 510, 0.6],
];

// Stable IDs let the seed be rerun without replacing any existing data.
function id(label) {
  return createHash("sha256").update("propview-demo-v1/" + label).digest("hex").slice(0, 24);
}

try {
  const uri = new URL(process.env.LOCAL_MONGODB_URI || process.env.MONGODB_URI);
  if (!["127.0.0.1", "localhost"].includes(uri.hostname) || uri.pathname !== "/propview_v2") {
    throw new Error("Seed only the local propview_v2 database.");
  }
  await mongoose.connect(uri.href);
  const owner = id("owner");
  if (!(await User.exists({ _id: owner }))) {
    await User.create({ _id: owner, username: "propview_examples", passwordHash: await bcrypt.hash(randomUUID(), 12) });
  }
  let inserted = 0;
  for (const [i, area] of areas.entries()) {
    const [locality, pincode, sale, rent, names] = area;
    for (const [j, layout] of layouts.entries()) {
      const [listingType, propertyType, bedrooms, size, factor] = layout;
      const _id = id(names[j]);
      if (await Property.exists({ _id })) continue;
      const createdAt = new Date(Date.now() - (j * areas.length + i + 1) * 3600000);
      await Property.create({
        _id, owner, example: true, title: names[j], createdAt,
        listingType, propertyType, bedrooms, areaSqFt: size + i * 15,
        price: Math.round((listingType === "sale" ? sale * 100000 : rent * 1000) * factor),
        location: { address: (j + 1) + " Example Lane", locality, city: "Bengaluru", state: "Karnataka", pincode },
        amenities: propertyType === "Villa" ? ["Garden", "Parking", "Balcony"] : ["Lift", "Security", "Power backup"],
      });
      inserted++;
    }
  }
  console.log("Example properties added:", inserted);
} finally {
  await mongoose.disconnect();
}
