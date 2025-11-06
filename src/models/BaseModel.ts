import "reflect-metadata";
import {
  PrimaryGeneratedColumn,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
  BaseEntity,
  Column
} from 'typeorm';


export abstract class BaseModel extends BaseEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;

  @DeleteDateColumn({nullable: true})
  deletedAt?: Date;

  @Column({ type: 'uuid', nullable: true })
  createdBy?: string;
  
  @Column({ type: 'uuid', nullable: true })
  updatedBy?: string;
  
  @Column({ type: 'uuid', nullable: true })
  deletedBy?: string;

  @Column({ type: 'boolean', default: true })
  isActive!: boolean;
}
