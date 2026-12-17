import mongoose from "mongoose";

const propertySchema = new mongoose.Schema({
  example: { type: Boolean, default: false },
  owner: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  title: {
    type: String,
    required: true,
    trim: true,
  },
  location: {
    // Address details supplied by the owner.
    address: { type: String, required: true, trim: true },
    locality: { type: String, trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, trim: true },
    pincode: { type: String, trim: true },
    placeId: { type: String, trim: true },
    latitude: { type: Number, min: -90, max: 90 },
    longitude: { type: Number, min: -180, max: 180 },
  },
  propertyType: { type: String, required: true, trim: true },
  bedrooms: { type: Number, min: 0, validate: Number.isInteger },
  areaSqFt: { type: Number, min: 1 },
  images: [String],
  amenities: [String],
  // Amount in rupees, per month for rentals.
  price: {
    type: Number,
    required: true,
    min: 0,
  },
  listingType: {
    type: String,
    required: true,
    enum: ["sale", "rent"],
  },
}, { timestamps: true, optimisticConcurrency: true });

propertySchema.index({ owner: 1, createdAt: -1 });
propertySchema.index({ listingType: 1, price: 1 });

const Property = mongoose.model("Property", propertySchema);

export default Property;
