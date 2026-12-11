import { afterAll, beforeEach, describe, expect, it } from "@jest/globals";
import { Role } from "@prisma/client";
import bcrypt from "bcrypt";
import express from "express";
import jwt from "jsonwebtoken";
import request from "supertest";
import app from "../../src/app";
import { authenticate } from "../../src/middleware/auth.middleware";
import { errorHandler } from "../../src/middleware/errorHandler";
import { requireRole } from "../../src/middleware/role.middleware";
import {
  disconnectTestDatabase,
  getTestPrisma,
  resetDatabase,
} from "../utils/db";

const validRegistrationPayload = {
  name: "Test User",
  email: "user@example.com",
  password: "StrongPassword123",
};

describe("Authentication API & Authorization Integration", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  afterAll(async () => {
    await disconnectTestDatabase();
  });

  describe("POST /api/auth/register", () => {
    it("registers a new user, hashes password with bcrypt, assigns USER role, and omits passwordHash", async () => {
      const response = await request(app)
        .post("/api/auth/register")
        .send(validRegistrationPayload);

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.token).toEqual(expect.any(String));
      expect(response.body.data.user).toMatchObject({
        name: "Test User",
        email: "user@example.com",
        role: "USER",
      });
      expect(response.body.data.user.id).toEqual(expect.any(String));
      expect(response.body.data.user.passwordHash).toBeUndefined();
      expect(response.body.data.user.password).toBeUndefined();

      // Verify password hashing in PostgreSQL
      const prisma = getTestPrisma();
      const dbUser = await prisma.user.findUnique({
        where: { email: "user@example.com" },
      });
      expect(dbUser).not.toBeNull();
      expect(dbUser!.role).toBe(Role.USER);
      expect(dbUser!.passwordHash).not.toBe(validRegistrationPayload.password);
      const passwordMatches = await bcrypt.compare(
        validRegistrationPayload.password,
        dbUser!.passwordHash
      );
      expect(passwordMatches).toBe(true);
    });

    it("rejects duplicate email registration (including case variations) with 409", async () => {
      await request(app)
        .post("/api/auth/register")
        .send(validRegistrationPayload)
        .expect(201);

      const duplicateResponse = await request(app)
        .post("/api/auth/register")
        .send({
          name: "Another User",
          email: "USER@Example.com",
          password: "StrongPassword123",
        });

      expect(duplicateResponse.status).toBe(409);
      expect(duplicateResponse.body.success).toBe(false);
    });

    it("rejects missing required fields with 400", async () => {
      const response = await request(app).post("/api/auth/register").send({
        email: "user@example.com",
      });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.error.code).toBe("VALIDATION_ERROR");
    });

    it("rejects invalid email format with 400", async () => {
      const response = await request(app).post("/api/auth/register").send({
        name: "Test User",
        email: "not-an-email",
        password: "StrongPassword123",
      });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    it("rejects weak password with 400", async () => {
      const response = await request(app).post("/api/auth/register").send({
        name: "Test User",
        email: "user@example.com",
        password: "123",
      });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
    });

    it("rejects public registration attempting to assign ADMIN role", async () => {
      const response = await request(app).post("/api/auth/register").send({
        ...validRegistrationPayload,
        role: "ADMIN",
      });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);

      const prisma = getTestPrisma();
      const created = await prisma.user.findUnique({
        where: { email: validRegistrationPayload.email },
      });
      expect(created).toBeNull();
    });
  });

  describe("POST /api/auth/login", () => {
    it("authenticates valid credentials and returns safe user + signed JWT with userId and role claims", async () => {
      await request(app)
        .post("/api/auth/register")
        .send(validRegistrationPayload)
        .expect(201);

      const response = await request(app).post("/api/auth/login").send({
        email: validRegistrationPayload.email,
        password: validRegistrationPayload.password,
      });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.user).toMatchObject({
        name: "Test User",
        email: "user@example.com",
        role: "USER",
      });
      expect(response.body.data.user.passwordHash).toBeUndefined();

      const token = response.body.data.token as string;
      const decoded = jwt.verify(
        token,
        process.env.JWT_SECRET as string
      ) as jwt.JwtPayload;
      expect(decoded.sub).toBe(response.body.data.user.id);
      expect(decoded.userId).toBe(response.body.data.user.id);
      expect(decoded.role).toBe("USER");
    });

    it("rejects incorrect password with 401", async () => {
      await request(app)
        .post("/api/auth/register")
        .send(validRegistrationPayload)
        .expect(201);

      const response = await request(app).post("/api/auth/login").send({
        email: validRegistrationPayload.email,
        password: "WrongPassword123",
      });

      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
    });

    it("rejects unknown email with 401", async () => {
      const response = await request(app).post("/api/auth/login").send({
        email: "unknown@example.com",
        password: "StrongPassword123",
      });

      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
    });
  });

  describe("JWT & Role-Based Authorization Middleware (integration)", () => {
    it("rejects unauthorized access without token on GET /api/auth/me with 401", async () => {
      const response = await request(app).get("/api/auth/me");
      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
    });

    it("rejects invalid JWT on GET /api/auth/me with 401", async () => {
      const response = await request(app)
        .get("/api/auth/me")
        .set("Authorization", "Bearer invalid-token");
      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
    });

    it("rejects expired JWT on GET /api/auth/me with 401", async () => {
      const expiredToken = jwt.sign(
        { sub: "some-id", userId: "some-id", role: "USER" },
        process.env.JWT_SECRET as string,
        { expiresIn: -10 }
      );
      const response = await request(app)
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${expiredToken}`);
      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
    });

    it("returns current user profile for a valid JWT on GET /api/auth/me", async () => {
      const registerRes = await request(app)
        .post("/api/auth/register")
        .send(validRegistrationPayload)
        .expect(201);

      const token = registerRes.body.data.token as string;
      const response = await request(app)
        .get("/api/auth/me")
        .set("Authorization", `Bearer ${token}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toMatchObject({
        email: "user@example.com",
        role: "USER",
      });
      expect(response.body.data.passwordHash).toBeUndefined();
    });

    it("rejects non-admin USER access to an ADMIN-only route with 403 and allows ADMIN access with 200", async () => {
      const testRouterApp = express();
      testRouterApp.get(
        "/admin-only",
        authenticate,
        requireRole("ADMIN"),
        (_req, res) => {
          res.status(200).json({ success: true, message: "Admin access granted" });
        }
      );
      testRouterApp.use(errorHandler);

      const userToken = jwt.sign(
        { sub: "u1", userId: "u1", role: "USER" },
        process.env.JWT_SECRET as string,
        { expiresIn: "1h" }
      );
      const adminToken = jwt.sign(
        { sub: "a1", userId: "a1", role: "ADMIN" },
        process.env.JWT_SECRET as string,
        { expiresIn: "1h" }
      );

      const forbiddenRes = await request(testRouterApp)
        .get("/admin-only")
        .set("Authorization", `Bearer ${userToken}`);
      expect(forbiddenRes.status).toBe(403);
      expect(forbiddenRes.body.success).toBe(false);

      const allowedRes = await request(testRouterApp)
        .get("/admin-only")
        .set("Authorization", `Bearer ${adminToken}`);
      expect(allowedRes.status).toBe(200);
      expect(allowedRes.body.success).toBe(true);
    });
  });
});
