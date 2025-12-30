import express from "express";
import mongoose from "mongoose";
import commandRoutes from "./routes/commands.js";
import dotenv from "dotenv";

dotenv.config();

const app = express();

app.use(express.json());
app.use("/api/commands", commandRoutes);

mongoose
    .connect(process.env.MONGODB_URI || "mongodb://localhost:27017/device_commands")
    .then(() => {
        console.log("Connected to MongoDB");
    })
    .catch((err) => {
        console.error("MongoDB connection error:", err);
        process.exit(1);
    });

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});

export default app;
