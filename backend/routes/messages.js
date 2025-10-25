import express from "express";
import Message from "../models/Message.js";
import { authenticateToken } from "../middleware/auth.js";

const router = express.Router();

// Get messages for a room
router.get("/:room", authenticateToken, async (req, res) => {
  try {
    const { room } = req.params;
    const { limit = 50, skip = 0 } = req.query;

    const messages = await Message.find({ room })
      .populate("author", "username")
      .sort({ timestamp: -1 })
      .limit(parseInt(limit))
      .skip(parseInt(skip))
      .exec();

    res.json(messages.reverse()); // Reverse to get chronological order
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

// Save message (this will be called via Socket.io)
router.post("/", authenticateToken, async (req, res) => {
  try {
    const { room, message, messageType = "text", fileUrl } = req.body;

    const newMessage = new Message({
      room,
      author: req.user._id,
      authorName: req.user.username,
      message,
      messageType,
      fileUrl,
    });

    await newMessage.save();

    // Populate the saved message
    const populatedMessage = await Message.findById(newMessage._id).populate(
      "author",
      "username"
    );

    res.status(201).json(populatedMessage);
  } catch (error) {
    res.status(500).json({ message: "Server error", error: error.message });
  }
});

export default router;
