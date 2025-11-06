import "reflect-metadata";
import {
  Entity,
  Column,
} from 'typeorm';
import { BaseModel } from "./BaseModel";

@Entity({ name: 'tenants' })
export class Tenant extends BaseModel {

  @Column({ type: 'varchar', length: 255 })
  name!: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  domain?: string;

  @Column({ nullable: true })
  ConnectionString?: string;
}
