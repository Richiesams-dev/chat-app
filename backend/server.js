import express from "express";
import mongoose from "mongoose";
import cors from "cors";
import dotenv from "dotenv";
import { createServer } from "http";
import { Server } from "socket.io";

// Import routes
import authRoutes from "./routes/auth.js";
import messageRoutes from "./routes/messages.js";

// Import models
import Message from "./models/Message.js";
import User from "./models/User.js";

dotenv.config();

const app = express();
const server = createServer(app);
const io = new Server(server, {
  cors: {
    origin: process.env.CLIENT_URL || "http://localhost:3000",
    methods: ["GET", "POST"],
  },
});

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.use("/api/auth", authRoutes);
app.use("/api/messages", messageRoutes);

// Basic route
app.get("/", (req, res) => {
  res.json({ message: "Chat App API is running!" });
});

// Socket.io connection with authentication
io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth.token;
    if (!token) {
      return next(new Error("Authentication error"));
    }

    // Verify token and get user (you'll need to implement this)
    // For now, we'll use a simple approach
    socket.userId = socket.handshake.auth.userId;
    socket.username = socket.handshake.auth.username;
    next();
  } catch (error) {
    next(new Error("Authentication error"));
  }
});

io.on("connection", (socket) => {
  console.log("User connected:", socket.id, socket.username);

  socket.on("join_room", (roomId) => {
    socket.join(roomId);
    console.log(`User ${socket.username} joined room ${roomId}`);

    // Notify others in the room
    socket.to(roomId).emit("user_joined", {
      username: socket.username,
      message: `${socket.username} joined the room`,
    });
  });

  socket.on("send_message", async (data) => {
    try {
      // Save message to database
      const message = new Message({
        room: data.room,
        author: socket.userId,
        authorName: socket.username,
        message: data.message,
        messageType: data.messageType || "text",
        fileUrl: data.fileUrl,
      });

      await message.save();

      // Emit to all in the room including sender
      io.to(data.room).emit("receive_message", {
        _id: message._id,
        room: message.room,
        author: { _id: socket.userId, username: socket.username },
        authorName: socket.username,
        message: message.message,
        messageType: message.messageType,
        fileUrl: message.fileUrl,
        timestamp: message.timestamp,
      });

      console.log("Message saved and broadcasted:", data.message);
    } catch (error) {
      console.error("Error saving message:", error);
    }
  });

  socket.on("disconnect", async () => {
    console.log("User disconnected:", socket.username);

    // Update user status to offline
    if (socket.userId) {
      await User.findByIdAndUpdate(socket.userId, {
        isOnline: false,
        lastSeen: new Date(),
      });
    }
  });
});

// MongoDB connection
const PORT = process.env.PORT || 5000;
const MONGODB_URI =
  process.env.MONGODB_URI || "mongodb://localhost:27017/chat-app";

mongoose
  .connect(MONGODB_URI)
  .then(() => {
    console.log("Connected to MongoDB");
    server.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  })
  .catch((error) => {
    console.log("Database connection failed:", error);
  });
