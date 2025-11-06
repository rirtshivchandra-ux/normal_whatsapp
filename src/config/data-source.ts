import "reflect-metadata";
import { DataSource } from "typeorm";
import { config } from "dotenv";
import { User } from "../models/User";
import { Tenant } from "../models/Tenant";
import { Role } from "../models/Role";
import { UserRole } from "../models/UserRole";
import { WhatsAppSession } from "../models/WhatsAppSession";



config(); // Load .env file

export const AppDataSource = new DataSource({
  type: "postgres",
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  username: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
  schema: process.env.DB_SCHEMA || "public", // 👈 Add this line
  synchronize: false,
  logging: true,
  entities: [
    Tenant, 
    User, 
    Role, 
    UserRole,
    WhatsAppSession
  ],
  migrations: ["src/migrations/*.ts"],
});

