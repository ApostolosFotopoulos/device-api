import request from "supertest";
import express from "express";
import bodyParser from "body-parser";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";

import Command from "../src/models/Command.js";
import controller from "../src/controllers/commandController.js";

let mongo;
let app;

beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());

    app = express();
    app.use(bodyParser.json());

    app.post("/commands", controller.scheduleCommand);
    app.post("/devices/:deviceId/poll", controller.pollNextCommand);
    app.post("/commands/:commandId/complete", controller.completeCommand);
});

afterEach(async () => {
    await mongoose.connection.db.dropDatabase();
});

afterAll(async () => {
    await mongoose.disconnect();
    await mongo.stop();
});

test("returns 204 when no commands exist", async () => {
    const res = await request(app).post("/devices/d1/poll");
    expect(res.status).toBe(204);
});

test("returns oldest PENDING command and leases it", async () => {
    await Command.create({ deviceId: "d1", type: "PING" });
    await new Promise((r) => setTimeout(r, 5));
    await Command.create({ deviceId: "d1", type: "REBOOT" });

    const res = await request(app).post("/devices/d1/poll");

    expect(res.status).toBe(200);
    expect(res.body.type).toBe("PING");
    expect(res.body.status).toBe("LEASED");
    expect(res.body.leasedAt).toBeDefined();
    expect(res.body.leaseExpiresAt).toBeDefined();
});

test("leased command is not delivered twice", async () => {
    await Command.create({ deviceId: "d1", type: "PING" });

    const r1 = await request(app).post("/devices/d1/poll");
    const r2 = await request(app).post("/devices/d1/poll");

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(204);
});

test("expired lease becomes eligible again", async () => {
    const expired = new Date(Date.now() - 60000);

    await Command.create({
        deviceId: "d1",
        type: "REBOOT",
        status: "LEASED",
        leasedAt: expired,
        leaseExpiresAt: expired,
    });

    const res = await request(app).post("/devices/d1/poll");

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("LEASED");
});

test("concurrent polls do not deliver same command twice", async () => {
    await Command.create({ deviceId: "d1", type: "PING" });

    const [r1, r2] = await Promise.all([
        request(app).post("/devices/d1/poll"),
        request(app).post("/devices/d1/poll"),
    ]);

    const success = [r1, r2].filter((r) => r.status === 200);
    const empty = [r1, r2].filter((r) => r.status === 204);

    expect(success.length).toBe(1);
    expect(empty.length).toBe(1);
});

test("command can be completed within lease", async () => {
    await Command.create({ deviceId: "d1", type: "PING" });

    const poll = await request(app).post("/devices/d1/poll");

    const res = await request(app)
        .post(`/commands/${poll.body._id}/complete`)
        .send({ status: "SUCCEEDED", output: { ok: true } });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe("SUCCEEDED");
});

test("cannot complete expired lease", async () => {
    const expired = new Date(Date.now() - 1000);

    const cmd = await Command.create({
        deviceId: "d1",
        type: "PING",
        status: "LEASED",
        leaseExpiresAt: expired,
    });

    const res = await request(app).post(`/commands/${cmd._id}/complete`).send({ status: "SUCCEEDED" });

    expect(res.status).toBe(409);
});

test("idempotency key prevents duplicate scheduling", async () => {
    const headers = { "idempotency-key": "abc123" };

    const r1 = await request(app).post("/commands").set(headers).send({ deviceId: "d1", type: "PING" });

    const r2 = await request(app).post("/commands").set(headers).send({ deviceId: "d1", type: "PING" });

    expect(r1.body._id).toBe(r2.body._id);
});
