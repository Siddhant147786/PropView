import Property from "../models/Property.js";
import { filters, listingFields, number, badRequest } from "../utils/search.js";
import { removeFile } from "./images.js";
export async function locations(req, res) {
  const q = req.query.q ?? "";
  if (typeof q !== "string" || q.length > 120) throw badRequest("Invalid location");
  const names = await Property.aggregate([
    { $project: { name: ["$location.city", "$location.locality"] } },
    { $unwind: "$name" },
    { $match: { name: { $type: "string", $ne: "", $regex: RegExp.escape(q.trim()), $options: "i" } } },
    { $group: { _id: "$name" } },
    { $sort: { _id: 1 } },
    { $limit: 20 },
  ]).collation({ locale: "en", strength: 2 });
  res.json({ locations: names.map(row => row._id) });
}

export async function create(req, res) {
  const property = await Property.create({ ...listingFields(req.body), owner: req.user.id });
  res.status(201).json({ property });
}

export async function listProperties(req, res) {
  const filter = filters(req.query);
  if (req.user) filter.owner = req.user._id;
  const page = number(req.query.page ?? 1, "page", 10000, true);
  const limit = number(req.query.limit ?? 12, "limit", 50, true);
  if (!page || !limit) throw badRequest("Page and limit start at 1.");
  const sort = { newest: "-createdAt -_id", priceAsc: "price _id", priceDesc: "-price _id" };
  const order = req.query.sort ?? "newest";
  if (typeof order !== "string" || !Object.hasOwn(sort, order)) throw badRequest("Invalid sort");
  const [properties, total] = await Promise.all([
    Property.find(filter).sort(sort[order]).skip((page - 1) * limit).limit(limit),
    Property.countDocuments(filter),
  ]);
  res.json({ properties, total, page, limit });
}

export async function neighbourhoods(req, res) {
  if (!req.query.city) throw badRequest("Choose a city.");
  const filter = filters({ ...req.query, listingType: req.query.listingType ?? "sale" });
  const neighbourhoods = await Property.aggregate([
    { $match: filter },
    { $match: { "location.locality": { $type: "string", $ne: "" } } },
    { $group: {
      _id: "$location.locality", count: { $sum: 1 }, averagePrice: { $avg: "$price" },
      minPrice: { $min: "$price" }, maxPrice: { $max: "$price" },
      latitude: { $avg: "$location.latitude" }, longitude: { $avg: "$location.longitude" },
    } },
    { $sort: { count: -1, _id: 1 } },
    { $project: { _id: 0, locality: "$_id", count: 1, averagePrice: { $round: ["$averagePrice", 0] },
      minPrice: 1, maxPrice: 1, latitude: 1, longitude: 1 } },
  ]).collation({ locale: "en", strength: 2 });
  res.json({ listingType: filter.listingType, neighbourhoods });
}

export async function detail(req, res) {
  const property = await Property.findById(req.params.id);
  if (!property) return res.status(404).json({ message: "Property not found." });
  res.json({ property });
}

export async function update(req, res) {
  req.property.set(listingFields(req.body));
  await req.property.save();
  res.json({ property: req.property });
}

export async function remove(req, res) {
  await Promise.all(req.property.images.map(removeFile));
  await req.property.deleteOne();
  res.sendStatus(204);
}

