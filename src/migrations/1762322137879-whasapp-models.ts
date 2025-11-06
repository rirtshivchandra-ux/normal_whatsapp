import { MigrationInterface, QueryRunner } from "typeorm";

export class WhasappModels1762322137879 implements MigrationInterface {
    name = 'WhasappModels1762322137879'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`CREATE TABLE "whatsapp"."roles" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP, "createdBy" uuid, "updatedBy" uuid, "deletedBy" uuid, "isActive" boolean NOT NULL DEFAULT true, "name" character varying NOT NULL, "description" character varying, CONSTRAINT "UQ_648e3f5447f725579d7d4ffdfb7" UNIQUE ("name"), CONSTRAINT "PK_c1433d71a4838793a49dcad46ab" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "whatsapp"."user_roles" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "tenantId" uuid NOT NULL, "userId" uuid NOT NULL, "roleId" uuid NOT NULL, CONSTRAINT "PK_8acd5cf26ebd158416f477de799" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "whatsapp"."users" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP, "createdBy" uuid, "updatedBy" uuid, "deletedBy" uuid, "isActive" boolean NOT NULL DEFAULT true, "tenantId" uuid NOT NULL, "name" character varying NOT NULL, "email" character varying NOT NULL, "phoneNumber" character varying NOT NULL, "password" character varying NOT NULL, CONSTRAINT "UQ_97672ac88f789774dd47f7c8be3" UNIQUE ("email"), CONSTRAINT "UQ_1e3d0240b49c40521aaeb953293" UNIQUE ("phoneNumber"), CONSTRAINT "PK_a3ffb1c0c8416b9fc6f907b7433" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_97672ac88f789774dd47f7c8be" ON "whatsapp"."users" ("email") `);
        await queryRunner.query(`CREATE INDEX "IDX_1e3d0240b49c40521aaeb95329" ON "whatsapp"."users" ("phoneNumber") `);
        await queryRunner.query(`CREATE TABLE "whatsapp"."tenants" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP, "createdBy" uuid, "updatedBy" uuid, "deletedBy" uuid, "isActive" boolean NOT NULL DEFAULT true, "name" character varying(255) NOT NULL, "domain" character varying(255), "ConnectionString" character varying, CONSTRAINT "PK_53be67a04681c66b87ee27c9321" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE TABLE "whatsapp"."whatsapp_sessions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP, "createdBy" uuid, "updatedBy" uuid, "deletedBy" uuid, "isActive" boolean NOT NULL DEFAULT true, "userId" uuid NOT NULL, "sessionId" character varying NOT NULL, "creds" text, "keys" text, "lastActive" TIMESTAMP NOT NULL DEFAULT now(), "deviceName" character varying, "platform" character varying, CONSTRAINT "UQ_0552b4264825f7300a976ce8605" UNIQUE ("sessionId"), CONSTRAINT "PK_3d45009c99e71c709c8587ae4d6" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_739e1c6c68d9149364071bac45" ON "whatsapp"."whatsapp_sessions" ("userId") `);
        await queryRunner.query(`CREATE INDEX "IDX_0552b4264825f7300a976ce860" ON "whatsapp"."whatsapp_sessions" ("sessionId") `);
        await queryRunner.query(`ALTER TABLE "whatsapp"."user_roles" ADD CONSTRAINT "FK_472b25323af01488f1f66a06b67" FOREIGN KEY ("userId") REFERENCES "whatsapp"."users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."user_roles" ADD CONSTRAINT "FK_86033897c009fcca8b6505d6be2" FOREIGN KEY ("roleId") REFERENCES "whatsapp"."roles"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."whatsapp_sessions" ADD CONSTRAINT "FK_739e1c6c68d9149364071bac456" FOREIGN KEY ("userId") REFERENCES "whatsapp"."users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "whatsapp"."whatsapp_sessions" DROP CONSTRAINT "FK_739e1c6c68d9149364071bac456"`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."user_roles" DROP CONSTRAINT "FK_86033897c009fcca8b6505d6be2"`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."user_roles" DROP CONSTRAINT "FK_472b25323af01488f1f66a06b67"`);
        await queryRunner.query(`DROP INDEX "whatsapp"."IDX_0552b4264825f7300a976ce860"`);
        await queryRunner.query(`DROP INDEX "whatsapp"."IDX_739e1c6c68d9149364071bac45"`);
        await queryRunner.query(`DROP TABLE "whatsapp"."whatsapp_sessions"`);
        await queryRunner.query(`DROP TABLE "whatsapp"."tenants"`);
        await queryRunner.query(`DROP INDEX "whatsapp"."IDX_1e3d0240b49c40521aaeb95329"`);
        await queryRunner.query(`DROP INDEX "whatsapp"."IDX_97672ac88f789774dd47f7c8be"`);
        await queryRunner.query(`DROP TABLE "whatsapp"."users"`);
        await queryRunner.query(`DROP TABLE "whatsapp"."user_roles"`);
        await queryRunner.query(`DROP TABLE "whatsapp"."roles"`);
    }

}
