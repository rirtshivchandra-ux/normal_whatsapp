import { MigrationInterface, QueryRunner } from "typeorm";

export class MessageTables1762443629810 implements MigrationInterface {
    name = 'MessageTables1762443629810'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`DROP INDEX "whatsapp"."IDX_739e1c6c68d9149364071bac45"`);
        await queryRunner.query(`DROP INDEX "whatsapp"."IDX_0552b4264825f7300a976ce860"`);
        await queryRunner.query(`CREATE TYPE "whatsapp"."messages_type_enum" AS ENUM('text', 'image', 'video', 'audio', 'document', 'location', 'contact', 'list', 'buttons', 'interactive', 'sticker', 'reaction')`);
        await queryRunner.query(`CREATE TYPE "whatsapp"."messages_status_enum" AS ENUM('pending', 'sent', 'delivered', 'read', 'failed', 'received')`);
        await queryRunner.query(`CREATE TABLE "whatsapp"."messages" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP, "createdBy" uuid, "updatedBy" uuid, "deletedBy" uuid, "isActive" boolean NOT NULL DEFAULT true, "userId" uuid NOT NULL, "messageId" character varying NOT NULL, "type" "whatsapp"."messages_type_enum" NOT NULL, "from" character varying NOT NULL, "to" character varying, "content" json NOT NULL, "status" "whatsapp"."messages_status_enum" NOT NULL DEFAULT 'pending', "timestamp" TIMESTAMP NOT NULL, "campaignId" uuid, "conversationId" character varying, "isFromMe" boolean NOT NULL DEFAULT false, "isGroup" boolean NOT NULL DEFAULT false, "groupId" character varying, "participant" character varying, "deliveredAt" TIMESTAMP, "readAt" TIMESTAMP, "error" text, CONSTRAINT "PK_18325f38ae6de43878487eff986" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_4838cd4fc48a6ff2d4aa01aa64" ON "whatsapp"."messages" ("userId") `);
        await queryRunner.query(`CREATE INDEX "IDX_9743b3cec687ac55895f0d79ae" ON "whatsapp"."messages" ("messageId") `);
        await queryRunner.query(`CREATE INDEX "IDX_671851391885ee9558647e68fd" ON "whatsapp"."messages" ("from") `);
        await queryRunner.query(`CREATE INDEX "IDX_55c3fda49d1144a59a90975308" ON "whatsapp"."messages" ("to") `);
        await queryRunner.query(`CREATE INDEX "IDX_f2113da562ea5bb1ddff44ff60" ON "whatsapp"."messages" ("timestamp") `);
        await queryRunner.query(`CREATE INDEX "IDX_621cca3fc837c781bd415fdf49" ON "whatsapp"."messages" ("campaignId") `);
        await queryRunner.query(`CREATE INDEX "IDX_e5663ce0c730b2de83445e2fd1" ON "whatsapp"."messages" ("conversationId") `);
        await queryRunner.query(`CREATE TYPE "whatsapp"."templates_type_enum" AS ENUM('text', 'media', 'interactive')`);
        await queryRunner.query(`CREATE TABLE "whatsapp"."templates" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP, "createdBy" uuid, "updatedBy" uuid, "deletedBy" uuid, "isActive" boolean NOT NULL DEFAULT true, "userId" uuid NOT NULL, "name" character varying NOT NULL, "type" "whatsapp"."templates_type_enum" NOT NULL, "body" text NOT NULL, "variables" json NOT NULL, "mediaUrl" character varying, "mediaType" character varying, "interactiveData" json, "description" text, "category" character varying, "usageCount" integer NOT NULL DEFAULT '0', "lastUsedAt" TIMESTAMP, CONSTRAINT "PK_515948649ce0bbbe391de702ae5" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_7193babbf16087eb6107606dfe" ON "whatsapp"."templates" ("userId") `);
        await queryRunner.query(`CREATE TYPE "whatsapp"."campaigns_status_enum" AS ENUM('draft', 'scheduled', 'running', 'paused', 'completed', 'failed', 'cancelled')`);
        await queryRunner.query(`CREATE TABLE "whatsapp"."campaigns" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP, "createdBy" uuid, "updatedBy" uuid, "deletedBy" uuid, "isActive" boolean NOT NULL DEFAULT true, "userId" uuid NOT NULL, "templateId" uuid NOT NULL, "name" character varying NOT NULL, "description" text, "status" "whatsapp"."campaigns_status_enum" NOT NULL DEFAULT 'draft', "recipients" json NOT NULL, "stats" json NOT NULL, "settings" json NOT NULL, "scheduledAt" TIMESTAMP, "startedAt" TIMESTAMP, "completedAt" TIMESTAMP, "pausedAt" TIMESTAMP, "sourceType" character varying, "sourceFileName" character varying, "sourceMetadata" json, "error" text, "jobId" character varying, "currentBatch" integer NOT NULL DEFAULT '0', "totalBatches" integer NOT NULL DEFAULT '0', CONSTRAINT "PK_831e3fcd4fc45b4e4c3f57a9ee4" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_b6c738ef1561082d235dfc20b4" ON "whatsapp"."campaigns" ("userId") `);
        await queryRunner.query(`CREATE INDEX "IDX_3845232a34f6c72d4aa08e307f" ON "whatsapp"."campaigns" ("templateId") `);
        await queryRunner.query(`CREATE TABLE "whatsapp"."contacts" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP, "createdBy" uuid, "updatedBy" uuid, "deletedBy" uuid, "isActive" boolean NOT NULL DEFAULT true, "userId" uuid NOT NULL, "phoneNumber" character varying NOT NULL, "name" character varying, "pushName" character varying, "businessName" character varying, "profilePicture" text, "status" text, "lastSeen" TIMESTAMP, "isBlocked" boolean NOT NULL DEFAULT false, "isBusiness" boolean NOT NULL DEFAULT false, "isEnterprise" boolean NOT NULL DEFAULT false, "isMyContact" boolean NOT NULL DEFAULT false, "labels" json, "metadata" json, "lastMessageAt" TIMESTAMP, "messageCount" integer NOT NULL DEFAULT '0', "lastSyncAt" TIMESTAMP, CONSTRAINT "PK_b99cd40cfd66a99f1571f4f72e6" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_30ef77942fc8c05fcb829dcc61" ON "whatsapp"."contacts" ("userId") `);
        await queryRunner.query(`CREATE INDEX "IDX_4e47a45a83eaebee77a193b5b7" ON "whatsapp"."contacts" ("phoneNumber") `);
        await queryRunner.query(`CREATE TABLE "whatsapp"."groups" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "createdAt" TIMESTAMP NOT NULL DEFAULT now(), "updatedAt" TIMESTAMP NOT NULL DEFAULT now(), "deletedAt" TIMESTAMP, "createdBy" uuid, "updatedBy" uuid, "deletedBy" uuid, "isActive" boolean NOT NULL DEFAULT true, "userId" uuid NOT NULL, "groupId" character varying NOT NULL, "subject" character varying NOT NULL, "description" text, "profilePicture" text, "owner" character varying, "participants" json NOT NULL, "settings" json NOT NULL, "groupCreatedAt" TIMESTAMP, "lastMessageAt" TIMESTAMP, "messageCount" integer NOT NULL DEFAULT '0', "isGroupActive" boolean NOT NULL DEFAULT true, "isMuted" boolean NOT NULL DEFAULT false, "mutedUntil" TIMESTAMP, "isPinned" boolean NOT NULL DEFAULT false, "isArchived" boolean NOT NULL DEFAULT false, "inviteCode" json, "metadata" json, "lastSyncAt" TIMESTAMP, CONSTRAINT "PK_659d1483316afb28afd3a90646e" PRIMARY KEY ("id"))`);
        await queryRunner.query(`CREATE INDEX "IDX_898cf6af34722df13f760cc364" ON "whatsapp"."groups" ("userId") `);
        await queryRunner.query(`CREATE INDEX "IDX_87c860c977da0ac1e13359dce0" ON "whatsapp"."groups" ("groupId") `);
        await queryRunner.query(`CREATE TYPE "whatsapp"."whatsapp_sessions_connectionstate_enum" AS ENUM('initializing', 'connecting', 'qr_ready', 'connected', 'disconnected', 'failed')`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."whatsapp_sessions" ADD "connectionState" "whatsapp"."whatsapp_sessions_connectionstate_enum" NOT NULL DEFAULT 'initializing'`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."whatsapp_sessions" ADD "lastConnected" TIMESTAMP`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."whatsapp_sessions" ADD "metadata" json`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."whatsapp_sessions" ADD "qrCode" text`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."whatsapp_sessions" ADD "retryCount" integer NOT NULL DEFAULT '0'`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."whatsapp_sessions" ADD "nextRetryAt" TIMESTAMP`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."whatsapp_sessions" ADD "error" text`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."whatsapp_sessions" DROP CONSTRAINT "PK_3d45009c99e71c709c8587ae4d6"`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."whatsapp_sessions" ADD CONSTRAINT "PK_bc73d47d402dd6bf239a994055c" PRIMARY KEY ("id", "userId")`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."whatsapp_sessions" ALTER COLUMN "sessionId" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."whatsapp_sessions" DROP CONSTRAINT "UQ_0552b4264825f7300a976ce8605"`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."whatsapp_sessions" ALTER COLUMN "lastActive" DROP NOT NULL`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."whatsapp_sessions" ALTER COLUMN "lastActive" DROP DEFAULT`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."messages" ADD CONSTRAINT "FK_4838cd4fc48a6ff2d4aa01aa646" FOREIGN KEY ("userId") REFERENCES "whatsapp"."users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."templates" ADD CONSTRAINT "FK_7193babbf16087eb6107606dfe3" FOREIGN KEY ("userId") REFERENCES "whatsapp"."users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."campaigns" ADD CONSTRAINT "FK_b6c738ef1561082d235dfc20b43" FOREIGN KEY ("userId") REFERENCES "whatsapp"."users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."campaigns" ADD CONSTRAINT "FK_3845232a34f6c72d4aa08e307fa" FOREIGN KEY ("templateId") REFERENCES "whatsapp"."templates"("id") ON DELETE RESTRICT ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."contacts" ADD CONSTRAINT "FK_30ef77942fc8c05fcb829dcc61d" FOREIGN KEY ("userId") REFERENCES "whatsapp"."users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."groups" ADD CONSTRAINT "FK_898cf6af34722df13f760cc364f" FOREIGN KEY ("userId") REFERENCES "whatsapp"."users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "whatsapp"."groups" DROP CONSTRAINT "FK_898cf6af34722df13f760cc364f"`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."contacts" DROP CONSTRAINT "FK_30ef77942fc8c05fcb829dcc61d"`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."campaigns" DROP CONSTRAINT "FK_3845232a34f6c72d4aa08e307fa"`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."campaigns" DROP CONSTRAINT "FK_b6c738ef1561082d235dfc20b43"`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."templates" DROP CONSTRAINT "FK_7193babbf16087eb6107606dfe3"`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."messages" DROP CONSTRAINT "FK_4838cd4fc48a6ff2d4aa01aa646"`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."whatsapp_sessions" ALTER COLUMN "lastActive" SET DEFAULT now()`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."whatsapp_sessions" ALTER COLUMN "lastActive" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."whatsapp_sessions" ADD CONSTRAINT "UQ_0552b4264825f7300a976ce8605" UNIQUE ("sessionId")`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."whatsapp_sessions" ALTER COLUMN "sessionId" SET NOT NULL`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."whatsapp_sessions" DROP CONSTRAINT "PK_bc73d47d402dd6bf239a994055c"`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."whatsapp_sessions" ADD CONSTRAINT "PK_3d45009c99e71c709c8587ae4d6" PRIMARY KEY ("id")`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."whatsapp_sessions" DROP COLUMN "error"`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."whatsapp_sessions" DROP COLUMN "nextRetryAt"`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."whatsapp_sessions" DROP COLUMN "retryCount"`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."whatsapp_sessions" DROP COLUMN "qrCode"`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."whatsapp_sessions" DROP COLUMN "metadata"`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."whatsapp_sessions" DROP COLUMN "lastConnected"`);
        await queryRunner.query(`ALTER TABLE "whatsapp"."whatsapp_sessions" DROP COLUMN "connectionState"`);
        await queryRunner.query(`DROP TYPE "whatsapp"."whatsapp_sessions_connectionstate_enum"`);
        await queryRunner.query(`DROP INDEX "whatsapp"."IDX_87c860c977da0ac1e13359dce0"`);
        await queryRunner.query(`DROP INDEX "whatsapp"."IDX_898cf6af34722df13f760cc364"`);
        await queryRunner.query(`DROP TABLE "whatsapp"."groups"`);
        await queryRunner.query(`DROP INDEX "whatsapp"."IDX_4e47a45a83eaebee77a193b5b7"`);
        await queryRunner.query(`DROP INDEX "whatsapp"."IDX_30ef77942fc8c05fcb829dcc61"`);
        await queryRunner.query(`DROP TABLE "whatsapp"."contacts"`);
        await queryRunner.query(`DROP INDEX "whatsapp"."IDX_3845232a34f6c72d4aa08e307f"`);
        await queryRunner.query(`DROP INDEX "whatsapp"."IDX_b6c738ef1561082d235dfc20b4"`);
        await queryRunner.query(`DROP TABLE "whatsapp"."campaigns"`);
        await queryRunner.query(`DROP TYPE "whatsapp"."campaigns_status_enum"`);
        await queryRunner.query(`DROP INDEX "whatsapp"."IDX_7193babbf16087eb6107606dfe"`);
        await queryRunner.query(`DROP TABLE "whatsapp"."templates"`);
        await queryRunner.query(`DROP TYPE "whatsapp"."templates_type_enum"`);
        await queryRunner.query(`DROP INDEX "whatsapp"."IDX_e5663ce0c730b2de83445e2fd1"`);
        await queryRunner.query(`DROP INDEX "whatsapp"."IDX_621cca3fc837c781bd415fdf49"`);
        await queryRunner.query(`DROP INDEX "whatsapp"."IDX_f2113da562ea5bb1ddff44ff60"`);
        await queryRunner.query(`DROP INDEX "whatsapp"."IDX_55c3fda49d1144a59a90975308"`);
        await queryRunner.query(`DROP INDEX "whatsapp"."IDX_671851391885ee9558647e68fd"`);
        await queryRunner.query(`DROP INDEX "whatsapp"."IDX_9743b3cec687ac55895f0d79ae"`);
        await queryRunner.query(`DROP INDEX "whatsapp"."IDX_4838cd4fc48a6ff2d4aa01aa64"`);
        await queryRunner.query(`DROP TABLE "whatsapp"."messages"`);
        await queryRunner.query(`DROP TYPE "whatsapp"."messages_status_enum"`);
        await queryRunner.query(`DROP TYPE "whatsapp"."messages_type_enum"`);
        await queryRunner.query(`CREATE INDEX "IDX_0552b4264825f7300a976ce860" ON "whatsapp"."whatsapp_sessions" ("sessionId") `);
        await queryRunner.query(`CREATE INDEX "IDX_739e1c6c68d9149364071bac45" ON "whatsapp"."whatsapp_sessions" ("userId") `);
    }

}
