import mongoose from "mongoose";

const userSchema = new mongoose.Schema({
  username: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },
  googleId: { type: String, unique: true, sparse: true },
  passwordHash: {
    type: String,
    required: function () { return !this.googleId; },
    select: false,
  },
}, { timestamps: true });

const User = mongoose.model("User", userSchema);

export default User;
