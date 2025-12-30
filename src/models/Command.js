import mongoose from "mongoose";

const commandSchema = new mongoose.Schema(
    {
        deviceId: {
            type: String,
            required: true,
            index: true,
        },
        type: {
            type: String,
            enum: ["PING", "REBOOT", "COLLECT_LOGS"],
            required: true,
        },
        params: {
            type: mongoose.Schema.Types.Mixed,
            default: {},
        },
        status: {
            type: String,
            enum: ["PENDING", "LEASED", "SUCCEEDED", "FAILED"],
            default: "PENDING",
        },
        leasedAt: {
            type: Date,
        },
        leaseExpiresAt: {
            type: Date,
        },
        completedAt: {
            type: Date,
        },
        output: {
            type: mongoose.Schema.Types.Mixed,
        },
        idempotencyKey: {
            type: String,
            index: true,
        },
    },
    {
        timestamps: true,
    }
);

export default mongoose.model("Command", commandSchema);
