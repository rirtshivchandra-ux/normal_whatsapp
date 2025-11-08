import "reflect-metadata";
import { DataSource } from "typeorm";
import { config } from "dotenv";
import { User } from "../models/User";
import { Tenant } from "../models/Tenant";
import { Role } from "../models/Role";
import { UserRole } from "../models/UserRole";
import { WhatsAppSession } from "../models/WhatsAppSession";
import { Message } from "../models/Message";
import { Template } from "../models/Template";
import { Campaign } from "../models/Campaign";
import { Contact } from "../models/Contact";
import { Group } from "../models/Group";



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
  logging: false,
  entities: [
    Tenant, 
    User, 
    Role, 
    UserRole,
    WhatsAppSession,
    Message,
    Template,
    Campaign,
    Contact,
    Group
  ],
  migrations: ["src/migrations/*.ts"],
});

