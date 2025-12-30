import Command from "../models/Command.js";

async function scheduleCommand(req, res) {
    try {
        const { deviceId, type, params = {} } = req.body;
        const idempotencyKey = req.headers["idempotency-key"];

        if (!deviceId || !type) {
            return res.status(400).json({ error: "deviceId and type are required" });
        }

        if (!["PING", "REBOOT", "COLLECT_LOGS"].includes(type)) {
            return res.status(400).json({ error: "Invalid command type" });
        }

        if (idempotencyKey) {
            const existingCommand = await Command.findOne({ idempotencyKey });
            if (existingCommand) {
                return res.status(200).json(existingCommand);
            }
        }

        const command = new Command({
            deviceId,
            type,
            params,
            idempotencyKey,
        });

        await command.save();
        console.log(`Command scheduled: ${command._id} for device ${deviceId}`);

        return res.status(201).json(command);
    } catch (error) {
        console.error("Schedule command error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
}

async function pollNextCommand(req, res) {
    try {
        const { deviceId } = req.params;
        const now = new Date();
        console.log(now);

        const command = await Command.findOneAndUpdate(
            {
                deviceId,
                $or: [
                    { status: "PENDING" },
                    {
                        status: "LEASED",
                        leaseExpiresAt: { $lt: now },
                    },
                ],
            },
            {
                status: "LEASED",
                leasedAt: now,
                leaseExpiresAt: new Date(now.getTime() + 10000),
            },
            {
                sort: { createdAt: 1 },
                new: true,
            }
        );

        if (!command) {
            console.log(`No pending commands for device ${deviceId}`);
            return res.status(204).send();
        }

        console.log(`Command leased: ${command._id} to device ${deviceId}`);
        return res.json(command);
    } catch (error) {
        console.error("Poll command error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
}

async function completeCommand(req, res) {
    try {
        const { commandId } = req.params;
        const { status, output } = req.body;

        if (!["SUCCEEDED", "FAILED"].includes(status)) {
            return res.status(400).json({ error: "Status must be SUCCEEDED or FAILED" });
        }

        const now = new Date();

        const command = await Command.findOneAndUpdate(
            {
                _id: commandId,
                status: "LEASED",
                leaseExpiresAt: { $gte: now },
            },
            {
                status,
                output,
                completedAt: now,
            },
            {
                new: true,
            }
        );

        if (!command) {
            return res.status(409).json({
                error: "Command not leased or lease expired",
            });
        }

        console.log(`Command completed: ${commandId} with status ${status}`);

        return res.json({
            commandId: command._id,
            status: command.status,
            completedAt: command.completedAt,
        });
    } catch (error) {
        console.error("Complete command error:", error);
        return res.status(500).json({ error: "Internal server error" });
    }
}

export default {
    scheduleCommand,
    pollNextCommand,
    completeCommand,
};
