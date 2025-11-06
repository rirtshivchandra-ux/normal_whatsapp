import { Entity, Column, OneToMany } from "typeorm";
import { BaseModel } from "./BaseModel";
import { UserRole } from "./UserRole";

@Entity({ name: "roles" })
export class Role extends BaseModel {
  @Column({ unique: true })
  name!: string;

  @Column({ nullable: true })
  description?: string;

  @OneToMany(() => UserRole, userRole => userRole.role)
  userRoles!: UserRole[];
}
