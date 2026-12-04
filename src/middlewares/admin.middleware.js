import userModel from "../models/user.model.js";

const requireAdmin = async (req, res, next) => {
  try {
    const user = await userModel.findById(req.user.id).select("role isActive");
    if (!user || !user.isActive) {
      return res.status(403).json({ success: false, message: "Your account cannot access the admin panel." });
    }
    if (user.role !== "admin") {
      return res.status(403).json({ success: false, message: "Administrator access is required." });
    }
    return next();
  } catch (error) {
    console.error("Admin access check failed:", error.message);
    return res.status(500).json({ success: false, message: "Could not verify administrator access." });
  }
};

export default requireAdmin;
