import { Entity, Column, Index, BeforeInsert, BeforeUpdate, OneToMany } from "typeorm";
import { BaseModel } from "./BaseModel";
import * as bcrypt from "bcrypt";
import { UserRole } from "./UserRole";

@Entity({ name: "users" })
export class User extends BaseModel {
  @Column({ type: "uuid" })
  tenantId!: string;

  @Column()
  name!: string;

  @Index()
  @Column({ unique: true })
  email!: string;

  @Index()
  @Column({ unique: true })
  phoneNumber!: string;

  @Column()
  password!: string;

  @OneToMany(() => UserRole, userRole => userRole.user)
  userRoles!: UserRole[];

  @BeforeInsert()
  @BeforeUpdate()
  async hashPassword() {
    if (this.password) {
      this.password = await bcrypt.hash(this.password, 10);
    }
  }
}
